"""
Preset starting states for the app (H3).

  - STOPS_VOTING: the busiest delegate skips the open papers.
  - NEVER_VOTED: the viewer has no past ballots to rank delegates by.
  - LOOP_BACK: the viewer and a resident choose each other for public
    libraries. On the site question neither has voted, so each needs
    their own representative until one of them votes.

The rest of the city is the same in every preset.
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Final

from .graph import QuestionResolution, VoteTrace
from .types import PersonId

STOPS_VOTING: Final = "delegate-stops-voting"
NEVER_VOTED: Final = "never-voted"
LOOP_BACK: Final = "loop-back"
PRESETS = (STOPS_VOTING, NEVER_VOTED, LOOP_BACK)

# This resident already sends public library questions to the viewer.
LOOP_CHANGE = ("public libraries", "d2-001")

__all__ = [
    "LOOP_BACK",
    "LOOP_CHANGE",
    "NEVER_VOTED",
    "PRESETS",
    "STOPS_VOTING",
    "Busiest",
    "busiest_delegate",
    "first_loop",
]


@dataclass(frozen=True)
class Busiest:
    """The delegate who decides the most of someone's questions."""

    delegate: PersonId
    # Questions on which they decide the person's vote
    yours: int
    # Other voters' votes they decide, counted per question
    others: int


def busiest_delegate(
    resolutions: Sequence[QuestionResolution], viewer: PersonId
) -> Busiest | None:
    """
    Whoever resolves the viewer's vote on the most of these questions; ties
    go to the one holding more votes in all, then the smaller id. None when
    the viewer delegates none of them.
    """
    yours: Counter[PersonId] = Counter()
    held: Counter[PersonId] = Counter()
    for resolution in resolutions:
        trace = resolution.traces.get(viewer)
        if trace is not None and trace.resolver != viewer:
            yours[trace.resolver] += 1
        for voter, other in resolution.traces.items():
            if other.resolver != voter:
                held[other.resolver] += 1
    if not yours:
        return None
    delegate = min(yours, key=lambda person: (-yours[person], -held[person], person))
    return Busiest(delegate, yours[delegate], held[delegate] - yours[delegate])


def first_loop(
    resolutions: Sequence[QuestionResolution], viewer: PersonId
) -> tuple[QuestionResolution, VoteTrace] | None:
    """
    The first resolution, in the order given, in which the viewer's vote
    ends on a loop through the viewer, with the viewer's trace.
    """
    for resolution in resolutions:
        trace = resolution.traces.get(viewer)
        if trace is not None and trace.loop is not None and viewer in trace.loop:
            return resolution, trace
    return None
