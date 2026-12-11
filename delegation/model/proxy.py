"""
The personal proxy: one person for every topic, chosen by agreement over
the whole record. It is the step between representative democracy with
direct voting (3) and liquid democracy (4), and it splits what liquid
democracy changes into two parts:

  - Dilution: a representative is shared with, and elected by, the whole
    district. Choosing your own stand-in removes that (3 to the proxy).
  - Bundling: one stand-in decides every topic. Choosing one per topic
    removes that (the proxy to 4).

Model card (prompts/demo-5-model.md), Revision 11. Both choices follow
arrangement 4's rules, with every topic pooled into one record:

  - By record. For each resident, a candidate's evidence is every past
    question the resident voted on, whatever its topic: the per-topic counts
    of `estimates.delivered_counts` summed over topics, so a candidate's
    skipped question counts as the representative's ballot under the
    representative fallback and as a miss under the abstention fallback,
    exactly as on one topic. The luck correction is the same empirical-Bayes
    beta-binomial, fitted once over the pooled counts: one prior for
    candidate pairs (pairs open to choice, with any vote of the chooser's),
    one for resident-representative pairs. The resident hands every topic
    to the candidate with the highest corrected estimate if it beats their
    representative's corrected estimate on the same questions by more than
    their trust margin; otherwise every topic stays with the
    representative. A resident with no record keeps everything, and a
    representative never delegates. Who can be chosen, ties and the trust
    margin are as in `estimates.choose`.
  - Perfect information. As `perfect.choose_perfectly`, with the expected
    delivery of each candidate and of the representative averaged over
    topics, weighted by each topic's share of the scored questions (equal
    shares in every declared point): the single person who would deliver
    the most agreement over the questions the resident will face. Residents
    with no record choose too.

Everything else is arrangement 4's: your own vote first, chains followed,
the representative fallback. In the returned choice every topic carries the
pooled estimates, so the published check on choosing (`measures`) compares
the pooled estimate with what the proxy delivers on each topic, averaged.
"""

from __future__ import annotations

import numpy as np

from ..comparison.arrangements import population_tie_key
from ..comparison.choice import KEEP
from ..comparison.population import NOT_CAST, FloatArray, IntArray
from .city import City
from .estimates import (
    Choice,
    Corrected,
    DeliveredCounts,
    best_candidates,
    candidate_mask,
    delivered_counts,
    fit_prior,
)
from .perfect import Agreement, expected_delivery


def pooled_counts(counts: DeliveredCounts) -> tuple[IntArray, IntArray, IntArray]:
    """
    The per-topic counts summed over topics: [resident, candidate] matches,
    [resident] trials and [resident] representative matches.
    """
    matches = np.asarray(np.sum(np.stack(counts.matches), axis=0), dtype=np.int64)
    trials = np.asarray(counts.trials.sum(axis=1), dtype=np.int64)
    representative = np.asarray(counts.representative.sum(axis=1), dtype=np.int64)
    return matches, trials, representative


def corrected_pooled(counts: DeliveredCounts, city: City) -> Corrected:
    """
    Estimates over the whole record, pulled towards what is typical: a
    candidate's towards how often two residents agree on a past question,
    the representative's towards how often residents agree with their own
    representative. The priors are fitted as `estimates.corrected` fits one
    topic's, on the pooled counts.
    """
    matches, trials, represented = pooled_counts(counts)
    allowed = candidate_mask(city)
    choosers = ~city.serves
    pairs = allowed & (trials > 0)[:, None]
    candidate_prior = fit_prior(
        matches[pairs], np.broadcast_to(trials[:, None], matches.shape)[pairs]
    )
    own = choosers & (trials > 0)
    representative_prior = fit_prior(represented[own], trials[own])
    estimate = candidate_prior.posterior_mean(matches, trials[:, None])
    return Corrected(
        candidates=np.where(allowed, estimate, -np.inf),
        representative=representative_prior.posterior_mean(represented, trials),
        candidate_prior=candidate_prior,
        representative_prior=representative_prior,
    )


def _one_person(
    city: City,
    fallback: str,
    scores: FloatArray,
    representative: FloatArray,
    can_rank: np.ndarray,
    trials: IntArray,
    estimates: tuple[Corrected, ...],
) -> Choice:
    """
    Every topic to the best candidate by `scores` ([resident, candidate],
    -inf where they cannot be chosen) if they beat `representative`
    ([resident]) by more than the resident's trust margin. Only residents
    who are not representatives and `can_rank` choose.
    """
    top, best = best_candidates(scores, population_tie_key(city.population))
    ranked = ~city.serves & can_rank & np.isfinite(top)
    beats = ranked & (top > representative + city.margin)
    topics = city.topics
    delegate = np.full((city.size, topics), KEEP, dtype=np.int64)
    delegate[beats, :] = best[beats, None]
    candidate_estimate = np.full((city.size, topics), np.nan, dtype=np.float64)
    candidate_estimate[ranked, :] = top[ranked, None]
    return Choice(
        fallback=fallback,
        delegate=delegate,
        candidate_estimate=candidate_estimate,
        representative_estimate=np.repeat(
            np.asarray(representative, dtype=np.float64)[:, None], topics, axis=1
        ),
        trials=trials,
        estimates=estimates,
    )


def choose_proxy_by_record(city: City, fallback: str) -> Choice:
    """
    The personal proxy by record under one fallback (see the module
    docstring). The choice's `estimates` hold the one pooled correction.
    """
    counts = delivered_counts(city, fallback)
    pooled = corrected_pooled(counts, city)
    _, trials, _ = pooled_counts(counts)
    return _one_person(
        city,
        fallback,
        pooled.candidates,
        pooled.representative,
        trials > 0,
        counts.trials.copy(),
        (pooled,),
    )


def topic_weights(city: City) -> FloatArray:
    """Each topic's share of the scored questions."""
    counts = np.bincount(city.topic_of, minlength=city.topics).astype(np.float64)
    return np.asarray(counts / counts.sum(), dtype=np.float64)


def choose_proxy_perfectly(city: City, agreement: Agreement, fallback: str) -> Choice:
    """
    The personal proxy with perfect information under one fallback (see the
    module docstring). Its estimates are the expected deliveries it chose
    by, the same on every topic; it carries no corrected estimates.
    """
    candidates, representative = expected_delivery(city, agreement, fallback)
    weights = topic_weights(city)
    delivered = np.zeros((city.size, city.size), dtype=np.float64)
    for k, by_topic in enumerate(candidates):
        delivered += weights[k] * by_topic
    rep = np.asarray(representative @ weights, dtype=np.float64)
    allowed = candidate_mask(city)
    trials = np.zeros((city.size, city.topics), dtype=np.int64)
    cast = city.record != NOT_CAST
    topic = city.population.history.dimension
    for k in range(city.topics):
        trials[:, k] = cast[:, topic == k].sum(axis=1)
    return _one_person(
        city,
        fallback,
        np.where(allowed, delivered, -np.inf),
        rep,
        np.ones(city.size, dtype=np.bool_),
        trials,
        (),
    )
