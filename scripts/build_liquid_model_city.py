#!/usr/bin/env python3
"""Precompute the model's example city for the liquid democracy essay.

The model card (prompts/demo-5-model.md, "Scenarios") names one example city
for the figures that follow a resident or a vote: city 1 of the main run.
This recomputes it at every level of the dial with the model's own code
(`delegation.model`), exactly as the main run ran it, and checks it against
the recorded city where the local city records are present. Nothing here is
fitted or tuned for the page.

The file holds the city as data, not as scenes: every resident, topic and
question, organised by the model's ideas, with no featured resident or
question chosen. The essay picks what it shows, by a rule it states, once
its outline exists; a pick can be added here then.

It writes public/data/liquid-story/model-city.json:

- the city: each resident's district, the election's candidates, the topic
  of every scored question, and what each resident would choose on every
  scored question (the same at every level);
- at every level of the dial, for every resident and question:
  - each resident's turnout rate, their own past votes, and the elected
    representatives (who turns out changes who wins);
  - under every arrangement, each resident's stand-in results (on the
    questions they do not vote on, how many ballots counted for them
    matched them and how many went against them; the rest had none) and
    their overhead (questions that came to them to decide);
  - under every arrangement, the winner of every question and the largest
    number of votes one person decided on it;
- at the quoted level (50%), vote by vote:
  - who casts their own ballot on every question;
  - each resident's past votes per topic, and their delegate per topic
    under both fallbacks and the perfect-information choice;
  - the evidence behind the choice by record: the best candidate's and the
    representative's corrected estimates per resident and topic;
  - each resident's personal proxy (card, Revision 11: one delegate for
    every topic, chosen city-wide on the whole pooled record), by record
    and with perfect information, and by record the pooled corrected
    estimates it was chosen on;
  - how often each resident's representative, personal proxy (by record)
    and delegate per topic (arrangement 4, by record) would vote as they
    would on a new question of each topic: the agreement the
    perfect-information choice uses, measured on the model's 1,000 new
    questions per topic rather than the 20 scored ones, so it carries
    almost none of their sampling noise;
  - under arrangement 4, the design the essay argues for, whose ballot
    counted for each resident on each question and how it got there:
    their own, through a delegate (a chain that found someone who voted,
    which can end at another district's representative, or at the
    resident's own if their delegate chose them), the representative's on
    a topic the resident kept with them, the representative's after a
    delegated vote found nobody who voted (the fallback), or none. Under
    arrangements 1 to 3 whose ballot counted follows from who casts and
    the representatives; under 4's delegations with the abstention
    fallback, exactly the fallback's votes are lost.

The personal proxy's two arrangements (`ladder.PROXIES`) are computed as the
ladder computes them (`run_ladder`) and held beside the main run's at every
level; where the ladder's local city records are present, they are checked
against them too.

Usage:
    python scripts/build_liquid_model_city.py          # write model-city.json
    python scripts/build_liquid_model_city.py --check  # recompute; compare with the committed file
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from collections.abc import Mapping
from functools import lru_cache
from pathlib import Path
from typing import Any, Final

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from delegation.comparison.beliefs import BeliefCityConfig  # noqa: E402
from delegation.comparison.choice import KEEP  # noqa: E402
from delegation.comparison.population import NOT_CAST, YES  # noqa: E402
from delegation.model import (  # noqa: E402
    ABSTENTION_FALLBACK,
    PROXY_REPRESENTATIVE_FALLBACK,
    DIAL,
    Agreement,
    Choice,
    MAIN_POINT,
    NOBODY,
    PERFECT_ABSTENTION_FALLBACK,
    PERFECT_REPRESENTATIVE_FALLBACK,
    REPRESENTATIVE_FALLBACK,
    City,
    Result,
    level_label,
    measure_all,
    perfect_agreement,
    record_lengths,
    run_ladder,
)
from delegation.model.ladder import PROXIES  # noqa: E402
from delegation.model.measures import voted  # noqa: E402
from delegation.model.perfect import _fitted_model  # noqa: E402
from delegation.model.runner import ORDER, measures_from_record  # noqa: E402
from delegation.model.scenarios import EXAMPLE_POSITION, QUOTED_LEVEL  # noqa: E402
from eval import delegation_model_proxy as proxy_benchmark  # noqa: E402
from eval.delegation_model import BENCHMARK_ID, has_cities, load_cities  # noqa: E402

# 2: the personal proxy's arrangements, choices and estimates, and agreement
# on new questions, added
CITY_VERSION: Final = 2
OUT: Final = ROOT / "public" / "data" / "liquid-story" / "model-city.json"
BENCHMARK: Final = ROOT / "eval" / "benchmarks" / BENCHMARK_ID
PROXY_BENCHMARK: Final = ROOT / "eval" / "benchmarks" / proxy_benchmark.BENCHMARK_ID
# Every arrangement the file holds: the main run's, then the personal proxy's
ARRANGEMENTS: Final = (*ORDER, *PROXIES)
# Levels held vote by vote; every other level holds per-resident and
# per-question results only
FULL_LEVELS: Final = (QUOTED_LEVEL,)
# Arrangements whose delegations are held, and those whose evidence and
# deciders are held, at a full level
DELEGATING: Final = (
    REPRESENTATIVE_FALLBACK,
    ABSTENTION_FALLBACK,
    PERFECT_REPRESENTATIVE_FALLBACK,
    PERFECT_ABSTENTION_FALLBACK,
)
BY_RECORD: Final = (REPRESENTATIVE_FALLBACK, ABSTENTION_FALLBACK)
DECIDING: Final = (REPRESENTATIVE_FALLBACK,)
# How a ballot reached a resident under a liquid arrangement
HOW: Final = {
    "own": "o",
    "delegate": "d",
    "kept": "r",
    "fallback": "f",
    "none": "n",
}
# Shares are written in thousandths, as whole numbers
SCALE: Final = 1000


def _thousandths(values: np.ndarray) -> list[Any]:
    """Shares as whole thousandths; a NaN (nobody could be ranked) as null."""
    rounded = np.round(np.asarray(values, dtype=np.float64) * SCALE)
    missing = np.isnan(rounded)
    whole = np.where(missing, 0, rounded).astype(np.int64).astype(object)
    whole[missing] = None
    out: list[Any] = whole.tolist()
    return out


def _choice(result: Result) -> Choice:
    if result.choice is None:
        raise ValueError(f"{result.arrangement} has no delegations")
    return result.choice


def _choices(row: np.ndarray, yes: str, no: str) -> str:
    """One resident's choices or casts over the questions, one letter each."""
    return "".join(yes if v else no for v in row)


def _winners(result: Result) -> str:
    """The winner of every question: y for yes, n for no."""
    letters = {"yes": "y", "no": "n"}
    return "".join(letters[str(w)] for w in result.winners)


def _largest(result: Result) -> list[int]:
    """The largest number of votes one person decided, per question."""
    decider = result.resolution.decider
    out = []
    for q in range(decider.shape[1]):
        deciders = decider[:, q]
        deciders = deciders[deciders >= 0]
        out.append(int(np.bincount(deciders).max()) if deciders.size else 0)
    return out


def _how(result: Result) -> list[str]:
    """How each resident's ballot arrived, one letter per question (`HOW`)."""
    r = result.resolution
    counted = r.decider != NOBODY
    code = np.full(r.decider.shape, HOW["none"])
    code[r.with_representative & counted] = HOW["kept"]
    code[r.failed & counted] = HOW["fallback"]
    code[r.found] = HOW["delegate"]
    code[r.own] = HOW["own"]
    return ["".join(row) for row in code]


def _level(city: City, results: Mapping[str, Result]) -> dict[str, Any]:
    """Per-resident and per-question results at one level, for every arrangement."""
    sincere = city.sincere
    arrangements: dict[str, Any] = {}
    for name in ARRANGEMENTS:
        result = results[name]
        resolution = result.resolution
        stand_in = ~voted(city, name)
        counted = resolution.counted
        match = (counted == sincere) & stand_in
        against = (counted != NOT_CAST) & (counted != sincere) & stand_in
        arrangements[name] = {
            "match": match.sum(axis=1).tolist(),
            "against": against.sum(axis=1).tolist(),
            "overhead": (resolution.looped | resolution.reached).sum(axis=1).tolist(),
            "winners": _winners(result),
            "largest": _largest(result),
        }
    config = city.population.config
    if not isinstance(config, BeliefCityConfig):
        raise TypeError("the main run's cities are drawn from the fitted population")
    return {
        "turnout_mean": config.turnout_mean,
        # Each resident's rate; in the main run the same on every topic
        "rate": _thousandths(city.rates[:, 0]),
        "representatives": city.election.elected.tolist(),
        "past_votes": (city.record != NOT_CAST).sum(axis=1).tolist(),
        # Questions each resident does not vote on: under arrangements 2 to 5,
        # where representatives vote at the office-holder rate, and under 1
        "stand_in": (~city.casts).sum(axis=1).tolist(),
        "direct_stand_in": (~city.direct_casts).sum(axis=1).tolist(),
        "arrangements": arrangements,
    }


def _agreement_with(city: City, results: Mapping[str, Result]) -> dict[str, Any]:
    """
    Per resident and topic, the share of the model's new questions on which
    the resident and their representative, personal proxy (by record) or
    delegate (arrangement 4, by record) would vote alike; null where they
    have no proxy or keep the topic with their representative.
    """
    shares = _agreement().shares
    me = np.arange(city.size)
    representative = city.election.elected[city.population.district]

    def rows(other: np.ndarray) -> list[list[Any]]:
        out = np.full(other.shape, np.nan, dtype=np.float64)
        for k in range(city.topics):
            has = other[:, k] >= 0
            out[has, k] = shares[k][me[has], other[has, k]]
        return [_thousandths(row) for row in out]

    return {
        "representative": rows(np.repeat(representative[:, None], city.topics, axis=1)),
        "proxy": rows(_choice(results[PROXY_REPRESENTATIVE_FALLBACK]).delegate),
        "delegate": rows(_choice(results[REPRESENTATIVE_FALLBACK]).delegate),
    }


def _votes(city: City, results: Mapping[str, Result]) -> dict[str, Any]:
    """One level vote by vote."""
    serves = np.flatnonzero(city.serves)
    proxy = _choice(results[PROXY_REPRESENTATIVE_FALLBACK])
    return {
        # Whether each resident casts their own ballot on each question
        # (arrangements 2 to 5); under direct democracy only the
        # representatives differ, so theirs are given apart
        "casts": [_choices(row, "1", "0") for row in city.casts],
        "direct_casts": {str(int(v)): _choices(city.direct_casts[v], "1", "0") for v in serves},
        "record": record_lengths(city).tolist(),
        # Each resident's delegate per topic, or -1 where the topic stays
        # with their representative
        "delegate": {name: _choice(results[name]).delegate.tolist() for name in DELEGATING},
        # The best candidate's corrected estimate (null where nobody could be
        # ranked) and the representative's, per resident and topic
        "estimate": {
            name: {
                "candidate": _thousandths(_choice(results[name]).candidate_estimate),
                "representative": _thousandths(_choice(results[name]).representative_estimate),
            }
            for name in BY_RECORD
        },
        # Whose ballot counted for each resident on each question, or -1
        "decider": {name: results[name].resolution.decider.tolist() for name in DECIDING},
        "how": {name: _how(results[name]) for name in DECIDING},
        # Each resident's personal proxy, one person for every topic, or -1
        # where they keep everything with their representative
        "proxy": {name: _proxy(results[name]) for name in PROXIES},
        # By record, the pooled corrected estimates the proxy was chosen on:
        # the best candidate's (null where nobody could be ranked) and the
        # representative's, per resident
        "proxy_estimate": {
            "candidate": _thousandths(proxy.candidate_estimate[:, 0]),
            "representative": _thousandths(proxy.representative_estimate[:, 0]),
        },
        # How often each resident's stand-ins would vote as they would on a
        # new question of each topic (`_agreement_with`)
        "agreement": _agreement_with(city, results),
    }


def _proxy(result: Result) -> list[int]:
    """Each resident's one delegate for every topic, or -1 (KEEP)."""
    delegate = _choice(result).delegate
    if not (delegate == delegate[:, :1]).all():
        raise AssertionError(f"{result.arrangement} must hand every topic to one person")
    out: list[int] = delegate[:, 0].tolist()
    return out


@lru_cache(maxsize=1)
def _agreement() -> Agreement:
    """
    The example city's agreement on new questions. As the runner does: it
    depends on views only, so it is computed once for every level.
    """
    model = _fitted_model()
    population = MAIN_POINT.population(EXAMPLE_POSITION, DIAL[0], model)
    return perfect_agreement(population, model=model)


def compute() -> dict[str, tuple[City, Mapping[str, Result]]]:
    """The example city at every level, as the main run computed it."""
    model = _fitted_model()
    agreement = _agreement()
    levels = {}
    for level in DIAL:
        city, results = MAIN_POINT.run(EXAMPLE_POSITION, level, model=model, agreement=agreement)
        # The personal proxy as the ladder runs it; its other arrangements
        # are exactly the main run's
        ladder = run_ladder(city, agreement)
        levels[level_label(level)] = (city, {**results, **{name: ladder[name] for name in PROXIES}})
    return levels


def build(levels: Mapping[str, tuple[City, Mapping[str, Result]]]) -> dict[str, Any]:
    # The file writes "keeps it" and "nobody" as -1
    if KEEP != -1 or NOBODY != -1:
        raise AssertionError("KEEP and NOBODY must both be -1")
    first, _ = next(iter(levels.values()))
    for city, _ in levels.values():
        # Views, districts, questions and the election's candidates do not
        # depend on turnout
        if not (city.sincere == first.sincere).all():
            raise AssertionError("views must be the same at every level")
        if not (city.population.district == first.population.district).all():
            raise AssertionError("districts must be the same at every level")
    population = first.population
    full = {level_label(level) for level in FULL_LEVELS}
    return {
        "city_version": CITY_VERSION,
        "label": "model",
        "generator": "scripts/build_liquid_model_city.py",
        "source": f"delegation/model, main run, city {EXAMPLE_POSITION}",
        "position": EXAMPLE_POSITION,
        "seed": population.config.seed,
        "levels": list(levels),
        "quoted_level": level_label(QUOTED_LEVEL),
        "full_levels": [label for label in levels if label in full],
        "arrangements": list(ARRANGEMENTS),
        "how": HOW,
        "topics": list(population.categories),
        "district_names": list(population.district_names),
        "district": population.district.tolist(),
        "candidates": [c.tolist() for c in first.election.candidates],
        "question_topic": first.topic_of.tolist(),
        "past_per_topic": int(np.bincount(population.history.dimension).min()),
        # New questions per topic behind the agreement at the quoted level
        "agreement_questions": _agreement().questions_per_topic,
        # What each resident would choose on every scored question: y or n
        "views": [_choices(row == YES, "y", "n") for row in first.sincere],
        "by_level": {
            label: {
                **_level(city, results),
                **({"votes": _votes(city, results)} if label in full else {}),
            }
            for label, (city, results) in levels.items()
        },
    }


def check_recorded(levels: Mapping[str, tuple[City, Mapping[str, Result]]]) -> bool:
    """
    Every measure of every arrangement at every level equals the main run's
    recorded city, where the local city records are present.
    """
    if not has_cities(BENCHMARK):
        return False
    rows = [
        r
        for r in load_cities(BENCHMARK, "main")
        if r["point"] == MAIN_POINT.name and r["position"] == EXAMPLE_POSITION
    ]
    if len(rows) != 1:
        raise AssertionError("the main run must record the example city once")
    recorded = rows[0]["levels"]
    if list(recorded) != list(levels):
        raise AssertionError("the recorded city must have the same levels")
    for label, (city, results) in levels.items():
        if recorded[label]["seed"] != city.population.config.seed:
            raise AssertionError(f"the seed differs at {label}")
        measured = measure_all(city, results)
        for name in ORDER:
            if measures_from_record(recorded[label]["measures"][name]) != measured[name]:
                raise AssertionError(f"{name} at {label} differs from the recorded city")
    return True


def check_recorded_proxy(
    levels: Mapping[str, tuple[City, Mapping[str, Result]]], directory: Path = PROXY_BENCHMARK
) -> bool:
    """
    The personal proxy's measures at every level equal the ladder's recorded
    city, where the ladder's local city records are present.
    """
    if not proxy_benchmark.has_cities(directory):
        return False
    rows = [
        r
        for r in proxy_benchmark.load_cities(directory)
        if r["point"] == MAIN_POINT.name and r["position"] == EXAMPLE_POSITION
    ]
    if len(rows) != 1:
        raise AssertionError("the ladder must record the example city once")
    recorded = rows[0]["levels"]
    if list(recorded) != list(levels):
        raise AssertionError("the ladder's recorded city must have the same levels")
    for label, (city, results) in levels.items():
        if recorded[label]["seed"] != city.population.config.seed:
            raise AssertionError(f"the ladder's seed differs at {label}")
        measured = measure_all(city, results)
        for name in PROXIES:
            if measures_from_record(recorded[label]["measures"][name]) != measured[name]:
                raise AssertionError(f"{name} at {label} differs from the ladder's recorded city")
    return True


def dumps(payload: Any) -> str:
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--check", action="store_true", help="recompute and compare with the committed file"
    )
    args = parser.parse_args(argv)
    levels = compute()
    print(
        "checked against the recorded city"
        if check_recorded(levels)
        else "the main run's city records are not present; that check was skipped"
    )
    print(
        "the personal proxy checked against the ladder's recorded city"
        if check_recorded_proxy(levels)
        else "the ladder's city records are not present; that check was skipped"
    )
    body = dumps(build(levels)).encode("utf-8")
    if args.check:
        if not OUT.exists() or OUT.read_bytes() != body:
            print(f"{OUT} differs from a fresh build")
            return 1
        print(f"{OUT.name} rebuilds byte for byte ({hashlib.sha256(body).hexdigest()[:12]})")
        return 0
    OUT.parent.mkdir(parents=True, exist_ok=True)
    # Bytes, not text mode: Windows text mode would write CRLF
    OUT.write_bytes(body)
    print(f"wrote {OUT} ({len(body) / 1024:.1f} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
