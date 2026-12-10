"""
The runner for the model: it runs the declared cities, records every
measure from each, and summarises them across cities.

Model card (prompts/demo-5-model.md), "Scenarios" and "Sweeps"; build plan
(prompts/demo-5-model-build.md), slice 4.

  main    v1's 200 primary cities under the main settings, at every level of
          the dial
  sweeps  every declared sweep point on its 48 cities (primary positions 1
          to 48), at every level
  smoke   every point on a few development cities (seeds from 3,000,001),
          to check the pipeline and time it; never a primary city

A city's levels run in one task, so the agreement on new questions (the
perfect-information choice's evidence, the same at every level) is computed
once per city. Storage follows v1's runner (`delegation.comparison.runner`,
whose lock and code-state helpers are imported unchanged): each finished
city is written atomically to its own file, so an interrupted run loses at
most the cities in flight and resumes where it stopped; a lock stops two
launches sharing a directory; the manifest binds a run to one commit, its
uncommitted diff (if any), the beliefs file, every declared setting and the
numerical environment, and a resumed run must match it exactly. Main and
sweep runs refuse a checkout with uncommitted changes.

A city's record holds every measure as whole-number counts (and the
calibration's sums), so it is exact, and the summaries are rebuilt from the
records byte for byte. How long each city took goes to a separate log, not
the record.

The summaries (card, "Scenarios"): for every point, level, arrangement and
measure, the mean over cities with the uncertainty of that mean and the
middle 95% of city values; the declared differences between arrangements,
city by city; and each sweep point against its baseline, city by city at
the same positions.
"""

from __future__ import annotations

import json
import os
import platform
import time
from collections.abc import Callable, Iterable, Mapping, Sequence
from concurrent.futures import Future, ProcessPoolExecutor, as_completed
from dataclasses import asdict, dataclass, fields
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Final

import numpy as np
import scipy

from ..comparison.beliefs import BELIEFS_PATH, BeliefModel
from ..comparison.protocol import PRIMARY_SEED_BASE

# v1's storage helpers, imported unchanged: the directory lock, the git
# state, the file hash and plain-JSON writing (NaN as null)
from ..comparison.runner import CodeState, _dumps, _Lock, _sha256, code_state
from .arrangements import (
    ABSTENTION_FALLBACK,
    DIRECT,
    FULL_TURNOUT,
    PERFECT_ABSTENTION_FALLBACK,
    PERFECT_REPRESENTATIVE_FALLBACK,
    REPRESENTATIVE,
    REPRESENTATIVE_FALLBACK,
    REPRESENTATIVE_WITH_DIRECT,
    SWAPPED_FALLBACK,
)
from .city import OFFICE_RATE
from .measures import (
    RECORD_BINS,
    ArrangementMeasures,
    Bundling,
    Calibration,
    Tally,
    Versus,
    measure_all,
    spreads,
    values,
)
from .perfect import PERFECT_QUESTIONS_PER_TOPIC, _fitted_model, perfect_agreement
from .routing import CONFUSING, FALSE_DELEGATIONS, FALSE_KEEPS
from .scenarios import (
    DIAL,
    MAIN,
    MAIN_CITIES,
    MAIN_POINT,
    POINTS,
    QUOTED_LEVEL,
    SWEEP_POSITIONS,
    SWEEPS,
    ModelPoint,
    baseline_of,
    level_label,
    point,
)

RUNNER_VERSION: Final = 1

MODES: Final = ("smoke", "main", "sweeps")
# Development cities for the smoke run: every point on each, full size.
# Seeds from 3,000,001, disjoint from the primary sequence
SMOKE_SEED_BASE: Final = 3_000_000
SMOKE_CITIES: Final = 2

# Every result of one level, in the order they are reported
ORDER: Final = (
    FULL_TURNOUT,
    DIRECT,
    REPRESENTATIVE,
    REPRESENTATIVE_WITH_DIRECT,
    REPRESENTATIVE_FALLBACK,
    ABSTENTION_FALLBACK,
    SWAPPED_FALLBACK,
    PERFECT_REPRESENTATIVE_FALLBACK,
    PERFECT_ABSTENTION_FALLBACK,
)

# Differences between arrangements, city by city, as (first, second): first
# minus second (card, "Measures" and "Scenarios")
CONTRASTS: Final = {
    # Liquid against representative democracy with direct voting (3)
    "4_minus_3": (REPRESENTATIVE_FALLBACK, REPRESENTATIVE_WITH_DIRECT),
    "5_minus_3": (ABSTENTION_FALLBACK, REPRESENTATIVE_WITH_DIRECT),
    # The two fallbacks
    "4_minus_5": (REPRESENTATIVE_FALLBACK, ABSTENTION_FALLBACK),
    # What the fallback contributes, and how skipped votes count when choosing
    "fallback_contribution": (REPRESENTATIVE_FALLBACK, SWAPPED_FALLBACK),
    "choosing_with_skips": (SWAPPED_FALLBACK, ABSTENTION_FALLBACK),
    # What finding delegates from records costs
    "perfect_minus_record_4": (PERFECT_REPRESENTATIVE_FALLBACK, REPRESENTATIVE_FALLBACK),
    "perfect_minus_record_5": (PERFECT_ABSTENTION_FALLBACK, ABSTENTION_FALLBACK),
    # Direct voting added to representation, and representation added to it
    "3_minus_2": (REPRESENTATIVE_WITH_DIRECT, REPRESENTATIVE),
    "3_minus_1": (REPRESENTATIVE_WITH_DIRECT, DIRECT),
    "4_minus_1": (REPRESENTATIVE_FALLBACK, DIRECT),
}
# The measures every difference is reported for
CONTRAST_MEASURES: Final = (
    "stand_in_fidelity",
    "fidelity",
    "against",
    "none",
    "outcome_agreement",
    "overhead",
    "largest_share_mean",
    "largest_share_worst",
)
# The measures a sweep point is compared with its baseline on, where the
# arrangement has them
GAP_MEASURES: Final = (
    *CONTRAST_MEASURES,
    "reach",
    "delegators_share",
    "bundling_distinct",
    "bundling_top_share",
    "lost_share",
    "loop_share",
    "light_record_stand_in_fidelity",
    "empty_record_stand_in_fidelity",
    "chosen_estimate",
    "chosen_delivered",
)


# ---------------------------------------------------------------------------
# Tasks
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class CityTask:
    """One city of one point, at every level of the dial."""

    point: str
    position: int
    # A development seed in place of the position's primary seed (smoke only)
    seed: int | None = None


def main_tasks() -> list[CityTask]:
    """The 200 main cities."""
    return [CityTask(MAIN, position) for position in range(1, MAIN_CITIES + 1)]


def sweep_tasks(only: str | None = None) -> list[CityTask]:
    """Every declared sweep point on its 48 cities (or one point, by name)."""
    tasks = [
        CityTask(sweep.name, position)
        for sweep in SWEEPS
        if only is None or sweep.name == only
        for position in range(1, SWEEP_POSITIONS + 1)
    ]
    if only is not None and not tasks:
        raise ValueError(f"no sweep point named {only!r}")
    return tasks


def smoke_tasks(cities: int = SMOKE_CITIES) -> list[CityTask]:
    """Every point on a few development cities."""
    return [
        CityTask(p.name, position, SMOKE_SEED_BASE + position)
        for p in POINTS
        for position in range(1, cities + 1)
    ]


TASKS: Final[dict[str, Callable[[], list[CityTask]]]] = {
    "smoke": smoke_tasks,
    "main": main_tasks,
    "sweeps": sweep_tasks,
}


def _cost(task: CityTask) -> float:
    """A rough relative cost, so the slowest cities start first."""
    p = point(task.point)
    cost = 20.0 if p.judging != MAIN_POINT.judging else 1.0
    if p.city.districts:
        cost *= p.city.districts / 5
    return cost


# ---------------------------------------------------------------------------
# One city
# ---------------------------------------------------------------------------


def _model() -> BeliefModel:
    return _fitted_model()


def run_task(task: CityTask) -> tuple[dict[str, Any], float]:
    """One city at every level: its record, and how long it took."""
    started = time.perf_counter()
    model = _model()
    p = point(task.point)
    # The agreement on new questions depends on views only, not turnout
    population = p.population(task.position, DIAL[0], model, seed=task.seed)
    agreement = perfect_agreement(population, model=model)
    levels: dict[str, Any] = {}
    seed = None
    for level in DIAL:
        city, results = p.run(
            task.position, level, model=model, agreement=agreement, seed=task.seed
        )
        config = p.config(task.position, level, seed=task.seed)
        if city.population.config != config:
            raise AssertionError("a city must be built from its declared settings")
        seed = config.seed
        measured = measure_all(city, results)
        levels[level_label(level)] = {
            "seed": config.seed,
            "turnout_mean": config.turnout_mean,
            "measures": {name: asdict(measured[name]) for name in ORDER},
        }
    row = {"point": task.point, "position": task.position, "seed": seed, "levels": levels}
    return row, time.perf_counter() - started


def _tuples(value: Any) -> Any:
    """Lists read from JSON back to the tuples the dataclasses hold."""
    if isinstance(value, list):
        return tuple(_tuples(v) for v in value)
    return value


def measures_from_record(record: Mapping[str, Any]) -> ArrangementMeasures:
    """An arrangement's measures, as written to a city record."""
    nested: dict[str, type[Any]] = {
        "all": Tally,
        "stand_in": Tally,
        "light_stand_in": Tally,
        "empty_stand_in": Tally,
        "bundling": Bundling,
        "versus": Versus,
        "calibration": Calibration,
    }
    kwargs: dict[str, Any] = {}
    for f in fields(ArrangementMeasures):
        value = record[f.name]
        if f.name in nested and value is not None:
            value = nested[f.name](**{k: _tuples(v) for k, v in value.items()})
        kwargs[f.name] = value
    return ArrangementMeasures(**kwargs)


# ---------------------------------------------------------------------------
# Storage: one file per city, written atomically
# ---------------------------------------------------------------------------

CITIES: Final = "cities"
MANIFEST: Final = "manifest.json"
TIMINGS: Final = "timings.jsonl"


def _strict(value: Any) -> str:
    """A city record as strict JSON: a NaN or infinity is an error, not a null."""
    return json.dumps(value, allow_nan=False, separators=(",", ":"))


def city_path(out: Path, point_name: str, position: int) -> Path:
    return out / CITIES / point_name / f"{position:04d}.json"


def _write_city(out: Path, row: dict[str, Any]) -> None:
    """One city's record, atomically; an existing record is never replaced."""
    path = city_path(out, row["point"], int(row["position"]))
    if path.exists():
        raise RuntimeError(f"{row['point']} position {row['position']} is already recorded")
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    with temporary.open("w", encoding="utf-8") as handle:
        handle.write(_strict(row))
        handle.flush()
        os.fsync(handle.fileno())
    os.replace(temporary, path)


def _log_time(out: Path, task: CityTask, seconds: float) -> None:
    with (out / TIMINGS).open("a", encoding="utf-8") as handle:
        entry = {"point": task.point, "position": task.position, "seconds": round(seconds, 2)}
        handle.write(json.dumps(entry) + "\n")


def load_records(out: Path) -> list[dict[str, Any]]:
    """Every recorded city, in point then position order."""
    rows = []
    for path in sorted((out / CITIES).glob("*/*.json")):
        row = json.loads(path.read_text(encoding="utf-8"))
        if path != city_path(out, row["point"], int(row["position"])):
            raise ValueError(f"{path} does not hold the city its name says")
        rows.append(row)
    return rows


def done(out: Path) -> set[tuple[str, int]]:
    """The (point, position) pairs already recorded."""
    if not (out / CITIES).exists():
        return set()
    return {(row["point"], int(row["position"])) for row in load_records(out)}


# ---------------------------------------------------------------------------
# The manifest
# ---------------------------------------------------------------------------

# The code and environment an analysis must share with its simulation
ANALYSIS_BOUND: Final = ("commit", "dirty", "diff_sha256", "python", "numpy", "scipy")
# Every field a resumed run must match exactly
BOUND: Final = (
    "runner_version",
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


def declared() -> dict[str, Any]:
    """Every setting declared before the runs."""
    return {
        "dial": [level_label(level) for level in DIAL],
        "quoted_level": level_label(QUOTED_LEVEL),
        "main_cities": MAIN_CITIES,
        "sweep_positions": SWEEP_POSITIONS,
        "primary_seed_base": PRIMARY_SEED_BASE,
        "smoke_seed_base": SMOKE_SEED_BASE,
        "smoke_cities": SMOKE_CITIES,
        "office_rate": OFFICE_RATE,
        "perfect_questions_per_topic": PERFECT_QUESTIONS_PER_TOPIC,
        "router": {
            "confusing": str(CONFUSING),
            "false_keeps": str(FALSE_KEEPS),
            "false_delegations": str(FALSE_DELEGATIONS),
        },
        "record_bins": list(RECORD_BINS),
        "contrasts": {name: list(pair) for name, pair in CONTRASTS.items()},
        "points": {p.name: asdict(p) for p in POINTS},
    }


def manifest(mode: str, state: CodeState) -> dict[str, Any]:
    """What binds a run to its code, data, declared settings and environment."""
    current = {
        "runner_version": RUNNER_VERSION,
        "mode": mode,
        "commit": state.commit,
        "dirty": state.dirty,
        "diff_sha256": state.diff_sha256,
        "beliefs_sha256": _sha256(BELIEFS_PATH),
        "declared": declared(),
        "python": platform.python_version(),
        "numpy": np.__version__,
        "scipy": scipy.__version__,
    }
    # As it reads back from the file (tuples as lists), so it compares equal
    loaded: dict[str, Any] = json.loads(_dumps(current))
    return loaded


def _prepare(out: Path, mode: str, allow_dirty: bool, state: CodeState) -> None:
    """
    Validate the run's manifest, or create it, with the directory's lock
    held. A manifest is never created beside existing city records, whose
    provenance would then be unknown.
    """
    if mode not in MODES:
        raise ValueError(f"mode must be one of {MODES}")
    bind(out, manifest(mode, state), BOUND, committed=mode != "smoke", allow_dirty=allow_dirty)


def bind(
    out: Path,
    current: Mapping[str, Any],
    bound: Sequence[str],
    *,
    committed: bool,
    allow_dirty: bool,
) -> None:
    """
    Bind a run directory to `current`, a manifest: a resumed run must match
    it on every `bound` field, and a new manifest is never created beside
    city records of unknown provenance. A run that must come from a
    committed checkout (`committed`) refuses uncommitted changes unless
    `allow_dirty` (development only).
    """
    if current["dirty"] and committed and not allow_dirty:
        raise RuntimeError(
            "the checkout has uncommitted changes; main, sweep and ladder runs must come "
            "from a committed state (pass allow_dirty only for development)"
        )
    path = out / MANIFEST
    current = dict(current)
    if path.exists():
        recorded = json.loads(path.read_text(encoding="utf-8"))
        for key in bound:
            if recorded.get(key) != current[key]:
                raise RuntimeError(
                    f"{out} holds a run with a different {key}; use another directory"
                )
        return
    if (out / CITIES).exists() and any((out / CITIES).glob("*/*.json")):
        raise RuntimeError(f"{out} holds city records but no manifest; their provenance is unknown")
    current["started"] = datetime.now(timezone.utc).isoformat()
    temporary = path.with_suffix(".tmp")
    temporary.write_text(_dumps(current, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, path)


def _init_worker() -> None:
    # One BLAS thread per process
    os.environ.setdefault("OMP_NUM_THREADS", "1")
    os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")


def run(
    tasks: Sequence[CityTask],
    out: Path,
    mode: str,
    workers: int = 1,
    allow_dirty: bool = False,
    state: CodeState | None = None,
    progress: Callable[[int, int], None] | None = None,
    *,
    work: Callable[[CityTask], tuple[dict[str, Any], float]] | None = None,
    prepare: Callable[[Path, str, bool, CodeState], None] | None = None,
) -> int:
    """
    Run every task not yet recorded in `out`, writing each city as it
    finishes. A failed city does not stop the others: every success is
    written and the failures are raised together at the end, so a retry
    repeats only unfinished cities. Returns how many cities were written.
    `state` overrides the git check (tests). `work` runs one city and
    `prepare` binds the directory to its manifest: this module's
    `run_task` and `_prepare` by default, another run's (`ladder`) when
    given; `work` must be a module-level function, for the worker processes.
    """
    state = state or code_state()
    work = work or run_task
    prepare = prepare or _prepare
    out.mkdir(parents=True, exist_ok=True)
    with _Lock(out):
        prepare(out, mode, allow_dirty, state)
        if (out / CITIES).exists():
            for stray in (out / CITIES).glob("*/*.tmp"):
                stray.unlink()
        finished = done(out)
        todo = sorted(
            (t for t in tasks if (t.point, t.position) not in finished), key=lambda t: -_cost(t)
        )
        total = len(todo)
        written = 0
        failures: list[str] = []

        def record(task: CityTask, outcome: Callable[[], tuple[dict[str, Any], float]]) -> None:
            nonlocal written
            try:
                row, seconds = outcome()
            except Exception as error:  # noqa: BLE001 - reported together below
                failures.append(f"{task.point} position {task.position}: {error!r}")
                return
            _write_city(out, row)
            _log_time(out, task, seconds)
            written += 1
            if progress:
                progress(written + len(failures), total)

        if workers <= 1:
            for task in todo:
                record(task, lambda t=task: work(t))  # type: ignore[misc]
        else:
            os.environ.setdefault("OMP_NUM_THREADS", "1")
            os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
            pool = ProcessPoolExecutor(max_workers=workers, initializer=_init_worker)
            futures: dict[Future[tuple[dict[str, Any], float]], CityTask] = {}
            try:
                for task in todo:
                    futures[pool.submit(work, task)] = task
                for future in as_completed(futures):
                    record(futures[future], future.result)
            except BaseException:
                # Interrupted: cancel the queued cities and write every city
                # that finished, so a resumed run repeats only what never
                # ran. What is saved is decided by the file existing (v1's
                # second and third runner reviews)
                for future in futures:
                    if not future.running() and not future.done():
                        future.cancel()
                for future, task in futures.items():
                    if future.cancelled() or city_path(out, task.point, task.position).exists():
                        continue
                    try:
                        row, _ = future.result()
                    except BaseException:  # noqa: BLE001 - interrupted or failed: not written
                        continue
                    _write_city(out, row)
                pool.shutdown(wait=False, cancel_futures=True)
                raise
            pool.shutdown()
        if failures:
            raise RuntimeError(
                f"{len(failures)} cities failed; rerun to retry them:\n" + "\n".join(failures)
            )
        return written


# ---------------------------------------------------------------------------
# Validation: the exact declared cities, seeds and levels
# ---------------------------------------------------------------------------


def validate(rows: Sequence[dict[str, Any]], mode: str) -> dict[tuple[str, int], CityTask]:
    """
    Every row must be a declared city of `mode`, recorded once, with every
    level of the dial and, at each, its declared seed and turnout setting.
    Returns the declared tasks keyed by (point, position).
    """
    tasks = {(t.point, t.position): t for t in TASKS[mode]()}
    seen: set[tuple[str, int]] = set()
    labels = [level_label(level) for level in DIAL]
    for row in rows:
        key = (row["point"], int(row["position"]))
        if key not in tasks:
            raise ValueError(f"{key} is not a declared city of the {mode} run")
        if key in seen:
            raise ValueError(f"{key} is recorded more than once")
        seen.add(key)
        if list(row["levels"]) != labels:
            raise ValueError(f"{key} has levels {list(row['levels'])}, not {labels}")
        task = tasks[key]
        p = point(task.point)
        for level in DIAL:
            config = p.config(task.position, level, seed=task.seed)
            rec = row["levels"][level_label(level)]
            if rec["seed"] != config.seed or rec["turnout_mean"] != config.turnout_mean:
                raise ValueError(
                    f"{key} at {level_label(level)} does not match its declared settings"
                )
            if list(rec["measures"]) != list(ORDER):
                raise ValueError(f"{key} at {level_label(level)} does not hold every result")
    return tasks


# ---------------------------------------------------------------------------
# Summaries
# ---------------------------------------------------------------------------

# One city's values: [level label][arrangement][measure name]
CityValues = dict[str, dict[str, dict[str, float]]]
# A summary's place in the report, as (section, name, measure)
Key = tuple[str, str, str]


def city_values(row: Mapping[str, Any]) -> CityValues:
    """Every measure of one city as shares, by level and arrangement."""
    return {
        label: {
            name: values(measures_from_record(record))
            for name, record in level["measures"].items()
        }
        for label, level in row["levels"].items()
    }


def _summarise(columns: Mapping[Key, Sequence[float]]) -> dict[str, Any]:
    """
    Each column's spread over cities (`measures.spreads`, all at once),
    nested as section, name, measure, in the order the columns were given.
    """
    keys = list(columns)
    nested: dict[str, Any] = {}
    if not keys:
        return nested
    matrix = np.column_stack([np.asarray(columns[k], dtype=np.float64) for k in keys])
    for (section, name, measure), summary in zip(keys, spreads(matrix), strict=True):
        nested.setdefault(section, {}).setdefault(name, {})[measure] = asdict(summary)
    return nested


def summarise_point(
    cities: Sequence[CityValues],
    *,
    order: Sequence[str] = ORDER,
    contrasts: Mapping[str, tuple[str, str]] = CONTRASTS,
) -> dict[str, Any]:
    """
    One point's summaries, from its cities in position order: every
    measure's spread over cities, and every declared difference between
    arrangements city by city (this run's arrangements and differences by
    default).
    """
    out: dict[str, Any] = {}
    for level in DIAL:
        label = level_label(level)
        columns: dict[Key, list[float]] = {}
        for name in order:
            for measure in cities[0][label][name]:
                columns["arrangements", name, measure] = [c[label][name][measure] for c in cities]
        for contrast, (first, second) in contrasts.items():
            for measure in CONTRAST_MEASURES:
                columns["contrasts", contrast, measure] = [
                    c[label][first][measure] - c[label][second][measure] for c in cities
                ]
        out[label] = _summarise(columns)
    return out


def gaps(
    sweep: Mapping[int, CityValues],
    base: Mapping[int, CityValues],
    *,
    order: Sequence[str] = ORDER,
    contrasts: Mapping[str, tuple[str, str]] = CONTRASTS,
) -> dict[str, Any]:
    """
    A sweep point against its baseline, city by city at the same positions:
    every arrangement's gap on the gap measures it has, and the gap in every
    declared difference between arrangements (this run's arrangements and
    differences by default).
    """
    positions = sorted(set(sweep) & set(base))
    out: dict[str, Any] = {"cities": len(positions), "levels": {}}
    if not positions:
        return out
    for level in DIAL:
        label = level_label(level)
        here = [sweep[p][label] for p in positions]
        there = [base[p][label] for p in positions]
        columns: dict[Key, list[float]] = {}
        for name in order:
            for measure in GAP_MEASURES:
                if measure in here[0][name]:
                    columns["arrangements", name, measure] = [
                        a[name][measure] - b[name][measure]
                        for a, b in zip(here, there, strict=True)
                    ]
        for contrast, (first, second) in contrasts.items():
            for measure in CONTRAST_MEASURES:
                columns["contrasts", contrast, measure] = [
                    (a[first][measure] - a[second][measure])
                    - (b[first][measure] - b[second][measure])
                    for a, b in zip(here, there, strict=True)
                ]
        out["levels"][label] = _summarise(columns)
    return out


def _group(rows: Iterable[dict[str, Any]]) -> dict[str, dict[int, CityValues]]:
    grouped: dict[str, dict[int, CityValues]] = {}
    for row in rows:
        grouped.setdefault(row["point"], {})[int(row["position"])] = city_values(row)
    return grouped


def _main_reference(
    main_out: Path | None, run_manifest: Mapping[str, Any]
) -> tuple[dict[int, CityValues] | None, str]:
    """The main run's positions 1 to 48, the baseline of most sweep points."""
    if main_out is None or not (main_out / MANIFEST).exists():
        return None, "main run not available"
    recorded = json.loads((main_out / MANIFEST).read_text(encoding="utf-8"))
    for key in (*ANALYSIS_BOUND, "beliefs_sha256", "declared"):
        if recorded.get(key) != run_manifest.get(key):
            return None, f"main run has a different {key}"
    rows = [r for r in load_records(main_out) if int(r["position"]) <= SWEEP_POSITIONS]
    validate(rows, "main")
    cities = _group(rows).get(MAIN, {})
    if set(cities) != set(range(1, SWEEP_POSITIONS + 1)):
        return None, f"main run has {len(cities)} of positions 1-{SWEEP_POSITIONS}"
    return cities, "ok"


def analyse(
    out: Path,
    mode: str,
    *,
    main_out: Path | None = None,
    allow_reanalysis: bool = False,
    state: CodeState | None = None,
) -> dict[str, Any]:
    """
    The summaries of the run in `out`. The run must be of `mode`, its
    records declared cities of that mode, and the analysis must use the
    run's own code unless `allow_reanalysis`, in which case both revisions
    are recorded. A sweeps analysis reads the main run's positions 1 to 48
    from `main_out` as the baseline of the points compared with the main
    run.
    """
    recorded = json.loads((out / MANIFEST).read_text(encoding="utf-8"))
    if recorded["mode"] != mode:
        raise ValueError(f"{out} holds a {recorded['mode']} run, not {mode}")
    state = state or code_state()
    environment = manifest(mode, state)
    revision = {k: environment[k] for k in ANALYSIS_BOUND}
    differs = [k for k in ANALYSIS_BOUND if recorded.get(k) != revision[k]]
    if differs and not allow_reanalysis:
        raise RuntimeError(
            f"the analysis differs from the simulation in {', '.join(differs)}; use the run's "
            "commit and environment, or pass allow_reanalysis to record both"
        )
    rows = load_records(out)
    tasks = validate(rows, mode)
    expected: dict[str, set[int]] = {}
    for name, position in tasks:
        expected.setdefault(name, set()).add(position)
    grouped = _group(rows)
    order = [p.name for p in POINTS if p.name in expected]
    points: dict[str, Any] = {}
    for name in order:
        cities = grouped.get(name, {})
        entry: dict[str, Any] = {
            "cities": len(cities),
            "expected_cities": len(expected[name]),
            "complete": set(cities) == expected[name],
        }
        if cities:
            entry["levels"] = summarise_point([cities[p] for p in sorted(cities)])
        points[name] = entry
    report: dict[str, Any] = {
        "mode": mode,
        "manifest": recorded,
        "analysis_revision": revision,
        "reanalysis": bool(differs),
        "points": points,
        "missing_points": [name for name in order if name not in grouped],
    }
    if mode != "main":
        reference, status = None, "within this run"
        if mode == "sweeps":
            reference, status = _main_reference(main_out, recorded)
        report["gaps"] = {"main_reference": status, "points": {}}
        for name in order:
            sweep_point = point(name)
            if sweep_point.family == MAIN or name not in grouped:
                continue
            baseline = baseline_of(sweep_point)
            if baseline.name == MAIN and mode == "sweeps":
                base = reference
            else:
                base = grouped.get(baseline.name)
            if base is None:
                report["gaps"]["points"][name] = {
                    "baseline": baseline.name,
                    "status": "baseline not available",
                }
                continue
            report["gaps"]["points"][name] = {
                "baseline": baseline.name,
                "status": "ok",
                **gaps(grouped[name], base),
            }
    return report


def report_bytes(report: Mapping[str, Any]) -> bytes:
    """The report as written: compact plain JSON, NaN as null, keys in declared order."""
    return (_dumps(report, separators=(",", ":")) + "\n").encode("utf-8")


# The headline lines of report.md: stand-in fidelity at the quoted level
HEADLINE: Final = (
    REPRESENTATIVE_WITH_DIRECT,
    REPRESENTATIVE_FALLBACK,
    ABSTENTION_FALLBACK,
    PERFECT_REPRESENTATIVE_FALLBACK,
    PERFECT_ABSTENTION_FALLBACK,
)


def write_report(out: Path, report: Mapping[str, Any]) -> Path:
    """report.json (every summary) and report.md (headline lines)."""
    path = out / "report.json"
    path.write_bytes(report_bytes(report))
    label = level_label(QUOTED_LEVEL)
    manifest_ = report["manifest"]
    lines = [
        f"# Demo 5 model report ({report['mode']})",
        "",
        f"Simulation commit `{manifest_['commit']}`{' (dirty)' if manifest_['dirty'] else ''}.",
    ]
    if report["reanalysis"]:
        rev = report["analysis_revision"]
        dirty = " (dirty)" if rev["dirty"] else ""
        lines.append(f"Reanalysed with commit `{rev['commit']}`{dirty}.")
    lines += [
        "",
        f"Stand-in fidelity at turnout {label}, mean over cities "
        "(3: representative with direct voting; 4 and 5: liquid; P4 and P5: perfect information).",
        "",
        "| Point | Cities | 3 | 4 | 5 | P4 | P5 | Overhead 4 |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for name, entry in report["points"].items():
        if "levels" not in entry:
            lines.append(f"| {name} | 0 of {entry['expected_cities']} | | | | | | |")
            continue
        arrangements = entry["levels"][label]["arrangements"]
        cells = [_percent(arrangements[a]["stand_in_fidelity"]["mean"]) for a in HEADLINE]
        overhead = _percent(arrangements[REPRESENTATIVE_FALLBACK]["overhead"]["mean"])
        lines.append(
            f"| {name} | {entry['cities']} of {entry['expected_cities']} | "
            + " | ".join(cells)
            + f" | {overhead} |"
        )
    for name in report["missing_points"]:
        lines.append(f"\n{name}: not run")
    (out / "report.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return path


def _percent(value: float | None) -> str:
    return "n/a" if value is None or value != value else f"{100 * value:.1f}%"

