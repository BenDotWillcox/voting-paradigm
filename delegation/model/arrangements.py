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

Three more results split what 4 and 5 show (model card, "Measures"):

  - The perfect-information choice under each fallback: the same rules,
    with delegates chosen from perfect knowledge of views and voting rates
    (`perfect`).
  - What the fallback contributes: arrangement 4's delegations counted with
    arrangement 5's fallback. Against 4 it isolates the fallback; against 5,
    how a candidate's skipped votes count when choosing.

Two more split what 4 changes against 3 (card, Revision 11; `proxy`):

  - The personal proxy: arrangement 4 with one delegate for every topic,
    chosen by record over all topics pooled. 3 to the proxy removes
    dilution (a stand-in shared with the district); the proxy to 4 removes
    bundling (one stand-in for every topic).
  - The same single choice with perfect information, beside the per-topic
    perfect-information choice.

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
from .perfect import Agreement, choose_perfectly
from .proxy import choose_proxy_by_record, choose_proxy_perfectly
from .resolve import NOBODY, Resolution, resolve
from .routing import Router, exact_routes

FULL_TURNOUT: Final = "full_turnout"
DIRECT: Final = "direct"
REPRESENTATIVE: Final = "representative"
REPRESENTATIVE_WITH_DIRECT: Final = "representative_with_direct"
REPRESENTATIVE_FALLBACK: Final = "liquid_representative_fallback"
ABSTENTION_FALLBACK: Final = "liquid_abstention_fallback"
# The benchmark and the split (model card, "Measures")
PERFECT_REPRESENTATIVE_FALLBACK: Final = "perfect_representative_fallback"
PERFECT_ABSTENTION_FALLBACK: Final = "perfect_abstention_fallback"
SWAPPED_FALLBACK: Final = "representative_choices_abstention_fallback"
# The personal proxy, by record and with perfect information (card,
# Revision 11)
PROXY_REPRESENTATIVE_FALLBACK: Final = "proxy_representative_fallback"
PERFECT_PROXY_REPRESENTATIVE_FALLBACK: Final = "perfect_proxy_representative_fallback"
# From representation to liquid democracy in two steps, dilution then
# bundling, by record and with perfect information
LADDER: Final = (
    REPRESENTATIVE_WITH_DIRECT,
    PROXY_REPRESENTATIVE_FALLBACK,
    REPRESENTATIVE_FALLBACK,
    PERFECT_PROXY_REPRESENTATIVE_FALLBACK,
    PERFECT_REPRESENTATIVE_FALLBACK,
)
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
        on_loop=none,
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
    router: Router | None = None,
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
        router: Router errors, applied to these delegations; exact routing
            by default
        arrangement: The result's name; the card's name for the fallback by
            default
    """
    choice = choice or choose_by_record(city, fallback)
    routes = exact_routes(city) if router is None else router.routes(city, choice.delegate)
    resolution = resolve(city, choice.delegate, routes, fallback)
    if arrangement is None:
        arrangement = (
            REPRESENTATIVE_FALLBACK if fallback == FALLBACK_REPRESENTATIVE else ABSTENTION_FALLBACK
        )
    return Result(arrangement, resolution, _winners(city.population, resolution.counted), choice)


def run_arrangements(
    city: City,
    *,
    router: Router | None = None,
    choices: Mapping[str, Choice] | None = None,
) -> Mapping[str, Result]:
    """
    The full-turnout reference and arrangements 1 to 5, in that order.

    Args:
        city: The city
        router: Router errors for the liquid arrangements; exact routing by
            default
        choices: The delegations of arrangements 4 and 5, by fallback; chosen
            by record on the topic's record alone by default
    """
    choices = choices or {}
    return {
        FULL_TURNOUT: full_turnout(city),
        DIRECT: direct(city),
        REPRESENTATIVE: representative(city),
        REPRESENTATIVE_WITH_DIRECT: representative_with_direct(city),
        REPRESENTATIVE_FALLBACK: liquid(
            city,
            FALLBACK_REPRESENTATIVE,
            choice=choices.get(FALLBACK_REPRESENTATIVE),
            router=router,
        ),
        ABSTENTION_FALLBACK: liquid(
            city, FALLBACK_ABSTENTION, choice=choices.get(FALLBACK_ABSTENTION), router=router
        ),
    }


def run_model(
    city: City,
    agreement: Agreement,
    *,
    router: Router | None = None,
    choices: Mapping[str, Choice] | None = None,
) -> Mapping[str, Result]:
    """
    Everything one level of the dial needs: the full-turnout reference,
    arrangements 1 to 5, arrangement 4's delegations with 5's fallback, and
    the perfect-information choice under each fallback.

    Args:
        city: The city at one level of the dial
        agreement: The city's agreement on new questions (`perfect`), the
            same at every level
        router: Router errors for every liquid result; exact routing by
            default
        choices: The delegations of arrangements 4 and 5 by fallback, for a
            sweep that judges candidates another way; by record on the
            topic's record alone by default
    """
    results = dict(run_arrangements(city, router=router, choices=choices))
    results[SWAPPED_FALLBACK] = liquid(
        city,
        FALLBACK_ABSTENTION,
        choice=results[REPRESENTATIVE_FALLBACK].choice,
        router=router,
        arrangement=SWAPPED_FALLBACK,
    )
    for fallback, name in (
        (FALLBACK_REPRESENTATIVE, PERFECT_REPRESENTATIVE_FALLBACK),
        (FALLBACK_ABSTENTION, PERFECT_ABSTENTION_FALLBACK),
    ):
        results[name] = liquid(
            city,
            fallback,
            choice=choose_perfectly(city, agreement, fallback),
            router=router,
            arrangement=name,
        )
    return results


def run_ladder(
    city: City,
    agreement: Agreement,
    *,
    router: Router | None = None,
    choice: Choice | None = None,
) -> Mapping[str, Result]:
    """
    The full-turnout reference and the ladder from representation to liquid
    democracy (`LADDER`), all with the representative fallback: arrangement
    3, the personal proxy by record, arrangement 4, and the personal proxy
    and the per-topic choice with perfect information. Arrangements 3, 4 and
    the per-topic perfect choice are exactly `run_model`'s.

    Args:
        city: The city at one level of the dial
        agreement: The city's agreement on new questions (`perfect`)
        router: Router errors for every delegating result; exact routing by
            default
        choice: Arrangement 4's delegations, for a point that judges
            candidates another way; by record on the topic's record alone by
            default
    """
    fallback = FALLBACK_REPRESENTATIVE
    return {
        FULL_TURNOUT: full_turnout(city),
        REPRESENTATIVE_WITH_DIRECT: representative_with_direct(city),
        PROXY_REPRESENTATIVE_FALLBACK: liquid(
            city,
            fallback,
            choice=choose_proxy_by_record(city, fallback),
            router=router,
            arrangement=PROXY_REPRESENTATIVE_FALLBACK,
        ),
        REPRESENTATIVE_FALLBACK: liquid(city, fallback, choice=choice, router=router),
        PERFECT_PROXY_REPRESENTATIVE_FALLBACK: liquid(
            city,
            fallback,
            choice=choose_proxy_perfectly(city, agreement, fallback),
            router=router,
            arrangement=PERFECT_PROXY_REPRESENTATIVE_FALLBACK,
        ),
        PERFECT_REPRESENTATIVE_FALLBACK: liquid(
            city,
            fallback,
            choice=choose_perfectly(city, agreement, fallback),
            router=router,
            arrangement=PERFECT_REPRESENTATIVE_FALLBACK,
        ),
    }
