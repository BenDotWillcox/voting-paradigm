"""
A district representative for the app's city, elected by the study's rule.

The scorecard (H3) compares the viewer's own delegations with what a
representative would have done for them. The representative is elected
as in the study (delegation/comparison/arrangements.py,
`elect_representatives`):

  - The candidates are CANDIDATES_PER_DISTRICT residents of the district,
    drawn at random with a seeded stream. Their platform is their position.
  - Each resident who turns out (a seeded draw against their own chance of
    voting in the direct-voting years) votes for the closest platform by
    unweighted distance across every issue dimension. Voters given with a
    position of their own (the viewer) always vote.
  - Plurality decides, with a seeded tiebreak.
  - In office the representative votes on every question at exactly
    OFFICE_RATE, the study's office-holder rate, sincerely from their
    position (`office_casts`).

The study's function works on its own population type, so the rule is
written again here for the app's; the plurality count is the voting
package's, as the study's is.
"""

from __future__ import annotations

import math
import random
import zlib
from collections.abc import Mapping, Sequence
from dataclasses import dataclass

from voting.ballots.single_choice import create_single_choice_ballot
from voting.methods.plurality import resolve_plurality
from voting.types import Candidate, random_tiebreak

from .simulate import Simulation, turnout_draw
from .types import JurisdictionId, PersonId, Question

# As in the study (delegation/comparison/beliefs.py)
CANDIDATES_PER_DISTRICT = 3
# The share of roll calls on which members of the 118th House cast a yea or
# nay while serving, the study's office-holder rate
OFFICE_RATE = 0.96

__all__ = [
    "CANDIDATES_PER_DISTRICT",
    "OFFICE_RATE",
    "DistrictElection",
    "elect_representative",
    "office_casts",
]


@dataclass(frozen=True)
class DistrictElection:
    """One district's plurality election."""

    district: JurisdictionId
    # In the order drawn
    candidates: tuple[PersonId, ...]
    # Ballots for each candidate
    votes: Mapping[PersonId, int]
    # Voters who could vote, and how many did
    eligible: int
    turnout: int
    elected: PersonId
    # The candidate each voter given with a position chose (the viewer)
    chose: Mapping[PersonId, PersonId]


def _stream(simulation: Simulation, purpose: str) -> random.Random:
    return random.Random(f"{simulation.config.seed}:{purpose}")


def elect_representative(
    simulation: Simulation,
    district: JurisdictionId,
    residents: Sequence[PersonId],
    positioned: Mapping[PersonId, Sequence[float]] | None = None,
) -> DistrictElection:
    """
    Elect one district's representative.

    Args:
        simulation: The city
        district: The district's jurisdiction id
        residents: The district's simulated residents, who can stand and vote
        positioned: Further voters with their positions, who always vote and
            cannot stand (the viewer)

    Raises:
        ValueError: If the district has fewer residents than candidates
    """
    pool = sorted(residents)
    if len(pool) < CANDIDATES_PER_DISTRICT:
        raise ValueError(f"{district} has fewer than {CANDIDATES_PER_DISTRICT} residents")
    candidates = tuple(
        _stream(simulation, f"candidates:{district}").sample(pool, CANDIDATES_PER_DISTRICT)
    )
    platforms = {c: simulation.positions[c] for c in candidates}

    def closest(position: Sequence[float]) -> PersonId:
        # The earlier candidate wins an exact tie in distance
        return min(candidates, key=lambda c: math.dist(platforms[c], position))

    ballots = []
    for person in pool:
        draw = _stream(simulation, f"election:{district}:{person}").random()
        if draw >= simulation.past_turnout[person]:
            continue
        ballots.append(create_single_choice_ballot(person, closest(simulation.positions[person])))
    chose = {person: closest(position) for person, position in sorted((positioned or {}).items())}
    for person, choice in chose.items():
        ballots.append(create_single_choice_ballot(person, choice))

    result = resolve_plurality(
        [Candidate(c, c) for c in candidates],
        ballots,
        random_tiebreak(zlib.crc32(f"{simulation.config.seed}:election:{district}".encode())),
    )
    votes = {c: 0 for c in candidates}
    for ballot in ballots:
        if ballot.choice is not None:
            votes[ballot.choice] += 1
    return DistrictElection(
        district=district,
        candidates=candidates,
        votes=votes,
        eligible=len(pool) + len(positioned or {}),
        turnout=len(ballots),
        elected=result.winners[0],
        chose=chose,
    )


def office_casts(simulation: Simulation, person: PersonId, question: Question) -> bool:
    """
    Whether an office holder votes on a question: the same seeded draw as
    their own turnout (`simulate.casts`), against OFFICE_RATE, so raising a
    person's rate only ever adds ballots.
    """
    return turnout_draw(simulation, person, question) < OFFICE_RATE
