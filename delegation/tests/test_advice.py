"""Topic and whole-record advice for the authored viewer in Port Alder."""

import numpy as np
import pytest

from delegation.advice import Advice, rank_candidates
from delegation.model.estimates import fit_prior
from delegation.record import NO, NOT_CAST, YES, PastVotes

QUESTIONS = ("one", "two", "three", "four", "five")
REPRESENTATIVES = {"a": "north", "b": "south", "north": "north", "south": "south"}
OFFICE = {
    "north": np.array([YES, NO, YES, NOT_CAST, NO], dtype=np.int8),
    "south": np.array([NO, YES, NO, NO, YES], dtype=np.int8),
}
OWN = np.array([YES, NO, YES, NO, NOT_CAST], dtype=np.int8)


def _history() -> PastVotes:
    votes = np.array(
        [
            [YES, YES, NOT_CAST, NOT_CAST, YES],
            [NOT_CAST, NO, YES, NOT_CAST, NOT_CAST],
            [NO, NO, NO, NO, NO],
            [YES, YES, YES, YES, YES],
        ],
        dtype=np.int8,
    )
    issued = np.ones(votes.shape, dtype=np.bool_)
    issued[1, 0] = False
    return PastVotes(tuple(REPRESENTATIVES), QUESTIONS, votes, issued)


def test_candidate_skips_use_the_viewers_representative() -> None:
    past = _history()
    result = rank_candidates(past, OWN, QUESTIONS, 17, REPRESENTATIVES, "north", OFFICE)
    assert [c.person for c in result.ranked] == ["b", "a", "south"]
    b, a, south = result.ranked
    # b was never issued question one. North matched it, South did not.
    # Neither candidate nor North voted on question four. This stays a miss.
    assert (b.votes, b.cast, b.agreed, b.delivered) == (4, 2, 2, 3)
    assert (a.votes, a.cast, a.agreed, a.delivered) == (4, 2, 1, 2)
    assert (south.votes, south.cast, south.agreed, south.delivered) == (4, 4, 1, 1)
    rep = result.representative
    assert rep is not None and rep.person == "north"
    assert (rep.votes, rep.cast, rep.agreed, rep.delivered) == (4, 3, 3, 3)
    np.testing.assert_array_equal(past.votes, _history().votes)


def test_adjustment_is_fitted_separately_on_eligible_resident_pairs() -> None:
    result = rank_candidates(_history(), OWN, QUESTIONS, 17, REPRESENTATIVES, "north", OFFICE)
    # a could choose b or South. b could choose a or North. Only the two
    # regular residents enter the comparison against their own officeholder.
    prior = fit_prior(np.array([1, 2, 0, 2]), np.array([3, 3, 2, 2]))
    rep_prior = fit_prior(np.array([1, 0]), np.array([3, 2]))
    expected = prior.posterior_mean(np.array([3, 2, 1]), np.array([4, 4, 4]))
    np.testing.assert_allclose([c.estimate for c in result.ranked], expected)
    assert result.representative is not None
    assert result.representative.estimate == pytest.approx(
        rep_prior.posterior_mean(np.array([3]), np.array([4]))[0]
    )


def test_a_short_topic_stays_on_topic_and_ties_repeat() -> None:
    past = _history()
    args = (past, OWN, ["two"], 19, REPRESENTATIVES, "north", OFFICE)
    result = rank_candidates(*args)
    assert result == rank_candidates(*args)
    assert all(c.votes == 1 for c in result.ranked)
    assert [c.delivered for c in result.ranked] == [1, 0, 0]
    assert [(c.rank, c.tied) for c in result.ranked] == [(1, 1), (2, 2), (2, 2)]


@pytest.mark.parametrize("seed", [1, 17, 31])
def test_a_shared_ballot_sorts_above_an_equal_estimate_from_fallback(seed: int) -> None:
    # a agreed directly, b only through the viewer's representative.
    result = rank_candidates(_history(), OWN, ["one"], seed, REPRESENTATIVES, "north", OFFICE)
    a, b, south = result.ranked
    assert a.estimate == b.estimate > south.estimate
    assert [(c.person, c.cast, c.rank, c.tied) for c in result.ranked] == [
        ("a", 1, 1, 2), ("b", 0, 1, 2), ("south", 1, 3, 1),
    ]
    assert result.representative is not None and result.representative.rank is None


@pytest.mark.parametrize("questions", [(), ("five",)])
def test_no_record_or_no_direct_votes_gives_no_advice(questions: tuple[str, ...]) -> None:
    assert rank_candidates(
        _history(), OWN, questions, 0, REPRESENTATIVES, "north", OFFICE
    ) == Advice((), None)
