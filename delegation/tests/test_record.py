"""Tests for choosing delegates by record (delegation/record.py)."""

from __future__ import annotations

import numpy as np
import pytest

from delegation import Delegation, create_category
from delegation.history import CityHistory, PastQuestion
from delegation.record import (
    NO,
    NOT_CAST,
    YES,
    PastVotes,
    _calibrate,
    category_records,
    choose_by_record,
    recommend,
)

from .helpers import past_question

TOPIC = create_category("the topic")
BROAD = create_category("a broad topic")
WIDER = create_category("a wider topic")
NARROW = create_category("a narrow topic")
ALONE = create_category("a topic on its own")
WORDING = create_category("the narrow one, in other words")


def _history(counts: dict[str, int]) -> CityHistory:
    """Questions about one category each, in the order given."""
    questions: list[PastQuestion] = []
    about: dict[str, frozenset[str]] = {}
    for category_id, count in counts.items():
        for _ in range(count):
            qid = f"h{len(questions) + 1:03d}"
            questions.append(past_question(qid))
            about[qid] = frozenset({category_id})
    return CityHistory(tuple(questions), (), about)


def _votes(rows: dict[str, list[int]]) -> PastVotes:
    people = tuple(rows)
    votes = np.array([rows[person] for person in people], dtype=np.int8)
    questions = tuple(f"q{index}" for index in range(votes.shape[1]))
    return PastVotes(people, questions, votes, np.ones(votes.shape, dtype=np.bool_))


class TestCategoryRecords:
    HISTORY = _history(
        {NARROW.id: 3, BROAD.id: 12, WIDER.id: 15, ALONE.id: 2, TOPIC.id: 11}
    )
    CATEGORIES = [NARROW, BROAD, WIDER, ALONE, TOPIC, WORDING]
    NESTING = [(NARROW.id, BROAD.id), (NARROW.id, WIDER.id), (TOPIC.id, BROAD.id)]

    def test_a_short_record_falls_back_to_the_longest_broad_one(self) -> None:
        records = category_records(
            self.HISTORY, self.CATEGORIES, {WORDING.id: NARROW.id}, self.NESTING
        )
        narrow = records[NARROW.id]
        assert narrow.source == WIDER.id
        assert len(narrow.questions) == 15
        # Its own questions are still the decisions it covers
        assert len(narrow.own) == 3

    def test_a_wording_uses_its_pool_categorys_record(self) -> None:
        records = category_records(
            self.HISTORY, self.CATEGORIES, {WORDING.id: NARROW.id}, self.NESTING
        )
        assert records[WORDING.id] == records[NARROW.id]
        assert records[WORDING.id].topic == NARROW.id

    def test_a_long_enough_record_is_used_even_inside_a_broad_one(self) -> None:
        records = category_records(
            self.HISTORY, self.CATEGORIES, {WORDING.id: NARROW.id}, self.NESTING
        )
        assert records[TOPIC.id].source == TOPIC.id
        assert len(records[TOPIC.id].questions) == 11

    def test_a_category_inside_nothing_keeps_its_short_record(self) -> None:
        records = category_records(
            self.HISTORY, self.CATEGORIES, {WORDING.id: NARROW.id}, self.NESTING
        )
        assert records[ALONE.id].source == ALONE.id
        assert len(records[ALONE.id].questions) == 2

    def test_the_minimum_decides_when_to_fall_back(self) -> None:
        records = category_records(
            self.HISTORY, self.CATEGORIES, {WORDING.id: NARROW.id}, self.NESTING, 12
        )
        assert records[TOPIC.id].source == BROAD.id


class TestChooseByRecord:
    # a and b always agree, c always disagrees, d never voted
    VOTES = _votes(
        {
            "a": [YES, YES, NO, NO, YES, NO],
            "b": [YES, YES, NO, NO, YES, NO],
            "c": [NO, NO, YES, YES, NO, YES],
            "d": [NOT_CAST] * 6,
        }
    )
    RECORDS = category_records(
        CityHistory(
            tuple(past_question(f"q{index}") for index in range(6)),
            (),
            {f"q{index}": frozenset({TOPIC.id}) for index in range(6)},
        ),
        [TOPIC],
        {},
        [],
    )
    CONSIDERED = [(person, TOPIC) for person in ("a", "b", "c", "d")]

    def test_a_mutual_best_match_is_refused_on_the_weaker_side(self) -> None:
        choice = choose_by_record(self.VOTES, self.RECORDS, self.CONSIDERED, 7, 0.5)
        assert Delegation("a", TOPIC.id, "b") in choice.chosen
        assert choice.refused == (Delegation("b", TOPIC.id, "a"),)

    def test_someone_with_no_ballot_keeps_the_category(self) -> None:
        choice = choose_by_record(self.VOTES, self.RECORDS, self.CONSIDERED, 7, 0.5)
        assert all(d.delegator != "d" for d in (*choice.chosen, *choice.refused))
        assert choice.ranked("d", TOPIC.id) == []

    def test_the_level_is_the_strictest_within_the_cap(self) -> None:
        # Six past decisions each; a strong match for a, a weak one for c
        loose = choose_by_record(self.VOTES, self.RECORDS, self.CONSIDERED, 7, 0.5)
        assert loose.feasible and loose.decisions == 24
        assert loose.overhead == pytest.approx(0.5)  # b refused, d has no ballot
        assert [d.delegator for d in loose.chosen] == ["a", "c"]
        strict = choose_by_record(self.VOTES, self.RECORDS, self.CONSIDERED, 7, 0.8)
        assert strict.overhead == pytest.approx(0.75)
        assert [d.delegator for d in strict.chosen] == ["a"]
        assert strict.acceptance > loose.acceptance

    def test_an_unreachable_cap_uses_the_lowest_overhead(self) -> None:
        choice = choose_by_record(self.VOTES, self.RECORDS, self.CONSIDERED, 7, 0.1)
        assert not choice.feasible
        assert choice.overhead == pytest.approx(0.5)

    def test_every_chosen_delegate_clears_the_level_and_ranks_first(self) -> None:
        choice = choose_by_record(self.VOTES, self.RECORDS, self.CONSIDERED, 7, 0.5)
        for d in choice.chosen:
            assert choice.lower(d.delegator, d.category, d.delegate) >= choice.acceptance
            assert choice.ranked(d.delegator, d.category)[0] == d.delegate

    def test_it_is_deterministic(self) -> None:
        first = choose_by_record(self.VOTES, self.RECORDS, self.CONSIDERED, 7, 0.5)
        again = choose_by_record(self.VOTES, self.RECORDS, self.CONSIDERED, 7, 0.5)
        assert (first.acceptance, first.chosen, first.refused) == (
            again.acceptance,
            again.chosen,
            again.refused,
        )

    def test_a_cap_outside_zero_to_one_is_rejected(self) -> None:
        with pytest.raises(ValueError):
            choose_by_record(self.VOTES, self.RECORDS, self.CONSIDERED, 7, 1.5)

    def test_ballots_by_person_and_question(self) -> None:
        assert self.VOTES.ballot("a", "q0") == YES
        assert self.VOTES.ballot("c", "q0") == NO
        assert self.VOTES.ballot("nobody", "q0") == NOT_CAST


class TestCalibrate:
    def test_highest_level_within_the_cap(self) -> None:
        # Overhead falls 1.0 -> 0.6 -> 0.2 -> 0.0 as the level falls
        bounds, weights = [0.9, 0.7, 0.5], [4, 4, 2]
        refused = [False, False, False]
        level, overhead, feasible = _calibrate(bounds, weights, refused, 10, 0.25)
        assert (level, feasible) == (0.7, True) and overhead == pytest.approx(0.2)
        assert _calibrate(bounds, weights, refused, 10, 0.0) == (0.5, 0.0, True)

    def test_a_refusal_delegates_nothing(self) -> None:
        # The refused pair adds nothing, so 0.7 is no better than 0.9 and the
        # higher level is kept, as in the study
        level, overhead, feasible = _calibrate([0.9, 0.7], [5, 5], [False, True], 10, 0.4)
        assert (level, feasible) == (0.9, False)
        assert overhead == pytest.approx(0.5)

    def test_tied_bounds_enter_together(self) -> None:
        level, overhead, _ = _calibrate([0.8, 0.8, 0.4], [3, 3, 4], [False] * 3, 10, 0.4)
        assert level == 0.8 and overhead == pytest.approx(0.4)

    def test_edge_cases(self) -> None:
        assert _calibrate([], [], [], 0, 0.1) == (1.0, 0.0, True)
        assert _calibrate([0.5], [3], [False], 3, 1.0) == (1.0, 1.0, True)


class TestRecommend:
    """Ranking residents for someone outside them, as residents rank their delegates."""

    VOTES = _votes(
        {
            "same": [YES, YES, NO, NO],
            "mostly": [YES, YES, NO, YES],
            "absent": [NOT_CAST, NOT_CAST, NO, NO],
            "opposite": [NO, NO, YES, YES],
        }
    )
    OWN = np.array([YES, YES, NO, NO], dtype=np.int8)

    def test_ranks_by_agreement_with_absence_as_a_miss(self) -> None:
        ranked = recommend(self.VOTES, self.OWN, self.VOTES.questions, seed=1)
        assert [m.person for m in ranked] == ["same", "mostly", "absent", "opposite"]
        assert [(m.agreed, m.votes) for m in ranked] == [(4, 4), (3, 4), (2, 4), (0, 4)]
        assert [m.lower for m in ranked] == sorted((m.lower for m in ranked), reverse=True)

    def test_counts_only_the_records_questions_and_own_ballots(self) -> None:
        own = np.array([YES, NOT_CAST, NO, NO], dtype=np.int8)
        ranked = recommend(self.VOTES, own, ("q0", "q1", "q3"), seed=1)
        # q1 was not voted on, so two trials: q0 and q3
        assert {m.votes for m in ranked} == {2}
        assert ranked[0].person == "same" and ranked[0].agreed == 2

    def test_a_limit_keeps_the_best(self) -> None:
        ranked = recommend(self.VOTES, self.OWN, self.VOTES.questions, seed=1, limit=2)
        assert [m.person for m in ranked] == ["same", "mostly"]

    def test_nobody_without_a_ballot_in_the_record(self) -> None:
        own = np.array([NOT_CAST, NOT_CAST, NO, NO], dtype=np.int8)
        assert recommend(self.VOTES, own, ("q0", "q1"), seed=1) == []
        nothing = np.full(4, NOT_CAST, dtype=np.int8)
        assert recommend(self.VOTES, nothing, self.VOTES.questions, seed=1) == []

    def test_a_ballot_per_past_question_is_needed(self) -> None:
        with pytest.raises(ValueError):
            recommend(self.VOTES, self.OWN[:3], self.VOTES.questions, seed=1)

    def test_ties_follow_the_seeded_key(self) -> None:
        tied = _votes({"a": [YES, NO], "b": [YES, NO], "c": [YES, NO]})
        own = np.array([YES, NO], dtype=np.int8)
        orders = {
            tuple(m.person for m in recommend(tied, own, tied.questions, seed=seed))
            for seed in range(20)
        }
        assert len(orders) > 1
        assert recommend(tied, own, tied.questions, seed=3) == recommend(
            tied, own, tied.questions, seed=3
        )
