"""
The model's example city (scripts/build_liquid_model_city.py):

- model-city.json rebuilds byte for byte from the model's code, and, where
  the main run's city records are present, the city equals its record;
- every per-resident and per-question value in the file adds up to the
  model's own measures, at every level and under every arrangement;
- what the file says follows from its data does: whose ballot counted under
  arrangements 1 to 3 follows from who casts and the representatives, how
  each ballot arrived under arrangement 4 fits whose it was, and 4's
  delegations with the abstention fallback lose exactly the fallback's
  votes;
- the delegations and estimates agree with the rule of beating your
  representative;
- the personal proxy is one person for every topic, chosen only to beat the
  representative on the pooled record, and, where the ladder's city records
  are present, equals the ladder's recorded city;
- each resident's agreement with their stand-ins on new questions is the
  model's own, present exactly where the stand-in is.
"""

from __future__ import annotations

import importlib.util
import json
from collections.abc import Mapping
from pathlib import Path
from types import ModuleType
from typing import Any

import numpy as np
import pytest

from delegation.model import (
    ABSTENTION_FALLBACK,
    PROXY_REPRESENTATIVE_FALLBACK,
    DIRECT,
    FULL_TURNOUT,
    REPRESENTATIVE,
    REPRESENTATIVE_FALLBACK,
    REPRESENTATIVE_WITH_DIRECT,
    SWAPPED_FALLBACK,
    City,
    Result,
    measure_all,
)
from delegation.model.ladder import PROXIES
from delegation.model.runner import ORDER
from eval import delegation_model_proxy as proxy_benchmark
from eval.delegation_model import BENCHMARK_ID, has_cities

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "build_liquid_model_city.py"
BENCHMARK = ROOT / "eval" / "benchmarks" / BENCHMARK_ID
PROXY_BENCHMARK = ROOT / "eval" / "benchmarks" / proxy_benchmark.BENCHMARK_ID
ARRANGEMENTS = (*ORDER, *PROXIES)

Levels = Mapping[str, tuple[City, Mapping[str, Result]]]


@pytest.fixture(scope="module")
def builder() -> ModuleType:
    spec = importlib.util.spec_from_file_location("build_liquid_model_city", SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture(scope="module")
def levels(builder: ModuleType) -> Levels:
    computed: Levels = builder.compute()
    return computed


@pytest.fixture(scope="module")
def committed(builder: ModuleType) -> dict[str, Any]:
    return dict(json.loads(builder.OUT.read_text(encoding="utf-8")))


def _grid(rows: list[str]) -> np.ndarray:
    """Strings of 1 and 0, one per resident, as a [resident, question] array."""
    return np.array([[c == "1" for c in row] for row in rows], dtype=np.bool_)


class TestBuild:
    def test_the_committed_file_rebuilds_byte_for_byte(
        self, builder: ModuleType, levels: Levels
    ) -> None:
        body = builder.dumps(builder.build(levels)).encode("utf-8")
        assert builder.OUT.read_bytes() == body

    def test_the_city_is_its_recorded_city(self, builder: ModuleType, levels: Levels) -> None:
        if not has_cities(BENCHMARK):
            pytest.skip("the main run's city records are not present")
        assert builder.check_recorded(levels)

    def test_the_proxy_is_the_ladders_recorded_city(
        self, builder: ModuleType, levels: Levels
    ) -> None:
        if not proxy_benchmark.has_cities(PROXY_BENCHMARK):
            pytest.skip("the ladder's city records are not present")
        assert builder.check_recorded_proxy(levels)

    def test_it_is_labelled_and_complete(self, committed: dict[str, Any]) -> None:
        assert committed["label"] == "model"
        assert committed["position"] == 1 and committed["seed"] == 1_000_000_001
        assert committed["quoted_level"] == "0.5" and committed["full_levels"] == ["0.5"]
        assert committed["arrangements"] == list(ARRANGEMENTS)
        assert len(committed["district"]) == len(committed["views"]) == 500
        assert all(
            len(row) == len(committed["question_topic"]) == 160 for row in committed["views"]
        )
        for label, level in committed["by_level"].items():
            assert ("votes" in level) == (label in committed["full_levels"]), label


class TestAddsUp:
    def test_every_resident_and_question_adds_up_to_the_measures(
        self, levels: Levels, committed: dict[str, Any]
    ) -> None:
        for label, (city, results) in levels.items():
            measured = measure_all(city, results)
            level = committed["by_level"][label]
            full = level["arrangements"][FULL_TURNOUT]["winners"]
            for name in ARRANGEMENTS:
                m = measured[name]
                values = level["arrangements"][name]
                if name == FULL_TURNOUT:
                    stand_in = [0] * city.size
                elif name == DIRECT:
                    stand_in = level["direct_stand_in"]
                else:
                    stand_in = level["stand_in"]
                assert sum(stand_in) == m.stand_in.pairs, (label, name)
                assert sum(values["match"]) == m.stand_in.matching, (label, name)
                assert sum(values["against"]) == m.stand_in.against, (label, name)
                for s, a, b in zip(stand_in, values["match"], values["against"], strict=True):
                    assert a + b <= s, (label, name)
                assert sum(values["overhead"]) == m.overhead, (label, name)
                assert sum(values["largest"]) == m.largest_sum, (label, name)
                assert max(values["largest"]) == m.largest_max, (label, name)
                agree = sum(x == y for x, y in zip(values["winners"], full, strict=True))
                assert agree == m.agree, (label, name)
            light = sum(v < 0.1 * city.record.shape[1] for v in level["past_votes"])
            assert light == measured[DIRECT].light_residents, label

    def test_the_quoted_level_holds_its_records_and_delegations(
        self, levels: Levels, committed: dict[str, Any]
    ) -> None:
        city, results = levels["0.5"]
        level = committed["by_level"]["0.5"]
        votes = level["votes"]
        assert [sum(row) for row in votes["record"]] == level["past_votes"]
        assert (_grid(votes["casts"]) == city.casts).all()
        for name, delegate in votes["delegate"].items():
            choice = results[name].choice
            assert choice is not None
            assert delegate == choice.delegate.tolist(), name
        assert votes["decider"] == {
            REPRESENTATIVE_FALLBACK: results[REPRESENTATIVE_FALLBACK].resolution.decider.tolist()
        }
        assert list(votes["how"]) == [REPRESENTATIVE_FALLBACK]
        assert list(votes["proxy"]) == list(PROXIES)
        for name, proxy in votes["proxy"].items():
            choice = results[name].choice
            assert choice is not None
            # One person for every topic
            assert (choice.delegate == np.array(proxy)[:, None]).all(), name

    def test_agreement_on_new_questions_is_the_models(
        self, builder: ModuleType, levels: Levels, committed: dict[str, Any]
    ) -> None:
        city, results = levels["0.5"]
        agreement = builder._agreement()
        assert committed["agreement_questions"] == agreement.questions_per_topic
        held = committed["by_level"]["0.5"]["votes"]["agreement"]
        representative = city.election.elected[city.population.district]
        others = {
            "representative": np.repeat(representative[:, None], city.topics, axis=1),
            "proxy": np.repeat(
                np.array(committed["by_level"]["0.5"]["votes"]["proxy"][PROXY_REPRESENTATIVE_FALLBACK])[
                    :, None
                ],
                city.topics,
                axis=1,
            ),
            "delegate": np.array(committed["by_level"]["0.5"]["votes"]["delegate"][REPRESENTATIVE_FALLBACK]),
        }
        assert list(held) == list(others)
        for name, other in others.items():
            for v in range(city.size):
                for k in range(city.topics):
                    value = held[name][v][k]
                    if other[v, k] == -1:
                        assert value is None, (name, v, k)
                    else:
                        # Shares of 1,000 questions are whole thousandths
                        expected = agreement.shares[k][v, other[v, k]] * 1000
                        assert value == round(expected) and abs(value - expected) < 1e-6, (name, v, k)


class TestWhatFollows:
    """Claims the file makes about what can be worked out from it."""

    @staticmethod
    def _setup(committed: dict[str, Any]) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        level = committed["by_level"]["0.5"]
        casts = _grid(level["votes"]["casts"])
        direct_casts = casts.copy()
        for resident, row in level["votes"]["direct_casts"].items():
            direct_casts[int(resident)] = [c == "1" for c in row]
        representative = np.array(level["representatives"])[np.array(committed["district"])]
        return casts, direct_casts, representative, np.arange(len(casts))[:, None]

    def test_whose_ballot_counted_under_1_to_3_follows_from_who_casts(
        self, levels: Levels, committed: dict[str, Any]
    ) -> None:
        _, results = levels["0.5"]
        casts, direct_casts, representative, me = self._setup(committed)
        rep = np.broadcast_to(representative[:, None], casts.shape)
        rep_casts = casts[rep, np.arange(casts.shape[1])[None, :]]
        expected = {
            DIRECT: np.where(direct_casts, me, -1),
            REPRESENTATIVE: np.where(rep_casts, rep, -1),
            REPRESENTATIVE_WITH_DIRECT: np.where(casts, me, np.where(rep_casts, rep, -1)),
        }
        for name, decider in expected.items():
            assert (results[name].resolution.decider == decider).all(), name

    def test_how_a_ballot_arrived_fits_whose_it_was(self, committed: dict[str, Any]) -> None:
        votes = committed["by_level"]["0.5"]["votes"]
        codes = committed["how"]
        casts, _, representative, me = self._setup(committed)
        decider = np.array(votes["decider"][REPRESENTATIVE_FALLBACK])
        how = np.array([list(row) for row in votes["how"][REPRESENTATIVE_FALLBACK]])
        delegate = np.array(votes["delegate"][REPRESENTATIVE_FALLBACK])
        has_delegate = delegate[:, np.array(committed["question_topic"])] != -1
        rep = representative[:, None]
        assert ((how == codes["own"]) == casts).all()
        assert (decider[casts] == np.broadcast_to(me, casts.shape)[casts]).all()
        assert ((how == codes["none"]) == (decider == -1)).all()
        through = how == codes["delegate"]
        assert (
            has_delegate[through].all() and (decider[through] != me.repeat(160, 1)[through]).all()
        )
        # A chain can end at the resident's own representative, when their
        # delegate (or someone further on) chose them
        assert (decider[through] == np.broadcast_to(rep, decider.shape)[through]).any()
        for code, delegating in ((codes["kept"], False), (codes["fallback"], True)):
            mask = how == code
            assert mask.any(), code
            assert (decider[mask] == np.broadcast_to(rep, decider.shape)[mask]).all(), code
            assert (has_delegate[mask] == delegating).all(), code

    def test_the_abstention_fallback_loses_exactly_the_fallbacks_votes(
        self, levels: Levels, committed: dict[str, Any]
    ) -> None:
        _, results = levels["0.5"]
        votes = committed["by_level"]["0.5"]["votes"]
        decider = np.array(votes["decider"][REPRESENTATIVE_FALLBACK])
        how = np.array([list(row) for row in votes["how"][REPRESENTATIVE_FALLBACK]])
        expected = np.where(how == committed["how"]["fallback"], -1, decider)
        assert (results[SWAPPED_FALLBACK].resolution.decider == expected).all()

    def test_a_delegate_is_chosen_only_to_beat_the_representative(
        self, committed: dict[str, Any]
    ) -> None:
        votes = committed["by_level"]["0.5"]["votes"]
        for name in (REPRESENTATIVE_FALLBACK, ABSTENTION_FALLBACK):
            delegate = votes["delegate"][name]
            estimate = votes["estimate"][name]
            for v, row in enumerate(delegate):
                for k, chosen in enumerate(row):
                    candidate = estimate["candidate"][v][k]
                    held = estimate["representative"][v][k]
                    if chosen != -1:
                        # Rounding to thousandths can make a narrow lead a tie
                        assert candidate is not None and candidate >= held, (name, v, k)
                    elif candidate is not None:
                        assert candidate <= held, (name, v, k)

    def test_a_proxy_is_chosen_only_to_beat_the_representative(
        self, committed: dict[str, Any]
    ) -> None:
        votes = committed["by_level"]["0.5"]["votes"]
        proxy = votes["proxy"][PROXY_REPRESENTATIVE_FALLBACK]
        estimate = votes["proxy_estimate"]
        representatives = set(committed["by_level"]["0.5"]["representatives"])
        for v, chosen in enumerate(proxy):
            candidate = estimate["candidate"][v]
            held = estimate["representative"][v]
            if chosen != -1:
                assert v not in representatives, v
                # Rounding to thousandths can make a narrow lead a tie
                assert candidate is not None and candidate >= held, v
            elif candidate is not None:
                assert candidate <= held, v
