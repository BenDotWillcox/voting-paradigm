"""
Choosing delegates: what each candidate would have delivered, corrected for
luck, against what your own representative delivered.

Model card (prompts/demo-5-model.md), "Arrangements":

  - Evidence. For a resident and a topic, only the past questions on that
    topic the resident voted on count. A candidate's estimate is the share
    of them on which delegating to the candidate would have given the
    resident a matching ballot. Under the representative fallback
    (arrangement 4) a question the candidate skipped counts as the
    resident's representative's ballot, since the representative votes when
    a delegate skips; under the abstention fallback (5) it counts as a miss.
    The representative's estimate is the share on which the
    representative's own ballot matched; a question they skipped is a miss
    under either rule.
  - Correcting for luck. The best of hundreds of candidates looks better
    than they are, partly by luck; the representative is one fixed person.
    Each estimate is pulled towards what is typical: a candidate's towards
    how often two residents agree on that topic, the representative's
    towards how often residents agree with their own representative on it.
    One beta-binomial model per topic for each kind of pair: its mean is
    the pooled match share and its strength maximises the marginal
    likelihood of every pair's counts (a composite likelihood, since pairs
    share questions). The posterior means are compared. Under a correct
    prior a posterior mean is not biased by being the largest of many, which
    is what removes the best candidate's head start.
  - Per topic only, by choice. A candidate is judged on a topic by that
    topic's record alone: judging someone on one topic by their other
    topics rewards general agreement and nudges people towards one
    all-purpose delegate. A sweep point judges by other topics too, in two
    levels (`corrected_two_level`): a pair's agreement on the other topics
    is pulled towards the topic's typical agreement, and the topic estimate
    is then pulled towards that. Both strengths maximise the marginal
    likelihood over every pair, and the representative's estimate gets the
    same treatment.
  - The rule. A resident delegates a topic to the candidate with the highest
    corrected estimate, if it beats their representative's corrected
    estimate by more than their trust margin (0 in the main run); otherwise
    the topic stays with their representative. Ties between candidates go
    by v1's seeded tie key, then by index. Candidates are residents willing
    to serve, other than the resident and their own representative
    (delegating to them is the same as keeping the topic with them). A
    representative never delegates: their bar is themself. A resident with
    no vote of their own on a topic keeps it with their representative,
    having nothing to rank anyone by.

Everyone chooses at once; chains and loops are resolved per question
(`resolve`).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Final

import numpy as np
from scipy.optimize import minimize_scalar
from scipy.special import betaln

from ..comparison.arrangements import population_tie_key
from ..comparison.choice import KEEP
from ..comparison.population import NO, NOT_CAST, YES, BoolArray, FloatArray, IntArray
from .city import City

# What happens to a delegated vote nobody casts, and so how a candidate's
# skipped past questions count when choosing
FALLBACK_REPRESENTATIVE: Final = "representative"
FALLBACK_ABSTENTION: Final = "abstention"
FALLBACKS: Final = (FALLBACK_REPRESENTATIVE, FALLBACK_ABSTENTION)

# Search range for a prior's strength, in pseudo-questions (as in v1)
STRENGTH_BOUNDS: Final = (0.1, 10_000.0)

# How candidates are judged: on the topic's record alone (the main run), or
# also by their record on the other topics (a sweep point)
JUDGED_BY_TOPIC: Final = "topic"
JUDGED_BY_ALL_TOPICS: Final = "two_level"
JUDGING: Final = (JUDGED_BY_TOPIC, JUDGED_BY_ALL_TOPICS)


@dataclass(frozen=True, eq=False)
class DeliveredCounts:
    """
    The evidence for choosing, per topic, under one fallback.

    matches[k][v, c]: of the past questions on topic k that v voted on, how
    many delegating to c would have answered with v's ballot.
    trials[v, k]: how many past questions on topic k v voted on.
    representative[v, k]: on those questions, how many v's own
    representative's ballot matched v's.
    """

    fallback: str
    matches: tuple[IntArray, ...]
    trials: IntArray
    representative: IntArray


def delivered_counts(city: City, fallback: str) -> DeliveredCounts:
    """Count, per topic, what each candidate and each representative delivered."""
    if fallback not in FALLBACKS:
        raise ValueError(f"fallback must be one of {FALLBACKS}")
    record = city.record
    topic = city.population.history.dimension
    cast = record != NOT_CAST
    representative_ballot = record[city.representative]
    # The representative matched the resident on a question the resident voted on
    representative_match = cast & (representative_ballot == record)
    people = city.size
    matches: list[IntArray] = []
    trials = np.zeros((people, city.topics), dtype=np.int64)
    represented = np.zeros((people, city.topics), dtype=np.int64)
    for k in range(city.topics):
        columns = topic == k
        votes = record[:, columns]
        yes = (votes == YES).astype(np.float64)
        no = (votes == NO).astype(np.float64)
        # Float products are exact for counts this small and use BLAS
        counted = yes @ yes.T + no @ no.T
        if fallback == FALLBACK_REPRESENTATIVE:
            skipped = (~cast[:, columns]).astype(np.float64)
            counted += representative_match[:, columns].astype(np.float64) @ skipped.T
        matches.append(np.rint(counted).astype(np.int64))
        trials[:, k] = cast[:, columns].sum(axis=1)
        represented[:, k] = representative_match[:, columns].sum(axis=1)
    return DeliveredCounts(fallback, tuple(matches), trials, represented)


@dataclass(frozen=True)
class BetaPrior:
    """What is typical, and how strongly an estimate is pulled towards it."""

    mean: float
    # In pseudo-questions: an estimate resting on this many of the
    # resident's votes is pulled halfway
    strength: float
    # How many pairs the prior was fitted on
    pairs: int

    def posterior_mean(self, matches: np.ndarray, trials: np.ndarray) -> FloatArray:
        m = np.asarray(matches, dtype=np.float64)
        n = np.asarray(trials, dtype=np.float64)
        return np.asarray((m + self.strength * self.mean) / (n + self.strength))


def fit_prior(matches: np.ndarray, trials: np.ndarray) -> BetaPrior:
    """
    Empirical Bayes: a beta prior for agreement fitted to many pairs' counts.

    The mean is the pooled match share. The strength maximises the
    beta-binomial marginal likelihood of every pair's (matches, trials),
    treated as independent: pairs share questions, so this is a composite
    likelihood, which estimates how much agreement varies between pairs but
    would overstate its own precision. Pairs with no trials carry no
    evidence and are left out. With no evidence at all, or a pooled share of
    exactly 0 or 1, the strength is the top of the search range: every
    estimate is then the mean.
    """
    m = np.asarray(matches, dtype=np.int64).ravel()
    n = np.asarray(trials, dtype=np.int64).ravel()
    if m.shape != n.shape:
        raise ValueError("matches and trials must have the same shape")
    if (m < 0).any() or (m > n).any():
        raise ValueError("matches must be between 0 and trials")
    informative = n > 0
    m, n = m[informative], n[informative]
    total = int(n.sum())
    if total == 0:
        return BetaPrior(0.5, STRENGTH_BOUNDS[1], 0)
    mean = float(m.sum()) / total
    if mean in (0.0, 1.0):
        return BetaPrior(mean, STRENGTH_BOUNDS[1], int(n.size))
    # Counts are small integers, so many pairs share one (m, n): fit on the
    # distinct pairs, weighted by how often each occurs
    width = int(n.max()) + 1
    keys, weights = np.unique(m * width + n, return_counts=True)
    um = (keys // width).astype(np.float64)
    un = (keys % width).astype(np.float64)
    w = weights.astype(np.float64)

    def negative_log_marginal(log_strength: float) -> float:
        s = float(np.exp(log_strength))
        a, b = s * mean, s * (1.0 - mean)
        return -float((w * (betaln(um + a, un - um + b) - betaln(a, b))).sum())

    low, high = np.log(STRENGTH_BOUNDS[0]), np.log(STRENGTH_BOUNDS[1])
    fit = minimize_scalar(negative_log_marginal, bounds=(low, high), method="bounded")
    return BetaPrior(mean, float(np.exp(fit.x)), int(n.size))


@dataclass(frozen=True, eq=False)
class Corrected:
    """
    Corrected estimates for one topic. Judged on the topic alone, each prior
    is the topic's typical agreement and its strength. Judged in two levels,
    the `*_other` priors pull a pair's agreement on the other topics towards
    the topic's typical agreement, and the main priors' strengths pull the
    topic estimate towards that (their means are the topic's typical
    agreement, for reference).
    """

    # [resident, candidate]; -inf where the candidate cannot be chosen
    candidates: FloatArray
    # [resident]
    representative: FloatArray
    candidate_prior: BetaPrior
    representative_prior: BetaPrior
    candidate_other: BetaPrior | None = None
    representative_other: BetaPrior | None = None


def candidate_mask(city: City) -> BoolArray:
    """[resident, candidate]: whom each resident may choose."""
    people = city.size
    index = np.arange(people)
    allowed = np.broadcast_to(city.willing[None, :], (people, people)).copy()
    allowed[index, index] = False
    allowed[index, city.representative] = False
    allowed[city.serves, :] = False
    return allowed


def corrected(counts: DeliveredCounts, city: City) -> tuple[Corrected, ...]:
    """
    Per-topic estimates pulled towards the topic's typical agreement (the
    main run's correction). The priors are fitted on the pairs that can be
    chosen: residents who are not representatives and voted on the topic,
    with the candidates open to them.
    """
    allowed = candidate_mask(city)
    choosers = ~city.serves
    result: list[Corrected] = []
    for k in range(city.topics):
        n = counts.trials[:, k]
        m = counts.matches[k]
        pairs = allowed & (n > 0)[:, None]
        candidate_prior = fit_prior(m[pairs], np.broadcast_to(n[:, None], m.shape)[pairs])
        own = choosers & (n > 0)
        representative_prior = fit_prior(counts.representative[own, k], n[own])
        estimate = candidate_prior.posterior_mean(m, n[:, None])
        result.append(
            Corrected(
                candidates=np.where(allowed, estimate, -np.inf),
                representative=representative_prior.posterior_mean(counts.representative[:, k], n),
                candidate_prior=candidate_prior,
                representative_prior=representative_prior,
            )
        )
    return tuple(result)


def fit_strength(matches: np.ndarray, trials: np.ndarray, means: np.ndarray | float) -> float:
    """
    The strength of a beta prior with the given mean for each pair (one
    mean for every pair, or one each), maximising the beta-binomial marginal
    likelihood of every pair's counts, treated as independent (a composite
    likelihood, as in `fit_prior`). Pairs with no trials are left out; with
    none left, the strength is the top of the search range.
    """
    m = np.asarray(matches, dtype=np.float64).ravel()
    n = np.asarray(trials, dtype=np.float64).ravel()
    mu = np.broadcast_to(np.asarray(means, dtype=np.float64), np.shape(matches)).ravel()
    if not (m.shape == n.shape == mu.shape):
        raise ValueError("matches, trials and means must have the same shape")
    if ((mu <= 0.0) | (mu >= 1.0)).any():
        raise ValueError("means must be strictly between 0 and 1")
    informative = n > 0
    m, n, mu = m[informative], n[informative], mu[informative]
    if n.size == 0:
        return STRENGTH_BOUNDS[1]

    def negative_log_marginal(log_strength: float) -> float:
        strength = float(np.exp(log_strength))
        a, b = strength * mu, strength * (1.0 - mu)
        return -float((betaln(m + a, n - m + b) - betaln(a, b)).sum())

    low, high = np.log(STRENGTH_BOUNDS[0]), np.log(STRENGTH_BOUNDS[1])
    fit = minimize_scalar(negative_log_marginal, bounds=(low, high), method="bounded")
    return float(np.exp(fit.x))


def _two_level(
    matches: np.ndarray,
    trials: np.ndarray,
    other_matches: np.ndarray,
    other_trials: np.ndarray,
    rank: BoolArray,
    typical: float,
) -> tuple[FloatArray, BetaPrior, BetaPrior]:
    """
    One kind of pair on one topic: the other-topic agreement pulled towards
    the topic's typical agreement, then the topic estimate pulled towards
    that. `rank` marks the pairs the strengths are fitted on (pairs open to
    choice, with the chooser's own votes on the topic, for the second level;
    with any votes on the other topics, for the first).
    """
    if not 0.0 < typical < 1.0:
        # Everyone agrees, or nobody does: every estimate is the typical one
        flat = np.full(np.shape(matches), typical, dtype=np.float64)
        fixed = BetaPrior(typical, STRENGTH_BOUNDS[1], 0)
        return flat, fixed, fixed
    open_to_choice = np.asarray(rank, dtype=np.bool_)
    rank_other = open_to_choice & (other_trials > 0)
    first = fit_strength(other_matches[rank_other], other_trials[rank_other], typical)
    other = (other_matches + first * typical) / (other_trials + first)
    rank_topic = open_to_choice & (trials > 0)
    second = fit_strength(matches[rank_topic], trials[rank_topic], other[rank_topic])
    estimate = (matches + second * other) / (trials + second)
    return (
        np.asarray(estimate, dtype=np.float64),
        BetaPrior(typical, second, int(rank_topic.sum())),
        BetaPrior(typical, first, int(rank_other.sum())),
    )


def corrected_two_level(counts: DeliveredCounts, city: City) -> tuple[Corrected, ...]:
    """
    Per-topic estimates judged by every topic (the sweep point): in two
    levels, as the module docstring says. The topic's typical agreement is
    the one-level prior's mean, fitted on the same pairs.
    """
    allowed = candidate_mask(city)
    choosers = ~city.serves
    all_matches = np.sum(np.stack(counts.matches), axis=0)
    all_trials = counts.trials.sum(axis=1)
    all_represented = counts.representative.sum(axis=1)
    result: list[Corrected] = []
    for k in range(city.topics):
        n = counts.trials[:, k]
        m = counts.matches[k]
        pairs = allowed & (n > 0)[:, None]
        trials = np.broadcast_to(n[:, None], m.shape)
        typical = fit_prior(m[pairs], trials[pairs]).mean
        other_trials = np.broadcast_to((all_trials - n)[:, None], m.shape)
        estimate, candidate_prior, candidate_other = _two_level(
            m, trials, all_matches - m, other_trials, allowed, typical
        )
        own = choosers & (n > 0)
        r = counts.representative[:, k]
        rep_typical = fit_prior(r[own], n[own]).mean
        rep_estimate, representative_prior, representative_other = _two_level(
            r, n, all_represented - r, all_trials - n, choosers, rep_typical
        )
        result.append(
            Corrected(
                candidates=np.where(allowed, estimate, -np.inf),
                representative=rep_estimate,
                candidate_prior=candidate_prior,
                representative_prior=representative_prior,
                candidate_other=candidate_other,
                representative_other=representative_other,
            )
        )
    return tuple(result)


@dataclass(frozen=True, eq=False)
class Choice:
    """Every resident's delegate per topic, and the evidence behind it."""

    fallback: str
    # [resident, topic]: the delegate, or KEEP when the topic stays with the
    # resident's representative
    delegate: IntArray
    # [resident, topic]: the best candidate's corrected estimate (NaN when
    # nobody could be ranked) and the representative's
    candidate_estimate: FloatArray
    representative_estimate: FloatArray
    # [resident, topic]: the resident's own past votes on the topic
    trials: IntArray
    estimates: tuple[Corrected, ...]

    @property
    def held(self) -> BoolArray:
        return np.asarray(self.delegate != KEEP, dtype=np.bool_)


def best_candidates(scores: FloatArray, ties: FloatArray) -> tuple[FloatArray, IntArray]:
    """
    Each row's highest score and the candidate holding it. Equal scores tie
    exactly; v1's seeded tie key (`ties`, [resident, candidate]), then the
    index, settles them.
    """
    top = scores.max(axis=1)
    tied = scores == top[:, None]
    key = np.where(tied, ties, np.inf)
    return np.asarray(top, dtype=np.float64), np.asarray(np.argmin(key, axis=1), dtype=np.int64)


def choose(city: City, counts: DeliveredCounts, estimates: tuple[Corrected, ...]) -> Choice:
    """
    Apply the rule of beating your representative to corrected estimates
    (see the module docstring). Everyone chooses at once.
    """
    if len(estimates) != city.topics:
        raise ValueError("one set of estimates per topic is needed")
    people = city.size
    ties = population_tie_key(city.population)
    delegate = np.full((people, city.topics), KEEP, dtype=np.int64)
    best_estimate = np.full((people, city.topics), np.nan, dtype=np.float64)
    representative_estimate = np.empty((people, city.topics), dtype=np.float64)
    choosers = ~city.serves
    for k, estimate in enumerate(estimates):
        top, best = best_candidates(estimate.candidates, ties)
        ranked = choosers & (counts.trials[:, k] > 0) & np.isfinite(top)
        best_estimate[ranked, k] = top[ranked]
        representative_estimate[:, k] = estimate.representative
        beats = ranked & (top > estimate.representative + city.margin)
        delegate[beats, k] = best[beats]
    return Choice(
        fallback=counts.fallback,
        delegate=delegate,
        candidate_estimate=best_estimate,
        representative_estimate=representative_estimate,
        trials=counts.trials.copy(),
        estimates=estimates,
    )


def choose_by_record(city: City, fallback: str, judging: str = JUDGED_BY_TOPIC) -> Choice:
    """
    The choice under one fallback: count, correct, choose. Candidates are
    judged on the topic's record alone (the main run) or in two levels.
    """
    if judging not in JUDGING:
        raise ValueError(f"judging must be one of {JUDGING}")
    counts = delivered_counts(city, fallback)
    if judging == JUDGED_BY_ALL_TOPICS:
        return choose(city, counts, corrected_two_level(counts, city))
    return choose(city, counts, corrected(counts, city))
