"""The model's runner: declared cities, exact records, resuming, and summaries."""

from __future__ import annotations

import copy
import json
import math
from pathlib import Path
from typing import Any

import pytest

from delegation.comparison.beliefs import BeliefModel
from delegation.comparison.protocol import PRIMARY_SEED_BASE
from delegation.comparison.runner import LOCK, CodeState
from delegation.model import runner
from delegation.model.arrangements import DIRECT, REPRESENTATIVE_FALLBACK
from delegation.model.measures import measure_all
from delegation.model.perfect import _fitted_model
from delegation.model.runner import (
    CITIES,
    MANIFEST,
    ORDER,
    SMOKE_CITIES,
    SMOKE_SEED_BASE,
    TIMINGS,
    CityTask,
    _strict,
    analyse,
    city_path,
    declared,
    done,
    load_records,
    main_tasks,
    manifest,
    measures_from_record,
    report_bytes,
    run,
    run_task,
    smoke_tasks,
    sweep_tasks,
    validate,
    write_report,
)
from delegation.model.scenarios import (
    DIAL,
    MAIN,
    MAIN_CITIES,
    POINTS,
    QUOTED_LEVEL,
    SWEEP_POSITIONS,
    SWEEPS,
    level_label,
    point,
)

CLEAN = CodeState("0" * 40, False, None)
DIRTY = CodeState("0" * 40, True, "f" * 64)
INTEREST = "interest.moderate_spread_1_0"
STRONG_FACTOR = "belief_structure.one_strong_factor_0_95"

Row = dict[str, Any]


@pytest.fixture(scope="module")
def model() -> BeliefModel:
    return _fitted_model()


@pytest.fixture(scope="module")
def row() -> Row:
    """One real development city, full size, at every level (about 15 s)."""
    record, _ = run_task(CityTask(MAIN, 1, SMOKE_SEED_BASE + 1))
    return record


def _as(row: Row, task: CityTask) -> Row:
    """The real city's measures, relabelled as another declared city."""
    p = point(task.point)
    out = copy.deepcopy(row)
    out["point"], out["position"] = task.point, task.position
    for level in DIAL:
        config = p.config(task.position, level, seed=task.seed)
        record = out["levels"][level_label(level)]
        record["seed"], record["turnout_mean"] = config.seed, config.turnout_mean
        out["seed"] = config.seed
    return out


@pytest.fixture
def fake(monkeypatch: pytest.MonkeyPatch, row: Row) -> None:
    """Fast cities for the storage tests: the real record, relabelled."""

    def fast(task: CityTask) -> tuple[Row, float]:
        return _as(row, task), 0.0

    monkeypatch.setattr(runner, "run_task", fast)


def test_the_declared_cities() -> None:
    main = main_tasks()
    assert [t.position for t in main] == list(range(1, MAIN_CITIES + 1))
    assert {t.point for t in main} == {MAIN} and all(t.seed is None for t in main)
    sweeps = sweep_tasks()
    assert len(sweeps) == len(SWEEPS) * SWEEP_POSITIONS
    assert {t.point for t in sweeps} == {p.name for p in SWEEPS}
    assert all(t.seed is None and 1 <= t.position <= SWEEP_POSITIONS for t in sweeps)
    assert {t.point for t in sweep_tasks(INTEREST)} == {INTEREST}
    with pytest.raises(ValueError):
        sweep_tasks("no such point")
    # The smoke run: every point, on development cities only
    smoke = smoke_tasks()
    assert len(smoke) == len(POINTS) * SMOKE_CITIES
    assert {t.point for t in smoke} == {p.name for p in POINTS}
    for task in smoke:
        assert task.seed is not None and SMOKE_SEED_BASE < task.seed < PRIMARY_SEED_BASE
        config = point(task.point).config(task.position, QUOTED_LEVEL, seed=task.seed)
        assert config.seed == task.seed


def test_a_city_record_is_exact(row: Row, model: BeliefModel) -> None:
    read = json.loads(_strict(row))
    assert list(read["levels"]) == [level_label(level) for level in DIAL]
    for level in read["levels"].values():
        assert list(level["measures"]) == list(ORDER)
    # The measures read back from the record are the measures, exactly
    p = point(MAIN)
    city, results = p.run(1, QUOTED_LEVEL, model=model, seed=SMOKE_SEED_BASE + 1)
    measured = measure_all(city, results)
    recorded = read["levels"][level_label(QUOTED_LEVEL)]["measures"]
    for name in ORDER:
        assert measures_from_record(recorded[name]) == measured[name]
    with pytest.raises(ValueError):
        _strict({"value": math.nan})


def test_validation_holds_records_to_the_declared_cities(row: Row) -> None:
    validate([row], "smoke")
    # A development city is never taken for the primary city at its position
    with pytest.raises(ValueError, match="declared settings"):
        validate([row], "main")
    with pytest.raises(ValueError, match="not a declared city"):
        validate([{**row, "position": MAIN_CITIES + 1}], "main")
    with pytest.raises(ValueError, match="more than once"):
        validate([row, row], "smoke")
    altered = copy.deepcopy(row)
    altered["levels"]["0.5"]["seed"] += 1
    with pytest.raises(ValueError, match="declared settings"):
        validate([altered], "smoke")
    missing = copy.deepcopy(row)
    del missing["levels"]["everyone"]
    with pytest.raises(ValueError, match="has levels"):
        validate([missing], "smoke")


def test_the_manifest_holds_every_declared_setting() -> None:
    settings = declared()
    assert list(settings["points"]) == [p.name for p in POINTS]
    assert settings["dial"][-1] == "everyone"
    current = manifest("main", CLEAN)
    assert current == json.loads(json.dumps(current))
    assert current["declared"]["points"][MAIN]["city"]["family"] == "primary"


def _write(out: Path, tasks: list[CityTask], mode: str = "smoke", **kw: Any) -> int:
    return run(tasks, out, mode, state=kw.pop("state", CLEAN), **kw)


@pytest.mark.usefixtures("fake")
def test_a_run_writes_one_file_per_city_and_resumes(tmp_path: Path) -> None:
    tasks = smoke_tasks()[:3]
    assert _write(tmp_path, tasks[:2]) == 2
    first = {t: city_path(tmp_path, t.point, t.position).read_bytes() for t in tasks[:2]}
    assert _write(tmp_path, tasks) == 1
    assert _write(tmp_path, tasks) == 0
    for task, content in first.items():
        assert city_path(tmp_path, task.point, task.position).read_bytes() == content
    assert done(tmp_path) == {(t.point, t.position) for t in tasks}
    assert len((tmp_path / TIMINGS).read_text().splitlines()) == 3
    validate(load_records(tmp_path), "smoke")


@pytest.mark.usefixtures("fake")
def test_main_and_sweep_runs_refuse_uncommitted_changes(tmp_path: Path) -> None:
    for mode, tasks in (("main", main_tasks()[:1]), ("sweeps", sweep_tasks()[:1])):
        with pytest.raises(RuntimeError, match="uncommitted"):
            _write(tmp_path / mode, tasks, mode, state=DIRTY)
        assert _write(tmp_path / f"{mode}-dev", tasks, mode, state=DIRTY, allow_dirty=True) == 1
    assert _write(tmp_path / "smoke", smoke_tasks()[:1], state=DIRTY) == 1


@pytest.mark.usefixtures("fake")
def test_a_resumed_run_must_match_its_manifest(tmp_path: Path) -> None:
    _write(tmp_path, smoke_tasks()[:1])
    with pytest.raises(RuntimeError, match="different commit"):
        _write(tmp_path, smoke_tasks()[:2], state=CodeState("1" * 40, False, None))
    with pytest.raises(RuntimeError, match="different mode"):
        _write(tmp_path, main_tasks()[:1], "main")


@pytest.mark.usefixtures("fake")
def test_a_lock_or_unknown_records_stop_a_run(tmp_path: Path) -> None:
    (tmp_path / LOCK).write_text("123")
    with pytest.raises(RuntimeError, match="another run"):
        _write(tmp_path, smoke_tasks()[:1])
    (tmp_path / LOCK).unlink()
    stray = tmp_path / "other"
    (stray / CITIES / MAIN).mkdir(parents=True)
    (stray / CITIES / MAIN / "0001.json").write_text("{}")
    with pytest.raises(RuntimeError, match="no manifest"):
        _write(stray, smoke_tasks()[:1])


def test_failed_cities_do_not_stop_the_others(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, row: Row
) -> None:
    tasks = smoke_tasks()[:3]

    def flaky(task: CityTask) -> tuple[Row, float]:
        if task == tasks[1]:
            raise ArithmeticError("planted")
        return _as(row, task), 0.0

    monkeypatch.setattr(runner, "run_task", flaky)
    with pytest.raises(RuntimeError, match="1 cities failed"):
        _write(tmp_path, tasks)
    assert done(tmp_path) == {(t.point, t.position) for t in (tasks[0], tasks[2])}
    monkeypatch.setattr(runner, "run_task", lambda task: (_as(row, task), 0.0))
    assert _write(tmp_path, tasks) == 1


@pytest.fixture
def smoke_run(tmp_path: Path, fake: None) -> Path:
    out = tmp_path / "smoke"
    _write(out, smoke_tasks())
    return out


def test_summaries_rebuild_byte_for_byte(smoke_run: Path) -> None:
    report = analyse(smoke_run, "smoke", state=CLEAN)
    assert report_bytes(report) == report_bytes(analyse(smoke_run, "smoke", state=CLEAN))
    path = write_report(smoke_run, report)
    assert path.read_bytes() == report_bytes(analyse(smoke_run, "smoke", state=CLEAN))
    assert (smoke_run / "report.md").exists()
    assert list(report["points"]) == [p.name for p in POINTS]
    assert all(entry["complete"] for entry in report["points"].values())
    # The analysis must use the run's own code, or record both revisions
    other = CodeState("1" * 40, False, None)
    with pytest.raises(RuntimeError, match="differs from the simulation"):
        analyse(smoke_run, "smoke", state=other)
    assert analyse(smoke_run, "smoke", state=other, allow_reanalysis=True)["reanalysis"]
    with pytest.raises(ValueError, match="holds a smoke run"):
        analyse(smoke_run, "main", state=CLEAN)


def test_summaries_and_gaps(smoke_run: Path, row: Row) -> None:
    report = analyse(smoke_run, "smoke", state=CLEAN)
    quoted = level_label(QUOTED_LEVEL)
    # Every city here holds the same measures, so each spread is a point
    main = report["points"][MAIN]["levels"][quoted]
    fidelity = main["arrangements"][REPRESENTATIVE_FALLBACK]["stand_in_fidelity"]
    measures = row["levels"][quoted]["measures"][REPRESENTATIVE_FALLBACK]
    expected = measures["stand_in"]["matching"] / measures["stand_in"]["pairs"]
    assert fidelity["cities"] == SMOKE_CITIES
    assert fidelity["mean"] == fidelity["low"] == fidelity["high"] == pytest.approx(expected)
    contrast = main["contrasts"]["fallback_contribution"]["stand_in_fidelity"]
    assert contrast["low"] == contrast["high"] == contrast["mean"]
    # With everyone voting, stand-in fidelity is not applicable
    everyone = report["points"][MAIN]["levels"]["everyone"]["arrangements"]
    assert everyone[DIRECT]["stand_in_fidelity"]["not_applicable"] == SMOKE_CITIES
    # Every sweep point against its baseline, which here holds the same cities
    assert set(report["gaps"]["points"]) == {p.name for p in SWEEPS}
    for name, entry in report["gaps"]["points"].items():
        assert entry["status"] == "ok" and entry["cities"] == SMOKE_CITIES, name
        assert entry["baseline"] == (
            "belief_structure.one_factor_matched_to_ces_0_87"
            if name in (STRONG_FACTOR, "belief_structure.two_blocks_of_four")
            else MAIN
        )
        for level in entry["levels"].values():
            for by_measure in (*level["arrangements"].values(), *level["contrasts"].values()):
                for gap in by_measure.values():
                    assert gap["cities"] == 0 or gap["mean"] == 0.0


def test_sweeps_read_the_main_runs_first_48(tmp_path: Path, fake: None) -> None:
    main_out, sweeps_out = tmp_path / "main", tmp_path / "sweeps"
    _write(main_out, main_tasks()[:SWEEP_POSITIONS], "main")
    _write(sweeps_out, sweep_tasks(INTEREST) + sweep_tasks(STRONG_FACTOR), "sweeps")
    report = analyse(sweeps_out, "sweeps", main_out=main_out, state=CLEAN)
    assert report["gaps"]["main_reference"] == "ok"
    interest = report["gaps"]["points"][INTEREST]
    assert interest["status"] == "ok" and interest["cities"] == SWEEP_POSITIONS
    # Its baseline is the one-factor 0.87 point, which this run lacks
    assert report["gaps"]["points"][STRONG_FACTOR]["status"] == "baseline not available"
    assert not report["points"]["record_length.10_per_topic"]["complete"]
    assert "record_length.10_per_topic" in report["missing_points"]
    # Without the main run's cities, the gaps say so
    alone = analyse(sweeps_out, "sweeps", main_out=tmp_path / "absent", state=CLEAN)
    assert alone["gaps"]["main_reference"] == "main run not available"
    assert alone["gaps"]["points"][INTEREST]["status"] == "baseline not available"


def test_records_are_read_from_their_own_files(smoke_run: Path) -> None:
    rows = load_records(smoke_run)
    assert len(rows) == len(smoke_tasks())
    moved = city_path(smoke_run, MAIN, 1)
    target = city_path(smoke_run, MAIN, 9)
    target.write_bytes(moved.read_bytes())
    with pytest.raises(ValueError, match="does not hold the city"):
        load_records(smoke_run)
    assert (smoke_run / MANIFEST).exists()
