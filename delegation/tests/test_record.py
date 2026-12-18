"""Resident choices in the demo, using the essay's representative comparison."""

from __future__ import annotations

import numpy as np

from delegation import Delegation, create_category
from delegation.history import CityHistory
from delegation.model.estimates import fit_prior
from delegation.record import (
    NO,
    NOT_CAST,
    YES,
    CategoryRecord,
    PastVotes,
    RecordChoice,
    category_records,
    choose_by_record,
    personal_proxies,
)

from .helpers import past_question

TOPIC = create_category("housing")
WORDING = create_category("homes and housing")
OTHER = create_category("parks")


def _votes(**rows: list[int]) -> PastVotes:
    votes = np.array(list(rows.values()), dtype=np.int8)
    questions = tuple(f"q{index}" for index in range(votes.shape[1]))
    return PastVotes(tuple(rows), questions, votes, np.ones(votes.shape, dtype=np.bool_))


def _choose(past: PastVotes, *people: str, seed: int = 7) -> RecordChoice:
    """One topic covering every question, one district represented by rep."""
    return choose_by_record(
        past,
        {TOPIC.id: CategoryRecord(topic=TOPIC.id, own=past.questions)},
        [(person, TOPIC) for person in people],
        seed,
        {person: "rep" for person in past.people},
        {"rep": past.votes[past.people.index("rep")]},
    )


def _proxies(
    past: PastVotes, viewer_votes: list[int], choosing: set[str]
) -> dict[str, str]:
    return personal_proxies(
        past,
        np.array(viewer_votes, dtype=np.int8),
        "viewer",
        7,
        choosing,
        {person: "rep" for person in (*past.people, "viewer")},
        {"rep": past.votes[past.people.index("rep")]},
    )


def test_records_keep_topic_order_overlap_and_alternate_wordings() -> None:
    empty = create_category("forestry")
    history = CityHistory(
        (past_question("q2"), past_question("q1"), past_question("q3")),
        (),
        {
            "q1": frozenset({TOPIC.id, OTHER.id}),
            "q2": frozenset({OTHER.id}),
            "q3": frozenset({OTHER.id}),
        },
    )
    records = category_records(history, [TOPIC, WORDING, OTHER, empty], {WORDING.id: TOPIC.id})
    assert records[WORDING.id] == records[TOPIC.id]
    assert records[TOPIC.id].topic == TOPIC.id
    assert records[TOPIC.id].own == ("q1",)
    assert records[OTHER.id].own == ("q2", "q1", "q3")
    assert records[empty.id].own == ()


def test_one_question_can_pick_a_different_person_from_the_full_record() -> None:
    past = _votes(
        a=[YES] * 6, b=[YES] + [NO] * 5, c=[NO] + [YES] * 5, rep=[NO] * 6,
    )
    records = {
        TOPIC.id: CategoryRecord(topic=TOPIC.id, own=("q0",)),
        OTHER.id: CategoryRecord(topic=OTHER.id, own=past.questions[1:]),
    }
    result = choose_by_record(
        past, records, [("a", TOPIC)], 7,
        {person: "rep" for person in past.people}, {"rep": past.votes[3]},
    )
    assert result.chosen == (Delegation("a", TOPIC.id, "b"),)
    assert not result.ranked("a", OTHER.id)
    assert not result.ranked("b", TOPIC.id)
    assert _proxies(past, [NOT_CAST] * 6, {"a"}) == {"a": "c"}


def test_skips_use_the_choosers_office_ballot_for_topics_and_proxies() -> None:
    past = _votes(
        a=[YES] * 6,
        b=[NOT_CAST, NOT_CAST] + [YES] * 4,
        c=[YES] * 5 + [NO],
        north=[NO] * 6,
        south=[YES] * 6,
    )
    past.issued[1, 0] = False
    before = past.votes.copy()
    reps = {"a": "north", "b": "south", "c": "south", "north": "north", "south": "south"}
    office = {
        "north": np.array([YES, YES] + [NO] * 4, dtype=np.int8),
        "south": np.array([NO] * 6, dtype=np.int8),
    }
    # b cast four matching ballots. North covers both gaps, including the
    # question b was never issued. c cast five matches, South covers neither gap.
    result = choose_by_record(
        past, {TOPIC.id: CategoryRecord(topic=TOPIC.id, own=past.questions)},
        [("a", TOPIC)], 7, reps, office,
    )
    assert result.ranked("a", TOPIC.id) == ["b", "c"]
    assert result.chosen == (Delegation("a", TOPIC.id, "b"),)
    proxies = personal_proxies(
        past, np.zeros(6, dtype=np.int8), "viewer", 7, {"a"},
        {**reps, "viewer": "north"}, office,
    )
    assert proxies == {"a": "b"}
    np.testing.assert_array_equal(past.votes, before)


def test_separately_fitted_priors_can_reverse_a_perfect_raw_match() -> None:
    past = _votes(
        a=[YES] * 4, b=[YES] * 4, c=[YES, YES, NO, NO], rep=[YES, YES, YES, NO],
    )
    # All three regular residents supply the priors even if only a considers
    # delegating. a and b agree four times. Each pair involving c agrees twice.
    prior = fit_prior(np.array([4, 2, 4, 2, 2, 2]), np.full(6, 4))
    rep_prior = fit_prior(np.array([3, 3, 3]), np.full(3, 4))
    best = prior.posterior_mean(np.array([4]), np.array([4]))[0]
    baseline = rep_prior.posterior_mean(np.array([3]), np.array([4]))[0]
    assert best < baseline
    result = _choose(past, "a")
    assert result.no_improvement == 1 and result.no_record == 0
    assert not result.chosen and not result.ranked("a", TOPIC.id)
    assert not _proxies(past, [NOT_CAST] * 4, {"a"})


def test_equal_estimates_leave_the_representative_in_place() -> None:
    past = _votes(a=[YES] * 4, b=[YES] * 4, rep=[YES] * 4)
    result = _choose(past, "a", "b")
    assert result.no_improvement == result.considered == 2
    assert not result.chosen
    assert not _proxies(past, [YES] * 4, {"a", "b"})


def test_empty_record_is_distinct_from_losing_to_the_representative() -> None:
    past = _votes(a=[NOT_CAST] * 4, b=[YES] * 4, rep=[NO] * 4)
    result = _choose(past, "a", "rep", "outside")
    assert result.considered == result.no_record == 1 and result.no_improvement == 0
    assert not result.chosen and not result.ranked("a", TOPIC.id)
    assert not _proxies(past, [YES] * 4, {"a", "rep", "outside"})
    assert past.ballot("a", "q0") == past.ballot("outside", "q0") == NOT_CAST
    assert past.ballot("b", "q0") == YES


def test_a_topic_without_questions_has_no_evidence_even_for_active_voters() -> None:
    past = _votes(a=[YES], b=[YES], rep=[NO])
    records = {TOPIC.id: CategoryRecord(topic=TOPIC.id, own=())}
    result = choose_by_record(
        past, records, [("a", TOPIC)], 7,
        {person: "rep" for person in past.people}, {"rep": past.votes[2]},
    )
    assert result.no_record == 1 and result.no_improvement == 0
    assert not result.chosen and not result.ranked("a", TOPIC.id)


def test_officeholders_can_serve_another_district_but_do_not_delegate() -> None:
    past = _votes(a=[YES] * 4, b=[NO] * 4, north=[NO] * 4, south=[YES] * 4)
    reps = {"a": "north", "b": "south", "north": "north", "south": "south"}
    office = {"north": past.votes[2], "south": past.votes[3]}
    result = choose_by_record(
        past, {TOPIC.id: CategoryRecord(topic=TOPIC.id, own=past.questions)},
        [(person, TOPIC) for person in past.people], 7, reps, office,
    )
    assert result.considered == 2
    assert set(result.chosen) == {
        Delegation("a", TOPIC.id, "south"), Delegation("b", TOPIC.id, "north")
    }
    assert not result.ranked("north", TOPIC.id) and not result.ranked("south", TOPIC.id)


def test_exact_ties_are_seeded_and_exclude_self_and_own_rep() -> None:
    past = _votes(a=[YES] * 4, b=[YES] * 4, c=[YES] * 4, rep=[NO] * 4)
    winners = set()
    for seed in range(12):
        result = _choose(past, "a", seed=seed)
        assert result.chosen == _choose(past, "a", seed=seed).chosen
        assert set(result.ranked("a", TOPIC.id)) == {"b", "c"}
        assert result.chosen[0].delegate == result.ranked("a", TOPIC.id)[0]
        winners.add(result.chosen[0].delegate)
    assert winners == {"b", "c"}


def test_simultaneous_choices_keep_both_sides_of_a_topic_loop() -> None:
    past = _votes(
        a=[YES] * 4, b=[YES, YES, YES, NOT_CAST], c=[NO, NO, NO, YES], rep=[NO, NO, NO, YES],
    )
    # For a, b delivers four matches with fallback. For b, a delivers three.
    # a has the higher candidate estimate, b the greater gain over the rep.
    for order in (("a", "b"), ("b", "a")):
        result = _choose(past, *order)
        assert result.chosen == (
            Delegation("b", TOPIC.id, "a"),
            Delegation("a", TOPIC.id, "b"),
        )
        assert result.ranked("a", TOPIC.id) == ["b", "c"]
        assert result.no_record == result.no_improvement == 0
    assert _proxies(past, [NOT_CAST] * 4, {"a", "b"}) == {"a": "b", "b": "a"}


def test_simultaneous_choices_can_close_a_three_person_topic_loop() -> None:
    past = _votes(a=[YES] * 4, b=[YES] * 4, c=[YES] * 4, rep=[NO] * 4)
    # Each has two equally good candidates. This tie draw gives a full circle.
    result = _choose(past, "a", "b", "c", seed=15)
    assert result.chosen == (
        Delegation("a", TOPIC.id, "b"),
        Delegation("b", TOPIC.id, "c"),
        Delegation("c", TOPIC.id, "a"),
    )


def test_viewer_is_an_optional_proxy_only_with_a_record() -> None:
    past = _votes(a=[YES] * 4, b=[NO, NO, YES, NO], c=[NO] * 4, rep=[YES, YES, NO, NO])
    assert _proxies(past, [YES] * 4, {"a"}) == {"a": "viewer"}
    # Fallback on all four questions would otherwise score a blank viewer high
    # enough to qualify on the candidate prior alone.
    assert not _proxies(past, [NOT_CAST] * 4, {"a"})
