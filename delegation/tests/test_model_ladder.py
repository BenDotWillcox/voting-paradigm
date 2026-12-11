"""The ladder's run: declared cities, exact records, binding, and summaries (delegation.model.ladder)."""

from __future__ import annotations

import copy
import json
from dataclasses import asdict
from pathlib import Path
from typing import Any

import pytest

from delegation.comparison.runner import CodeState
from delegation.model import ladder
from delegation.model.arrangements import (
    FULL_TURNOUT,
    LADDER,
    REPRESENTATIVE_FALLBACK,
    REPRESENTATIVE_WITH_DIRECT,
    liquid,
    run_ladder,
)
from delegation.model.estimates import FALLBACK_REPRESENTATIVE, choose_by_record
from delegation.model.measures import measure_all
from delegation.model.perfect import _fitted_model, perfect_agreement
from delegation.model.ladder import (
    CONTRASTS,
    MODE,
    ORDER,
    POINTS,
    RECORD_MODE,
    SHARED,
    SHARED_CONTRASTS,
    analyse,
    declared,
    manifest,
    points_of,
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


# ---------------------------------------------------------------------------
# The record run (model card, Revision 12)
# ---------------------------------------------------------------------------

TEN = "record_length.10_per_topic"
TWENTY = "record_length.20_per_topic"
HUNDRED = "record_length.100_per_topic"
JUDGING = "judging.also_by_other_topics"


def test_the_record_run_declares_its_cities_and_points() -> None:
    names = [p.name for p in points_of(RECORD_MODE)]
    assert names == [MAIN, TEN, TWENTY, HUNDRED, JUDGING]
    assert all(baseline_of(p).name == MAIN for p in points_of(RECORD_MODE)[1:])
    declared_tasks = tasks(RECORD_MODE)
    assert len(declared_tasks) == 5 * SWEEP_POSITIONS
    for name in names:
        assert [t.position for t in declared_tasks if t.point == name] == list(
            range(1, SWEEP_POSITIONS + 1)
        )
    # The ladder itself is unchanged
    assert points_of(MODE) == POINTS and tasks(MODE) == tasks()
    with pytest.raises(ValueError, match="modes"):
        points_of("sweeps")


def test_the_record_runs_manifest_declares_its_baseline() -> None:
    settings = declared(RECORD_MODE)
    assert list(settings["points"]) == [p.name for p in points_of(RECORD_MODE)]
    assert settings["main_positions"] == SWEEP_POSITIONS
    assert "main_positions" not in declared()
    current = manifest(CLEAN, RECORD_MODE)
    assert current["mode"] == RECORD_MODE and current["declared"] == json.loads(
        json.dumps(settings)
    )


def test_at_the_judging_point_only_4s_choice_changes() -> None:
    """
    One level of one development city (the two-level choice takes about 16 s
    a level): arrangement 4 is the model's arrangement 4 under that point's
    choice, and everything else is the main run's city. The record run's
    publisher checks every city at every level against the model's own
    judging sweep.
    """
    p, level = point(JUDGING), 0.5
    model = _fitted_model()
    population = p.population(1, level, model, seed=DEVELOPMENT_SEED)
    city = p.build(population, level)
    main = point(MAIN)
    main_city = main.build(main.population(1, level, model, seed=DEVELOPMENT_SEED), level)
    agreement = perfect_agreement(population, model=model)
    choice = choose_by_record(city, FALLBACK_REPRESENTATIVE, p.judging)
    def measured(c: Any, results: Any) -> dict[str, Any]:
        return {k: asdict(v) for k, v in measure_all(c, results).items()}

    judged = measured(city, run_ladder(city, agreement, choice=choice))
    plain = measured(main_city, run_ladder(main_city, agreement))
    expected = {
        **run_ladder(city, agreement),
        REPRESENTATIVE_FALLBACK: liquid(city, FALLBACK_REPRESENTATIVE, choice=choice),
    }
    assert judged == measured(city, expected)
    for name in ORDER:
        if name != REPRESENTATIVE_FALLBACK:
            assert judged[name] == plain[name], name
    assert judged[REPRESENTATIVE_FALLBACK] != plain[REPRESENTATIVE_FALLBACK]


@pytest.mark.usefixtures("fake")
def test_the_record_run_is_bound_and_analysed_as_its_own_run(tmp_path: Path) -> None:
    only = [CityTask(MAIN, 1), CityTask(MAIN, 2), CityTask(TEN, 1), CityTask(JUDGING, 2)]
    assert run(tmp_path, mode=RECORD_MODE, only=only, state=CLEAN) == 4
    assert json.loads((tmp_path / MANIFEST).read_text(encoding="utf-8"))["mode"] == RECORD_MODE
    # A ladder run cannot resume in a record run's directory
    with pytest.raises(RuntimeError):
        run(tmp_path, only=[CityTask(MAIN, 3)], state=CLEAN)
    report = analyse(tmp_path, state=CLEAN)
    assert report["mode"] == RECORD_MODE
    assert list(report["points"]) == [p.name for p in points_of(RECORD_MODE)]
    assert report["points"][MAIN]["expected_cities"] == SWEEP_POSITIONS
    assert report["missing_points"] == [TWENTY, HUNDRED]
    gaps = report["gaps"]["points"]
    assert gaps[TEN]["baseline"] == MAIN and gaps[TEN]["cities"] == 1
    assert gaps[JUDGING]["status"] == "ok" and gaps[JUDGING]["cities"] == 1
    # A main city past the record run's baseline is not one of its cities
    rows = load_records(tmp_path)
    past = _as(rows[0], CityTask(MAIN, SWEEP_POSITIONS + 1))
    with pytest.raises(ValueError, match="not a declared city"):
        validate([*rows, past], RECORD_MODE)
    write_report(tmp_path, report)
    assert "how much the record tells" in (tmp_path / "report.md").read_text(encoding="utf-8")
