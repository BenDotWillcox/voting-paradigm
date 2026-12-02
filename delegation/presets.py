"""
Preset starting states for the app (H3).

Each preset shows one break from part 1 of the story, without fixing it,
since the app has no remedies:

  - STOPS_VOTING: the viewer's delegate who decides the most of the viewer's
    open questions casts nothing on the open papers, so every vote they
    hold there goes uncast and is not counted (`busiest_delegate`).
  - NEVER_VOTED: the viewer has no ballots in the direct-voting years, so
    the record ranks nobody for them and they start keeping every category.
  - LOOP_BACK: one authored change to the viewer's starting delegations
    (LOOP_CHANGE) hands a category to someone whose chain on an open
    question comes back to the viewer through other categories. The
    creation check only refuses a loop within one category, so this one is
    allowed, and the loop rule returns the decision to the viewer
    (`first_loop` finds the question).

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

# The viewer hands this category, which they already hand to someone else,
# to this resident instead. On the bike-lane question the resident passes it
# on under "streets, roads and transit" to someone who hands
# "transportation and roads" to the viewer.
LOOP_CHANGE = ("bike lanes and cycling safety", "d2-049")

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
