"""
The essay's computed numbers (scripts/build_liquid_essay_numbers.py):

- essay-numbers.json rebuilds byte for byte from the committed example city
  and belief model;
- its counts add up: the city's residents, the proxy's choosers, and every
  handed-on vote under arrangement 4 (first delegate, further along a chain,
  or nobody who voted);
- the featured resident is the city's median case Figure 1's rule picks, and their numbers
  are the city file's;
- the example city's stand-in fidelity is Figure 6's running total;
- who is chosen as a delegate adds up, and perfect information chooses
  fewer people than records do;
- the winner's curse arithmetic is right where it can be checked by hand,
  and agrees with a seeded simulation;
- the model's turnout against Geneva's register uses the model's own spread,
  and both distributions are complete;
- the belief-model numbers are the fit's own.
"""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path
from types import ModuleType
from typing import Any

import numpy as np
import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "build_liquid_essay_numbers.py"


@pytest.fixture(scope="module")
def builder() -> ModuleType:
    spec = importlib.util.spec_from_file_location("build_liquid_essay_numbers", SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture(scope="module")
def committed(builder: ModuleType) -> dict[str, Any]:
    return dict(json.loads(builder.OUT.read_text(encoding="utf-8")))


@pytest.fixture(scope="module")
def city(builder: ModuleType) -> dict[str, Any]:
    return dict(json.loads(builder.CITY.read_text(encoding="utf-8")))


def test_rebuilds_byte_for_byte(builder: ModuleType) -> None:
    assert builder.OUT.read_bytes() == builder.dumps(builder.build()).encode("utf-8")


def test_city_counts_add_up(committed: dict[str, Any]) -> None:
    city = committed["city"]
    representative = city["representative"]
    assert representative["residents"] == city["residents"] - city["representatives"]
    proxy = city["proxy"]
    assert proxy["residents"] + proxy["without"] == city["residents"]
    assert proxy["without_representatives"] + proxy["without_kept"] == proxy["without"]
    assert proxy["without_representatives"] == city["representatives"]
    assert 0 <= proxy["better_on_every_topic"] <= proxy["residents"]
    assert city["one_or_many"]["residents"] <= proxy["residents"]
    assert city["scored_per_topic"] * city["topics"] == city["scored_questions"]
    assert city["rates"]["rare_share"] + city["rates"]["frequent_share"] <= 1
    assert city["one_or_many"]["per_topic_better_share"] + city["one_or_many"][
        "proxy_at_least_as_good_share"
    ] == pytest.approx(1, abs=2e-6)


def test_city_stand_in_fidelity(committed: dict[str, Any], city: dict[str, Any]) -> None:
    level = city["by_level"][city["quoted_level"]]
    fidelity = committed["city"]["stand_in_fidelity"]
    keys = {
        "representative_with_direct": "representative_with_direct",
        "proxy": "proxy_representative_fallback",
        "per_topic": "liquid_representative_fallback",
    }
    for name, key in keys.items():
        match = level["arrangements"][key]["match"]
        # A resident's matching ballots never exceed the questions they skip
        assert all(0 <= m <= s for m, s in zip(match, level["stand_in"], strict=True))
        assert fidelity[name] == pytest.approx(sum(match) / sum(level["stand_in"]), abs=1e-6)
    assert fidelity["representative_with_direct"] < fidelity["per_topic"] < fidelity["proxy"]


def test_who_is_chosen(committed: dict[str, Any], city: dict[str, Any]) -> None:
    level = city["by_level"][city["quoted_level"]]
    rate = [r / 1000 for r in level["rate"]]
    residents = len(rate)
    topics = len(city["topics"])
    who = committed["city"]["who_is_chosen"]
    keys = {"record": "liquid_representative_fallback", "perfect": "perfect_representative_fallback"}
    for name, key in keys.items():
        rows = level["votes"]["delegate"][key]
        picked = [d for row in rows for d in row if d != -1]
        assert who[name]["delegations"] == len(picked) <= residents * topics
        assert who[name]["different_people"] == len(set(picked))
        assert who[name]["different_people_per_topic_median"] <= who[name]["different_people"]
        frequent = sum(rate[d] > 0.9 for d in picked) / len(picked)
        assert who[name]["frequent_voter_share"] == pytest.approx(frequent, abs=1e-6)
    assert who["perfect"]["different_people"] < who["record"]["different_people"]


def test_chains_add_up(committed: dict[str, Any], city: dict[str, Any]) -> None:
    chains = committed["city"]["chains"]
    assert chains["first_delegate"] + chains["further"] + chains["found_nobody"] == chains["handed"]
    assert chains["found_nobody_at_kept_topic"] + chains["found_nobody_on_loop"] == chains["found_nobody"]
    by_steps = {int(k): v for k, v in chains["by_steps"].items()}
    assert by_steps[1] == chains["first_delegate"]
    assert sum(v for k, v in by_steps.items() if k > 1) == chains["further"]
    assert max(by_steps) == chains["longest"]
    # Every vote not cast by the resident or kept on a kept topic is handed on
    votes = city["by_level"][committed["city"]["level"]]["votes"]
    how = votes["how"][chains["arrangement"]]
    letter = city["how"]
    own = sum(row.count(letter["own"]) for row in how)
    delegates = votes["delegate"][chains["arrangement"]]
    kept_topic = sum(
        votes["casts"][r][q] != "1" and delegates[r][t] == -1
        for r in range(len(how))
        for q, t in enumerate(city["question_topic"])
    )
    assert own + kept_topic + chains["handed"] == len(how) * chains["questions"]


def test_featured_resident_is_the_city_files(committed: dict[str, Any], city: dict[str, Any]) -> None:
    featured = committed["city"]["featured"]
    resident = featured["resident"]
    level = city["by_level"][committed["city"]["level"]]
    votes = level["votes"]
    assert featured["representative"] == level["representatives"][city["district"][resident]]
    assert featured["proxy"] == votes["proxy"]["proxy_representative_fallback"][resident]
    assert featured["delegates"] == votes["delegate"]["liquid_representative_fallback"][resident]
    # Figure 1's rule picks from residents with a proxy and at least one
    # delegate, the one nearest the middle on four measures
    assert featured["proxy"] != -1 and any(d != -1 for d in featured["delegates"])
    assert featured["different_delegates"] == len({d for d in featured["delegates"] if d != -1})
    records = sorted(
        sum(votes["record"][i])
        for i, row in enumerate(votes["delegate"]["liquid_representative_fallback"])
        if any(d != -1 for d in row) and votes["proxy"]["proxy_representative_fallback"][i] != -1
    )
    rank = records.index(featured["record_total"]) / len(records)
    assert 0.35 < rank < 0.65
    assert featured["representative_agreement"] == [
        v / 1000 for v in votes["agreement"]["representative"][resident]
    ]
    assert featured["record_total"] == sum(votes["record"][resident])


def test_expected_best_by_hand(builder: ModuleType) -> None:
    # One candidate: the binomial mean
    assert builder.expected_best(24, 1, 0.65) == pytest.approx(24 * 0.65)
    # One question, two candidates: P(at least one matches)
    assert builder.expected_best(1, 2, 0.65) == pytest.approx(1 - 0.35**2)
    assert builder.expected_best(24, 499, 0.65) > builder.expected_best(24, 50, 0.65)


def test_expected_best_matches_simulation(builder: ModuleType, committed: dict[str, Any]) -> None:
    curse = committed["winners_curse"]
    one = curse["one_topic"]
    rng = np.random.default_rng(20261210)
    draws = rng.binomial(one["questions"], curse["imagined_agreement"], size=(4000, curse["candidates"]))
    assert draws.max(axis=1).mean() == pytest.approx(one["expected_best"], abs=0.05)


def test_turnout_against_geneva(builder: ModuleType, committed: dict[str, Any]) -> None:
    from delegation.comparison.population import TURNOUT_LOGIT_SD, mean_turnout, turnout_location

    turnout = committed["turnout"]
    assert turnout["logit_sd"] == TURNOUT_LOGIT_SD
    assert sum(turnout["model_by_votes"]) == pytest.approx(1, abs=1e-5)
    # Geneva's table is printed to one decimal and sums to 100.1
    assert sum(turnout["geneva_by_votes"]) == pytest.approx(1, abs=2e-3)
    for side in ("geneva", "model"):
        assert sum(turnout[side].values()) == pytest.approx(1, abs=2e-3)
    # The model's distribution has the stated mean
    shares = builder.participation(10, turnout["mean_rate"], TURNOUT_LOGIT_SD)
    assert sum(k * p for k, p in enumerate(shares)) / 10 == pytest.approx(turnout["mean_rate"], abs=1e-9)
    location = turnout_location(turnout["mean_rate"], TURNOUT_LOGIT_SD)
    assert mean_turnout(location, TURNOUT_LOGIT_SD) == pytest.approx(turnout["mean_rate"], abs=1e-9)


def test_belief_numbers_are_the_fits(builder: ModuleType, committed: dict[str, Any]) -> None:
    raw = json.loads(builder.BELIEFS.read_text(encoding="utf-8"))
    beliefs = committed["beliefs"]
    assert beliefs["topics"] == len(raw["topics"]) == committed["city"]["topics"]
    assert beliefs["items"] == len(raw["items"])
    # Eight topics, 36 items: pairs on different topics
    topic_sizes = [len(spec["items"]) for spec in raw["topics"].values()]
    total = sum(topic_sizes)
    assert beliefs["between_topic_item_pairs"] == (total * total - sum(n * n for n in topic_sizes)) // 2
    assert 1 / beliefs["topics"] < beliefs["topic_direction_first_axis_share"] < 1
