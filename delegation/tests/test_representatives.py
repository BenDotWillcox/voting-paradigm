"""Tests for the district representative (delegation/representatives.py)."""

from __future__ import annotations

from delegation import Question, create_category
from delegation.representatives import (
    CANDIDATES_PER_DISTRICT,
    OFFICE_RATE,
    elect_representative,
    office_casts,
)
from delegation.simulate import VIEWER, casts, simulate_network, turnout_draw
from voting import Candidate

from .helpers import toy_history

POOL = [create_category(f"topic {index}") for index in range(4)]
SIMULATION = simulate_network(POOL, history=toy_history(POOL, {c.id: 12 for c in POOL}))
DISTRICT = "district-2"
RESIDENTS = [
    person
    for person, about in SIMULATION.network.persons.items()
    if DISTRICT in about.residences and person in SIMULATION.positions
]
YES_NO = (Candidate("yes", "Yes"), Candidate("no", "No"))


class TestElection:
    def test_candidates_are_residents_and_the_winner_has_the_most_votes(self) -> None:
        election = elect_representative(SIMULATION, DISTRICT, RESIDENTS)
        assert len(election.candidates) == CANDIDATES_PER_DISTRICT
        assert set(election.candidates) <= set(RESIDENTS)
        assert sum(election.votes.values()) == election.turnout
        assert election.eligible == len(RESIDENTS)
        assert 0 < election.turnout < election.eligible
        assert election.votes[election.elected] == max(election.votes.values())

    def test_is_seeded_and_ignores_the_order_residents_are_given_in(self) -> None:
        assert elect_representative(SIMULATION, DISTRICT, RESIDENTS) == elect_representative(
            SIMULATION, DISTRICT, list(reversed(RESIDENTS))
        )

    def test_a_positioned_voter_always_votes_for_the_closest_platform(self) -> None:
        plain = elect_representative(SIMULATION, DISTRICT, RESIDENTS)
        target = plain.candidates[1]
        position = SIMULATION.positions[target]
        election = elect_representative(SIMULATION, DISTRICT, RESIDENTS, {VIEWER: position})
        assert election.candidates == plain.candidates
        assert election.chose == {VIEWER: target}
        assert election.turnout == plain.turnout + 1
        assert election.votes[target] == plain.votes[target] + 1
        assert VIEWER not in election.candidates


class TestOffice:
    def test_shares_the_turnout_draw(self) -> None:
        person = RESIDENTS[0]
        for index in range(200):
            question = Question(f"x{index}", "A question", "About something.", YES_NO)
            assert office_casts(SIMULATION, person, question) == (
                turnout_draw(SIMULATION, person, question) < OFFICE_RATE
            )
            # The office rate is above anyone's own, so it only adds ballots
            if casts(SIMULATION, person, question):
                assert office_casts(SIMULATION, person, question)
