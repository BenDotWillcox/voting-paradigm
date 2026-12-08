"""
The five arrangements of the model card, and the full-turnout reference.

  1  Direct democracy: your own ballot, when you vote (the reference
     corner). Nobody holds office, so every resident votes at their own
     rate.
  2  Representative democracy: your representative's ballot, always (the
     status quo, and v1's comparator).
  3  Representative democracy with direct voting: your ballot when you vote,
     your representative's otherwise (the base every liquid arrangement
     builds on, and the start the record comes from).
  4  Liquid democracy, representative fallback: delegates chosen with a
     candidate's skipped past questions counted as your representative's
     ballot; a delegated vote nobody casts gets your representative's
     ballot.
  5  Liquid democracy, abstention fallback: skipped past questions count as
     misses; a delegated vote nobody casts gets no ballot.

Arrangements 2 to 5 share the same casting: residents at their own rate,
representatives at the office-holder rate. Winners are counted as v1 counted
them, by plurality through `voting/` with one seeded tie-break per question,
so outcome agreement is comparable with v1.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Final

import numpy as np

from voting.types import CandidateId

from ..comparison.arrangements import _winners
from ..comparison.choice import KEEP
from ..comparison.population import NOT_CAST, IntArray
from .city import City
from .estimates import (
    FALLBACK_ABSTENTION,
    FALLBACK_REPRESENTATIVE,
    Choice,
    choose_by_record,
)
from .resolve import NOBODY, Resolution, resolve
from .routing import exact_routes

FULL_TURNOUT: Final = "full_turnout"
DIRECT: Final = "direct"
REPRESENTATIVE: Final = "representative"
REPRESENTATIVE_WITH_DIRECT: Final = "representative_with_direct"
REPRESENTATIVE_FALLBACK: Final = "liquid_representative_fallback"
ABSTENTION_FALLBACK: Final = "liquid_abstention_fallback"
# The card's numbering
ARRANGEMENTS: Final = {
    1: DIRECT,
    2: REPRESENTATIVE,
    3: REPRESENTATIVE_WITH_DIRECT,
    4: REPRESENTATIVE_FALLBACK,
    5: ABSTENTION_FALLBACK,
}


@dataclass(frozen=True, eq=False)
class Result:
    """One arrangement on one city."""

    arrangement: str
    resolution: Resolution
    # The winning option of each scored question
    winners: tuple[CandidateId, ...]
    # The delegations, for the liquid arrangements
    choice: Choice | None = None


def _plain(
    city: City, arrangement: str, counted: np.ndarray, decider: np.ndarray, own: np.ndarray
) -> Result:
    """A result for an arrangement without delegation (1 and 2, and full turnout)."""
    people, count = city.sincere.shape
    none = np.zeros((people, count), dtype=np.bool_)
    columns = np.arange(count)[None, :]
    reached = np.zeros((people, count), dtype=np.bool_)
    others = (decider != NOBODY) & (decider != np.arange(people)[:, None])
    reached[decider[others], np.broadcast_to(columns, decider.shape)[others]] = True
    resolution = Resolution(
        counted=np.asarray(counted, dtype=np.int8),
        decider=np.asarray(decider, dtype=np.int64),
        own=np.asarray(own, dtype=np.bool_),
        handed=none,
        found=none,
        failed=none,
        loop_end=none,
        with_representative=np.asarray(others, dtype=np.bool_),
        looped=none,
        reached=reached,
        loops=np.zeros(count, dtype=np.int64),
    )
    return Result(arrangement, resolution, _winners(city.population, resolution.counted))


def full_turnout(city: City) -> Result:
    """Everyone votes on everything: the reference for outcome agreement."""
    people, count = city.sincere.shape
    voters = np.repeat(np.arange(people, dtype=np.int64)[:, None], count, axis=1)
    every = np.ones((people, count), dtype=np.bool_)
    return _plain(city, FULL_TURNOUT, city.sincere, voters, every)


def direct(city: City) -> Result:
    """Arrangement 1: your own ballot, when you vote."""
    people, count = city.sincere.shape
    own = city.direct_casts
    voters = np.repeat(np.arange(people, dtype=np.int64)[:, None], count, axis=1)
    counted = np.where(own, city.sincere, NOT_CAST)
    return _plain(city, DIRECT, counted, np.where(own, voters, NOBODY), own)


def representative(city: City) -> Result:
    """Arrangement 2: your representative's ballot, always."""
    count = city.sincere.shape[1]
    columns = np.arange(count)[None, :]
    rep = np.broadcast_to(city.representative[:, None], city.sincere.shape)
    present = city.casts[rep, columns]
    counted = np.where(present, city.sincere[rep, columns], NOT_CAST)
    decider = np.where(present, rep, NOBODY)
    own = present & (rep == np.arange(city.size)[:, None])
    return _plain(city, REPRESENTATIVE, counted, decider, own)


def _nobody_delegates(city: City) -> IntArray:
    return np.full((city.size, city.topics), KEEP, dtype=np.int64)


def representative_with_direct(city: City) -> Result:
    """Arrangement 3: your ballot when you vote, your representative's otherwise."""
    resolution = resolve(
        city, _nobody_delegates(city), exact_routes(city), FALLBACK_REPRESENTATIVE
    )
    return Result(
        REPRESENTATIVE_WITH_DIRECT, resolution, _winners(city.population, resolution.counted)
    )


def liquid(
    city: City,
    fallback: str,
    *,
    choice: Choice | None = None,
    routes: IntArray | None = None,
    arrangement: str | None = None,
) -> Result:
    """
    A liquid arrangement: arrangement 4 with the representative fallback, 5
    with the abstention fallback.

    Args:
        city: The city
        fallback: FALLBACK_REPRESENTATIVE (4) or FALLBACK_ABSTENTION (5)
        choice: The delegations; by default chosen by record under the same
            fallback. Passing another fallback's choice separates the two
            ways 4 and 5 differ
        routes: The routing; exact by default
        arrangement: The result's name; the card's name for the fallback by
            default
    """
    choice = choice or choose_by_record(city, fallback)
    routes = exact_routes(city) if routes is None else routes
    resolution = resolve(city, choice.delegate, routes, fallback)
    if arrangement is None:
        arrangement = (
            REPRESENTATIVE_FALLBACK if fallback == FALLBACK_REPRESENTATIVE else ABSTENTION_FALLBACK
        )
    return Result(arrangement, resolution, _winners(city.population, resolution.counted), choice)


def run_arrangements(city: City) -> Mapping[str, Result]:
    """The full-turnout reference and arrangements 1 to 5, in that order."""
    return {
        FULL_TURNOUT: full_turnout(city),
        DIRECT: direct(city),
        REPRESENTATIVE: representative(city),
        REPRESENTATIVE_WITH_DIRECT: representative_with_direct(city),
        REPRESENTATIVE_FALLBACK: liquid(city, FALLBACK_REPRESENTATIVE),
        ABSTENTION_FALLBACK: liquid(city, FALLBACK_ABSTENTION),
    }
