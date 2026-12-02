"""Tests for the walkthrough's preset scenarios (delegation/presets.py)."""

from __future__ import annotations

from collections.abc import Iterable, Mapping

from delegation import CategoryId, PersonId, resolve_question
from delegation.graph import QuestionResolution
from delegation.presets import Busiest, busiest_delegate, first_loop

from .helpers import cid, network_of

VIEWER = "you"


def resolutions(
    residents: Iterable[PersonId],
    delegations: Iterable[tuple[PersonId, str, PersonId]],
    questions: Mapping[str, Mapping[str, float]],
) -> list[QuestionResolution]:
    """Resolve each question, given as category text to judged probability."""
    network = network_of(residents, delegations)
    judgments: dict[tuple[str, CategoryId], float] = {
        (question, cid(text)): probability
        for question, about in questions.items()
        for text, probability in about.items()
    }
    voters = tuple(sorted(network.persons))
    return [
        resolve_question(network, question, voters, judgments) for question in questions
    ]


class TestBusiestDelegate:
    def test_counts_the_viewers_questions_first(self) -> None:
        found = resolutions(
            [VIEWER, "a", "b", "x", "y"],
            [(VIEWER, "transport", "a"), (VIEWER, "parks", "b"), ("x", "parks", "b"), ("y", "parks", "b")],
            {
                "q1": {"transport": 0.9, "parks": 0.0},
                "q2": {"transport": 0.9, "parks": 0.0},
                "q3": {"transport": 0.0, "parks": 0.9},
            },
        )
        # b holds more votes in all, but a decides more of the viewer's
        assert busiest_delegate(found, VIEWER) == Busiest("a", yours=2, others=0)

    def test_ties_go_to_more_held_votes_then_the_smaller_id(self) -> None:
        questions = {
            "q1": {"transport": 0.9, "parks": 0.0},
            "q2": {"transport": 0.0, "parks": 0.9},
        }
        more = resolutions(
            [VIEWER, "a", "b", "x"],
            [(VIEWER, "transport", "a"), (VIEWER, "parks", "b"), ("x", "parks", "b")],
            questions,
        )
        assert busiest_delegate(more, VIEWER) == Busiest("b", yours=1, others=1)
        even = resolutions(
            [VIEWER, "a", "b"],
            [(VIEWER, "transport", "b"), (VIEWER, "parks", "a")],
            questions,
        )
        assert busiest_delegate(even, VIEWER) == Busiest("a", yours=1, others=0)

    def test_nobody_when_the_viewer_keeps_everything(self) -> None:
        found = resolutions(
            [VIEWER, "a", "x"], [("x", "parks", "a")], {"q1": {"parks": 0.9}}
        )
        assert busiest_delegate(found, VIEWER) is None


class TestFirstLoop:
    def test_finds_a_loop_through_different_categories(self) -> None:
        found = resolutions(
            [VIEWER, "a"],
            [(VIEWER, "transport", "a"), ("a", "parks", VIEWER)],
            {
                "q1": {"transport": 0.9, "parks": 0.0},
                "q2": {"transport": 0.9, "parks": 0.9},
            },
        )
        hit = first_loop(found, VIEWER)
        assert hit is not None
        resolution, trace = hit
        assert resolution.question == "q2"
        assert trace.loop is not None and set(trace.loop) == {VIEWER, "a"}
        assert trace.resolver == VIEWER

    def test_none_without_a_loop(self) -> None:
        found = resolutions(
            [VIEWER, "a"], [(VIEWER, "transport", "a")], {"q1": {"transport": 0.9}}
        )
        assert first_loop(found, VIEWER) is None
