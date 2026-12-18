"""Representative-aware comparisons for Port Alder residents and the Hub.

Estimate all pairs together, once per topic or pooled record. Only the
city's own residents fit the priors. A visitor can use the same estimates
without changing the comparison for anybody else.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from itertools import groupby
from typing import TYPE_CHECKING

import numpy as np

from .comparison.choice import agreement_counts, tie_key
from .comparison.population import NOT_CAST, BoolArray, FloatArray, IntArray, VoteArray
from .model.estimates import fit_prior

if TYPE_CHECKING:
    from .record import PastVotes


@dataclass(frozen=True)
class Candidate:
    person: str
    agreed: int  # Matching ballots cast by this person
    cast: int  # Ballots cast by this person on the viewer's questions
    votes: int  # The viewer's direct votes in this record
    delivered: int  # Matches including the viewer's representative on skips
    estimate: float  # Posterior mean for delivery
    rank: int | None  # Equal estimates share a rank. The representative is unranked.
    tied: int  # Full group size, including this person


@dataclass(frozen=True)
class Advice:
    ranked: tuple[Candidate, ...]
    representative: Candidate | None


@dataclass(frozen=True, eq=False)
class RecordScores:
    """Rows are choosers, columns are possible stand-ins. The visitor, if present, is first."""

    cast: BoolArray
    direct: IntArray
    trials: IntArray
    delivered: IntArray
    representatives: IntArray
    candidates: FloatArray
    baseline: FloatArray

    def ranking(self, row: int, ties: FloatArray, *, qualifying: bool = True) -> IntArray:
        """Rank by unrounded posterior mean, seeded draw, then population order."""
        if not self.trials[row] or self.representatives[row] == row:
            return np.empty(0, dtype=np.int64)
        estimates = self.candidates[row]
        eligible = np.arange(len(estimates))
        allowed = (eligible != row) & (eligible != self.representatives[row])
        if qualifying:
            allowed &= estimates > self.baseline[row]
        indices = eligible[allowed]
        order = np.lexsort((indices, ties[row, indices], -estimates[indices]))
        return np.asarray(indices[order], dtype=np.int64)


def score_record(
    past: PastVotes,
    questions: Sequence[str],
    representatives: Mapping[str, str],
    office_votes: Mapping[str, VoteArray],
    visitor: tuple[VoteArray, str] | None = None,
) -> RecordScores:
    """Compare each candidate and the chooser's representative on the same direct votes."""
    column = {q: i for i, q in enumerate(past.questions)}
    columns = [column[q] for q in questions]
    ballots = past.votes[:, columns].copy()
    index = {person: i for i, person in enumerate(past.people)}
    for person, votes in office_votes.items():
        ballots[index[person]] = votes[columns]
    district_reps = [index[representatives[p]] for p in past.people]
    if visitor is not None:
        own, viewer_rep = visitor
        if own.shape != (len(past.questions),):
            raise ValueError("own needs one ballot per past question")
        ballots = np.vstack([own[columns], ballots])
        district_reps = [index[viewer_rep] + 1, *(r + 1 for r in district_reps)]
    reps = np.asarray(district_reps, dtype=np.int64)

    # A skip delivers the original voter's representative's ballot. A double
    # absence is a miss. A representative who skips never gets a second try.
    direct, trials = agreement_counts(ballots)
    cast = ballots != NOT_CAST
    rep_matches = cast & (ballots == ballots[reps])
    represented = rep_matches.sum(axis=1)
    delivered = direct + rep_matches.astype(np.int64) @ (~cast).T

    # As in model.estimates.corrected, fit separate priors on eligible pairs.
    people = np.arange(len(ballots))
    choosers = (people != reps) & cast.any(axis=1)
    if visitor is not None:
        choosers[0] = False
    pairs = choosers[:, None] & (people[:, None] != people[None, :])
    pairs[people, reps] = False
    if visitor is not None:
        pairs[:, 0] = False
    prior = fit_prior(delivered[pairs], trials[pairs])
    counts = cast.sum(axis=1)
    rep_prior = fit_prior(represented[choosers], counts[choosers])
    return RecordScores(
        cast, direct, counts, delivered, reps,
        prior.posterior_mean(delivered, trials),
        rep_prior.posterior_mean(represented, counts),
    )


def rank_candidates(
    past: PastVotes,
    own: VoteArray,
    questions: Sequence[str],
    seed: int,
    representatives: Mapping[str, str],
    viewer_rep: str,
    office_votes: Mapping[str, VoteArray],
) -> Advice:
    """Rank residents on one topic's questions or the whole record for a proxy.

    All arrays use past.questions order. Officeholders are residents whose
    in-office ballots replace their ordinary ballots. Keep even ranks below
    the representative so someone chosen by name can still be compared.
    """
    scores = score_record(past, questions, representatives, office_votes, (own, viewer_rep))
    if not scores.trials[0]:
        return Advice((), None)

    def candidate(
        index: int, estimate: float, rank: int | None = None, tied: int = 1
    ) -> Candidate:
        return Candidate(
            person=past.people[index - 1],
            agreed=int(scores.direct[0, index]),
            cast=int(np.count_nonzero(scores.cast[0] & scores.cast[index])),
            votes=int(scores.trials[0]),
            delivered=int(scores.delivered[0, index]),
            estimate=float(estimate),
            rank=rank,
            tied=tied,
        )

    # Only the viewer's list orders equal estimates by shared ballots.
    # A stable sort preserves the seeded order when the counts also tie.
    order = scores.ranking(0, tie_key(seed, len(past.people) + 1), qualifying=False)
    ranked: list[Candidate] = []
    for estimate, group in groupby(order, key=lambda i: scores.candidates[0, i]):
        indices = list(group)
        rank = len(ranked) + 1
        peers = [candidate(int(i), estimate, rank, len(indices)) for i in indices]
        ranked.extend(sorted(peers, key=lambda match: -match.cast))
    return Advice(
        ranked=tuple(ranked),
        representative=candidate(int(scores.representatives[0]), scores.baseline[0]),
    )
