"""The ladder's run: declared cities, exact records, binding, and summaries (delegation.model.ladder)."""

from __future__ import annotations

import copy
import json
from pathlib import Path
from typing import Any

import pytest

from delegation.comparison.runner import CodeState
from delegation.model import ladder
from delegation.model.arrangements import FULL_TURNOUT, LADDER, REPRESENTATIVE_WITH_DIRECT
from delegation.model.ladder import (
    CONTRASTS,
    ORDER,
    POINTS,
    SHARED,
    SHARED_CONTRASTS,
    analyse,
    declared,
    manifest,
    run,
    run_task,
    tasks,
    validate,
    write_report,
)
from delegation.model.runner import (
    CONTRASTS as MODEL_CONTRASTS,
)
from delegation.model.runner import (
    MANIFEST,
    CityTask,
    city_path,
    load_records,
)
from delegation.model.runner import (
    run_task as model_run_task,
)
from delegation.model.scenarios import (
    DIAL,
    MAIN,
    MAIN_CITIES,
    SWEEP_POSITIONS,
    baseline_of,
    level_label,
    point,
)

CLEAN = CodeState("0" * 40, False, None)
DIRTY = CodeState("0" * 40, True, "f" * 64)
DEVELOPMENT_SEED = 3_000_001
ONE_FACTOR = "belief_structure.one_factor_matched_to_ces_0_87"
STRONG = "belief_structure.one_strong_factor_0_95"
BLOCKS = "belief_structure.two_blocks_of_four"

Row = dict[str, Any]


@pytest.fixture(scope="module")
def row() -> Row:
    """One real development city, full size, at every level (about 11 s)."""
    record, _ = run_task(CityTask(MAIN, 1, DEVELOPMENT_SEED))
    return record


def _as(row: Row, task: CityTask) -> Row:
    """The real city's measures, relabelled as a declared ladder city."""
    p = point(task.point)
    out = copy.deepcopy(row)
    out["point"], out["position"] = task.point, task.position
    for level in DIAL:
        config = p.config(task.position, level)
        record = out["levels"][level_label(level)]
        record["seed"], record["turnout_mean"] = config.seed, config.turnout_mean
        out["seed"] = config.seed
    return out


@pytest.fixture
def fake(monkeypatch: pytest.MonkeyPatch, row: Row) -> None:
    """Fast cities for the storage tests: the real record, relabelled."""

    def fast(task: CityTask) -> tuple[Row, float]:
        return _as(row, task), 0.0

    monkeypatch.setattr(ladder, "run_task", fast)


def test_the_declared_cities_and_points() -> None:
    assert [p.name for p in POINTS] == [MAIN, ONE_FACTOR, STRONG, BLOCKS]
    assert [baseline_of(p).name for p in POINTS[1:]] == [MAIN, ONE_FACTOR, ONE_FACTOR]
    declared_tasks = tasks()
    assert len(declared_tasks) == MAIN_CITIES + 3 * SWEEP_POSITIONS
    assert [t.position for t in declared_tasks if t.point == MAIN] == list(range(1, MAIN_CITIES + 1))
    for name in (ONE_FACTOR, STRONG, BLOCKS):
        assert [t.position for t in declared_tasks if t.point == name] == list(
            range(1, SWEEP_POSITIONS + 1)
        )
    assert all(t.seed is None for t in declared_tasks)


def test_the_ladder_repeats_only_the_model_runs_own_differences() -> None:
    assert ORDER == (FULL_TURNOUT, *LADDER)
    assert SHARED == tuple(name for name in ORDER if name not in ladder.PROXIES)
    for name in SHARED_CONTRASTS:
        assert CONTRASTS[name] == MODEL_CONTRASTS[name]
    for name, pair in CONTRASTS.items():
        assert set(pair) <= set(ORDER)
        if name not in SHARED_CONTRASTS:
            assert name not in MODEL_CONTRASTS


def test_a_ladder_city_shares_the_model_runs_results_exactly(row: Row) -> None:
    model_row, _ = model_run_task(CityTask(MAIN, 1, DEVELOPMENT_SEED))
    assert list(row["levels"]) == [level_label(level) for level in DIAL]
    for label, level in row["levels"].items():
        assert list(level["measures"]) == list(ORDER)
        assert level["seed"] == model_row["levels"][label]["seed"]
        for name in SHARED:
            assert level["measures"][name] == model_row["levels"][label]["measures"][name]


def test_the_manifest_holds_every_declared_setting() -> None:
    settings = declared()
    assert list(settings["points"]) == [p.name for p in POINTS]
    assert settings["order"] == list(ORDER)
    assert settings["contrasts"] == {k: list(v) for k, v in CONTRASTS.items()}
    current = manifest(CLEAN)
    assert current["mode"] == "ladder" and current["commit"] == CLEAN.commit
    assert current == json.loads(json.dumps(current))


def _write(out: Path, only: list[CityTask], **kw: Any) -> int:
    return run(out, only=only, state=kw.pop("state", CLEAN), **kw)


@pytest.mark.usefixtures("fake")
def test_a_run_writes_one_file_per_city_and_resumes(tmp_path: Path) -> None:
    declared_tasks = tasks()
    assert _write(tmp_path, declared_tasks[:2]) == 2
    first = city_path(tmp_path, MAIN, 1).read_bytes()
    assert _write(tmp_path, declared_tasks[:3]) == 1
    assert _write(tmp_path, declared_tasks[:3]) == 0
    assert city_path(tmp_path, MAIN, 1).read_bytes() == first
    validate(load_records(tmp_path))


@pytest.mark.usefixtures("fake")
def test_the_run_refuses_uncommitted_changes_and_other_manifests(tmp_path: Path) -> None:
    with pytest.raises(RuntimeError, match="uncommitted"):
        _write(tmp_path / "a", tasks()[:1], state=DIRTY)
    assert _write(tmp_path / "b", tasks()[:1], state=DIRTY, allow_dirty=True) == 1
    _write(tmp_path / "c", tasks()[:1])
    with pytest.raises(RuntimeError, match="different commit"):
        _write(tmp_path / "c", tasks()[:2], state=CodeState("1" * 40, False, None))
    recorded = json.loads((tmp_path / "c" / MANIFEST).read_text(encoding="utf-8"))
    assert recorded["mode"] == "ladder"


def test_validation_holds_records_to_the_declared_cities(row: Row) -> None:
    good = _as(row, CityTask(MAIN, 1))
    validate([good])
    # A development city is never taken for a primary city
    with pytest.raises(ValueError, match="declared settings"):
        validate([row])
    with pytest.raises(ValueError, match="not a declared city"):
        validate([_as(row, CityTask(MAIN, 1)) | {"position": MAIN_CITIES + 1}])
    with pytest.raises(ValueError, match="not a declared city"):
        validate([{**good, "point": "interest.moderate_spread_1_0"}])
    with pytest.raises(ValueError, match="more than once"):
        validate([good, good])
    missing = copy.deepcopy(good)
    del missing["levels"]["0.5"]["measures"][LADDER[1]]
    with pytest.raises(ValueError, match="every result"):
        validate([missing])


@pytest.mark.usefixtures("fake")
def test_the_analysis_summarises_every_point_and_its_baseline(tmp_path: Path) -> None:
    only = [
        CityTask(MAIN, 1),
        CityTask(MAIN, 2),
        CityTask(ONE_FACTOR, 1),
        CityTask(ONE_FACTOR, 2),
        CityTask(STRONG, 2),
    ]
    _write(tmp_path, only)
    report = analyse(tmp_path, state=CLEAN)
    assert report["mode"] == "ladder" and not report["reanalysis"]
    assert report["missing_points"] == [BLOCKS]
    main = report["points"][MAIN]
    assert main["cities"] == 2 and not main["complete"]
    level = main["levels"]["0.5"]
    assert list(level["arrangements"]) == list(ORDER)
    assert list(level["contrasts"]) == list(CONTRASTS)
    # The same city twice: no difference between cities, and the two
    # steps add up to the whole
    whole = level["contrasts"]["4_minus_3"]["stand_in_fidelity"]["mean"]
    steps = sum(
        level["contrasts"][name]["stand_in_fidelity"]["mean"]
        for name in ("proxy_minus_3", "4_minus_proxy")
    )
    assert steps == pytest.approx(whole)
    gaps = report["gaps"]["points"]
    assert gaps[ONE_FACTOR]["status"] == "ok" and gaps[ONE_FACTOR]["cities"] == 2
    assert gaps[STRONG]["baseline"] == ONE_FACTOR and gaps[STRONG]["cities"] == 1
    gap = gaps[ONE_FACTOR]["levels"]["0.5"]["arrangements"][REPRESENTATIVE_WITH_DIRECT]
    assert gap["stand_in_fidelity"]["mean"] == 0.0
    assert gaps[BLOCKS]["status"] == "baseline not available"
    # The analysis must use the run's own code
    with pytest.raises(RuntimeError, match="differs from the simulation"):
        analyse(tmp_path, state=CodeState("1" * 40, False, None))
    other = analyse(tmp_path, state=CodeState("1" * 40, False, None), allow_reanalysis=True)
    assert other["reanalysis"]
    path = write_report(tmp_path, report)
    assert json.loads(path.read_text(encoding="utf-8"))["points"][MAIN]["cities"] == 2
    table = (tmp_path / "report.md").read_text(encoding="utf-8")
    assert "dilution, record" in table and "bundling, perfect" in table
