"""
The ladder's run: the personal proxy beside representative democracy with
direct voting (3), liquid democracy (4) and the perfect-information choice,
on the main run's cities and the belief-structure sweep points.

Model card (prompts/demo-5-model.md), Revision 11. Liquid democracy changes
two things against arrangement 3, and the personal proxy (`proxy`) separates
them, under records and under perfect information:

  dilution   3 to the proxy: your own stand-in in place of a representative
             shared with, and elected by, the district
  bundling   the proxy to 4: one stand-in per topic in place of one for every
             topic

The ladder runs apart from the model's main and sweep runs, which stay as
published (`eval/benchmarks/delegation_model_v1`); the code is deterministic,
so its 3, 4 and per-topic perfect choice are the model run's exactly, and the
benchmark checks that city by city where both runs' records are at hand
(`eval.delegation_model_proxy`).

  points  the main run (v1's 200 primary cities) and the three
          belief-structure points (positions 1 to 48), at every level of the
          dial. Belief structure is where unbundling's value should show:
          views on one axis, or in blocks that cut across topics
  storage the model runner's (`runner.run`, one file per city, a lock, a
          manifest binding the run to one commit, its diff and every declared
          setting; main-style runs refuse uncommitted changes)
  report  every measure of every arrangement, every declared difference city
          by city, and each belief-structure point against its baseline,
          city by city at the same positions: the one-factor point against
          the main run, the other two against the one-factor point, as in
          the model's sweeps
"""

from __future__ import annotations

import json
import time
from collections.abc import Callable, Mapping, Sequence
from dataclasses import asdict
from pathlib import Path
from typing import Any, Final

from ..comparison.beliefs import BELIEFS_PATH
from ..comparison.protocol import PRIMARY_SEED_BASE
from ..comparison.runner import CodeState, _dumps, _sha256, code_state
from .arrangements import (
    FULL_TURNOUT,
    LADDER,
    PERFECT_PROXY_REPRESENTATIVE_FALLBACK,
    PERFECT_REPRESENTATIVE_FALLBACK,
    PROXY_REPRESENTATIVE_FALLBACK,
    REPRESENTATIVE_FALLBACK,
    REPRESENTATIVE_WITH_DIRECT,
    run_ladder,
)
from .city import OFFICE_RATE
from .estimates import JUDGED_BY_TOPIC
from .measures import RECORD_BINS, measure_all
from .perfect import PERFECT_QUESTIONS_PER_TOPIC, _fitted_model, perfect_agreement
from .runner import (
    ANALYSIS_BOUND,
    MANIFEST,
    CityTask,
    _group,
    bind,
    gaps,
    load_records,
    report_bytes,
    summarise_point,
)
from .runner import manifest as model_manifest
from .runner import run as run_cities
from .scenarios import (
    DIAL,
    MAIN,
    MAIN_CITIES,
    MAIN_POINT,
    QUOTED_LEVEL,
    SWEEP_POSITIONS,
    SWEEPS,
    ModelPoint,
    baseline_of,
    level_label,
    point,
)

LADDER_VERSION: Final = 1
MODE: Final = "ladder"
FAMILY: Final = "belief_structure"

# The points the ladder runs on: the main run and the belief-structure sweep
POINTS: Final = (MAIN_POINT, *(p for p in SWEEPS if p.family == FAMILY))

# Every result of one level, in the order they are recorded
ORDER: Final = (FULL_TURNOUT, *LADDER)

# Differences between arrangements, city by city, as (first, second): first
# minus second. "4_minus_3" and "perfect_minus_record_4" are the model run's
# own differences, kept so the two runs can be checked against each other
CONTRASTS: Final = {
    # Dilution: your own stand-in against a shared representative
    "proxy_minus_3": (PROXY_REPRESENTATIVE_FALLBACK, REPRESENTATIVE_WITH_DIRECT),
    "perfect_proxy_minus_3": (PERFECT_PROXY_REPRESENTATIVE_FALLBACK, REPRESENTATIVE_WITH_DIRECT),
    # Bundling: one stand-in per topic against one for every topic
    "4_minus_proxy": (REPRESENTATIVE_FALLBACK, PROXY_REPRESENTATIVE_FALLBACK),
    "perfect_4_minus_perfect_proxy": (
        PERFECT_REPRESENTATIVE_FALLBACK,
        PERFECT_PROXY_REPRESENTATIVE_FALLBACK,
    ),
    # Both steps together
    "4_minus_3": (REPRESENTATIVE_FALLBACK, REPRESENTATIVE_WITH_DIRECT),
    "perfect_4_minus_3": (PERFECT_REPRESENTATIVE_FALLBACK, REPRESENTATIVE_WITH_DIRECT),
    # What finding a stand-in from records costs
    "perfect_minus_record_proxy": (
        PERFECT_PROXY_REPRESENTATIVE_FALLBACK,
        PROXY_REPRESENTATIVE_FALLBACK,
    ),
    "perfect_minus_record_4": (PERFECT_REPRESENTATIVE_FALLBACK, REPRESENTATIVE_FALLBACK),
}
# The model run's differences the ladder repeats
SHARED_CONTRASTS: Final = ("4_minus_3", "perfect_minus_record_4")
# The ladder's own arrangements, and those both runs record
PROXIES: Final = (PROXY_REPRESENTATIVE_FALLBACK, PERFECT_PROXY_REPRESENTATIVE_FALLBACK)
SHARED: Final = tuple(name for name in ORDER if name not in PROXIES)

# Every field a resumed run must match exactly
BOUND: Final = (
    "ladder_version",
    "mode",
    "commit",
    "dirty",
    "diff_sha256",
    "beliefs_sha256",
    "declared",
    "python",
    "numpy",
    "scipy",
)


def tasks() -> list[CityTask]:
    """The main run's 200 cities, then each belief-structure point's 48."""
    return [CityTask(p.name, position) for p in POINTS for position in range(1, p.positions + 1)]


def _check_point(p: ModelPoint) -> None:
    # The ladder's 4 is the model's: chosen by the topic's record alone,
    # with exact routing
    if p.judging != JUDGED_BY_TOPIC or p.router is not None:
        raise ValueError(f"{p.name} changes the choice or the routing; the ladder does not")


def run_task(task: CityTask) -> tuple[dict[str, Any], float]:
    """One city at every level: its record, and how long it took."""
    started = time.perf_counter()
    model = _fitted_model()
    p = point(task.point)
    _check_point(p)
    # The agreement on new questions depends on views only, not turnout
    population = p.population(task.position, DIAL[0], model, seed=task.seed)
    agreement = perfect_agreement(population, model=model)
    levels: dict[str, Any] = {}
    seed = None
    for level in DIAL:
        config = p.config(task.position, level, seed=task.seed)
        city = p.build(p.population(task.position, level, model, seed=task.seed), level)
        if city.population.config != config:
            raise AssertionError("a city must be built from its declared settings")
        seed = config.seed
        measured = measure_all(city, run_ladder(city, agreement))
        levels[level_label(level)] = {
            "seed": config.seed,
            "turnout_mean": config.turnout_mean,
            "measures": {name: asdict(measured[name]) for name in ORDER},
        }
    row = {"point": task.point, "position": task.position, "seed": seed, "levels": levels}
    return row, time.perf_counter() - started


def declared() -> dict[str, Any]:
    """Every setting declared before the run."""
    return {
        "dial": [level_label(level) for level in DIAL],
        "quoted_level": level_label(QUOTED_LEVEL),
        "main_cities": MAIN_CITIES,
        "sweep_positions": SWEEP_POSITIONS,
        "primary_seed_base": PRIMARY_SEED_BASE,
        "office_rate": OFFICE_RATE,
        "perfect_questions_per_topic": PERFECT_QUESTIONS_PER_TOPIC,
        "record_bins": list(RECORD_BINS),
        "order": list(ORDER),
        "contrasts": {name: list(pair) for name, pair in CONTRASTS.items()},
        "points": {p.name: asdict(p) for p in POINTS},
    }


def manifest(state: CodeState) -> dict[str, Any]:
    """What binds the run to its code, data, declared settings and environment."""
    environment = model_manifest("main", state)
    current = {
        "ladder_version": LADDER_VERSION,
        "mode": MODE,
        **{k: environment[k] for k in ("commit", "dirty", "diff_sha256")},
        "beliefs_sha256": _sha256(BELIEFS_PATH),
        "declared": declared(),
        **{k: environment[k] for k in ("python", "numpy", "scipy")},
    }
    loaded: dict[str, Any] = json.loads(_dumps(current))
    return loaded


def _prepare(out: Path, mode: str, allow_dirty: bool, state: CodeState) -> None:
    if mode != MODE:
        raise ValueError(f"the ladder's mode is {MODE!r}")
    bind(out, manifest(state), BOUND, committed=True, allow_dirty=allow_dirty)


def run(
    out: Path,
    *,
    workers: int = 1,
    allow_dirty: bool = False,
    state: CodeState | None = None,
    progress: Callable[[int, int], None] | None = None,
    only: Sequence[CityTask] | None = None,
) -> int:
    """
    Run every ladder city not yet recorded in `out` (`only`: a subset, for
    tests). Returns how many cities were written.
    """
    return run_cities(
        tasks() if only is None else list(only),
        out,
        MODE,
        workers=workers,
        allow_dirty=allow_dirty,
        state=state,
        progress=progress,
        work=run_task,
        prepare=_prepare,
    )


def validate(rows: Sequence[dict[str, Any]]) -> dict[tuple[str, int], CityTask]:
    """
    Every row must be a declared ladder city, recorded once, with every level
    of the dial and, at each, its declared seed and turnout setting and every
    result. Returns the declared tasks keyed by (point, position).
    """
    declared_tasks = {(t.point, t.position): t for t in tasks()}
    seen: set[tuple[str, int]] = set()
    labels = [level_label(level) for level in DIAL]
    for row in rows:
        key = (row["point"], int(row["position"]))
        if key not in declared_tasks:
            raise ValueError(f"{key} is not a declared city of the ladder")
        if key in seen:
            raise ValueError(f"{key} is recorded more than once")
        seen.add(key)
        if list(row["levels"]) != labels:
            raise ValueError(f"{key} has levels {list(row['levels'])}, not {labels}")
        p = point(key[0])
        for level in DIAL:
            config = p.config(key[1], level)
            rec = row["levels"][level_label(level)]
            if rec["seed"] != config.seed or rec["turnout_mean"] != config.turnout_mean:
                raise ValueError(
                    f"{key} at {level_label(level)} does not match its declared settings"
                )
            if list(rec["measures"]) != list(ORDER):
                raise ValueError(f"{key} at {level_label(level)} does not hold every result")
    return declared_tasks


def analyse(
    out: Path, *, allow_reanalysis: bool = False, state: CodeState | None = None
) -> dict[str, Any]:
    """
    The summaries of the ladder run in `out`, from its own code unless
    `allow_reanalysis`, in which case both revisions are recorded: every
    point's summaries, and each belief-structure point against its baseline.
    """
    recorded = json.loads((out / MANIFEST).read_text(encoding="utf-8"))
    if recorded.get("mode") != MODE:
        raise ValueError(f"{out} does not hold a ladder run")
    environment = manifest(state or code_state())
    revision = {k: environment[k] for k in ANALYSIS_BOUND}
    differs = [k for k in ANALYSIS_BOUND if recorded.get(k) != revision[k]]
    if differs and not allow_reanalysis:
        raise RuntimeError(
            f"the analysis differs from the simulation in {', '.join(differs)}; use the run's "
            "commit and environment, or pass allow_reanalysis to record both"
        )
    rows = load_records(out)
    declared_tasks = validate(rows)
    expected: dict[str, set[int]] = {}
    for name, position in declared_tasks:
        expected.setdefault(name, set()).add(position)
    grouped = _group(rows)
    points: dict[str, Any] = {}
    for p in POINTS:
        cities = grouped.get(p.name, {})
        entry: dict[str, Any] = {
            "cities": len(cities),
            "expected_cities": len(expected[p.name]),
            "complete": set(cities) == expected[p.name],
        }
        if cities:
            entry["levels"] = summarise_point(
                [cities[k] for k in sorted(cities)], order=ORDER, contrasts=CONTRASTS
            )
        points[p.name] = entry
    report_gaps: dict[str, Any] = {}
    for p in POINTS[1:]:
        baseline = baseline_of(p)
        if p.name not in grouped or baseline.name not in grouped:
            report_gaps[p.name] = {"baseline": baseline.name, "status": "baseline not available"}
            continue
        report_gaps[p.name] = {
            "baseline": baseline.name,
            "status": "ok",
            **gaps(grouped[p.name], grouped[baseline.name], order=ORDER, contrasts=CONTRASTS),
        }
    return {
        "mode": MODE,
        "manifest": recorded,
        "analysis_revision": revision,
        "reanalysis": bool(differs),
        "points": points,
        "missing_points": [p.name for p in POINTS if p.name not in grouped],
        "gaps": {"points": report_gaps},
    }


# The report's ladder, in order, with short labels
STEPS: Final = (
    (REPRESENTATIVE_WITH_DIRECT, "3"),
    (PROXY_REPRESENTATIVE_FALLBACK, "proxy"),
    (REPRESENTATIVE_FALLBACK, "4"),
    (PERFECT_PROXY_REPRESENTATIVE_FALLBACK, "P proxy"),
    (PERFECT_REPRESENTATIVE_FALLBACK, "P4"),
)
# The two steps under records and under perfect information
SPLITS: Final = (
    ("proxy_minus_3", "dilution, record"),
    ("4_minus_proxy", "bundling, record"),
    ("perfect_proxy_minus_3", "dilution, perfect"),
    ("perfect_4_minus_perfect_proxy", "bundling, perfect"),
)


def _points(value: float | None) -> str:
    return "n/a" if value is None or value != value else f"{100 * value:+.1f}"


def _percent(value: float | None) -> str:
    return "n/a" if value is None or value != value else f"{100 * value:.1f}%"


def write_report(out: Path, report: Mapping[str, Any]) -> Path:
    """report.json (every summary) and report.md (the ladder at every level)."""
    path = out / "report.json"
    path.write_bytes(report_bytes(report))
    run_manifest = report["manifest"]
    dirty = " (dirty)" if run_manifest["dirty"] else ""
    lines = [
        "# Demo 5 model: the ladder (personal proxy)",
        "",
        f"Simulation commit `{run_manifest['commit']}`{dirty}.",
        "",
        "Stand-in fidelity, mean over cities, and the two steps city by city "
        "(points, with the 95% interval of the mean).",
    ]
    for name, entry in report["points"].items():
        if "levels" not in entry:
            lines += ["", f"## {name}: not run"]
            continue
        lines += [
            "",
            f"## {name} ({entry['cities']} of {entry['expected_cities']} cities)",
            "",
            "| Level | " + " | ".join(label for _, label in STEPS) + " | "
            + " | ".join(label for _, label in SPLITS) + " |",
            "|---" * (1 + len(STEPS) + len(SPLITS)) + "|",
        ]
        for label, level in entry["levels"].items():
            arrangements = level["arrangements"]
            contrasts = level["contrasts"]
            cells = [_percent(arrangements[a]["stand_in_fidelity"]["mean"]) for a, _ in STEPS]
            for contrast, _ in SPLITS:
                s = contrasts[contrast]["stand_in_fidelity"]
                cells.append(
                    f"{_points(s['mean'])} [{_points(s['mean_low'])}, {_points(s['mean_high'])}]"
                )
            lines.append(f"| {label} | " + " | ".join(cells) + " |")
    (out / "report.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return path
