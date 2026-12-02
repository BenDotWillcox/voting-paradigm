"""Tests for the city's past questions, the record delegates are chosen by."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from delegation.history import (
    HISTORY_SCHEMA,
    InvalidHistoryError,
    load_history,
    read_past_question,
)
from delegation.scenario import load_scenario

HISTORY = load_history()


def _question(**overrides: Any) -> dict[str, Any]:
    raw: dict[str, Any] = {
        "id": "h999",
        "jurisdiction": "city",
        "kind": "Tax measure",
        "title": "A test tax",
        "summary": "Adds a test tax.",
        "support": {"appeal": 0.0, "lean": [0.4, 0.0, 0.0]},
    }
    raw.update(overrides)
    return raw


def _write(path: Path, measures: list[dict[str, Any]]) -> Path:
    path.write_text(
        json.dumps(
            {
                "schema": HISTORY_SCHEMA,
                "batches": [{"id": "test", "measures": measures}],
            }
        ),
        encoding="utf-8",
    )
    return path


class TestHistoryFile:
    def test_loads_with_unique_ids(self) -> None:
        ids = [past.question.id for past in HISTORY]
        assert len(ids) >= 25
        assert len(ids) == len(set(ids))

    def test_ids_do_not_clash_with_the_current_measures(self) -> None:
        current = {question.id for question in load_scenario().questions}
        assert not current & {past.question.id for past in HISTORY}

    def test_every_question_is_yes_or_no(self) -> None:
        for past in HISTORY:
            assert [option.id for option in past.question.options] == ["yes", "no"]

    def test_fiscal_tags_agree_with_the_spending_lean(self) -> None:
        tagged = [past for past in HISTORY if past.fiscal is not None]
        assert tagged
        for past in tagged:
            spending = past.support.options["yes"].lean[0]
            assert spending > 0 if past.fiscal == "raises" else spending < 0


class TestRules:
    def test_raising_question_must_lean_toward_spending(self) -> None:
        raw = _question(fiscal="raises", support={"lean": [-0.2, 0.0, 0.0]})
        with pytest.raises(InvalidHistoryError, match="raises"):
            read_past_question(raw, "test")

    def test_cutting_question_must_lean_against_spending(self) -> None:
        raw = _question(fiscal="cuts", support={"lean": [0.2, 0.0, 0.0]})
        with pytest.raises(InvalidHistoryError, match="cuts"):
            read_past_question(raw, "test")

    def test_district_site_must_lie_in_the_district(self) -> None:
        # Northside is the north half of the unit square
        raw = _question(
            jurisdiction="district-1",
            support={"lean": [0.0, 0.0, 0.0], "site": [0.5, 0.2], "local": 0.2},
        )
        with pytest.raises(InvalidHistoryError, match="outside"):
            read_past_question(raw, "test")

    def test_needs_a_lean_on_every_dimension(self) -> None:
        with pytest.raises(InvalidHistoryError, match="each of the"):
            read_past_question(_question(support={"lean": [0.1]}), "test")

    def test_rejects_unknown_jurisdiction_and_options(self) -> None:
        with pytest.raises(InvalidHistoryError, match="jurisdiction"):
            read_past_question(_question(jurisdiction="district-9"), "test")
        with pytest.raises(InvalidHistoryError, match="yes/no"):
            read_past_question(_question(ballot_type="ranked"), "test")

    def test_rejects_a_repeated_id_and_a_wrong_schema(self, tmp_path: Path) -> None:
        twice = _write(tmp_path / "twice.json", [_question(), _question()])
        with pytest.raises(InvalidHistoryError, match="used twice"):
            load_history(twice)
        wrong = tmp_path / "wrong.json"
        wrong.write_text(json.dumps({"schema": "other", "batches": []}), encoding="utf-8")
        with pytest.raises(InvalidHistoryError, match="schema"):
            load_history(wrong)

    def test_reads_a_valid_question(self, tmp_path: Path) -> None:
        path = _write(tmp_path / "ok.json", [_question(fiscal="raises")])
        (past,) = load_history(path)
        assert past.question.title == "A test tax"
        assert past.fiscal == "raises"
        assert past.batch == "test"
