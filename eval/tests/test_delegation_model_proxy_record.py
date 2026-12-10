"""Tests for demo 5's ladder record run, eval/benchmarks/delegation_model_proxy_record_v1/."""

from __future__ import annotations

import copy
import csv
import hashlib
import json
import re
import shutil
from pathlib import Path
from typing import Any

import pytest

from delegation.model import ladder
from delegation.model.scenarios import MAIN, SWEEP_POSITIONS, baseline_of, point
from eval import delegation_model as model_benchmark
from eval.delegation_model import PublishError, _normal, main_csv
from eval.delegation_model_proxy import (
    CITIES,
    LOCAL,
    MANIFEST,
    METADATA,
    RECORD_BENCHMARK_ID,
    RECORD_RUN_COMMIT,
    REPORT,
    SUMMARIES,
    check_against_ladder,
    check_against_model,
    check_manifest,
    check_report,
    has_cities,
    has_report,
    load_cities,
    load_report,
    model_rows,
    reanalyse,
    sweeps_csv,
    verify,
)

ROOT = Path(__file__).resolve().parents[2]
BENCHMARK = ROOT / "eval" / "benchmarks" / RECORD_BENCHMARK_ID
LADDER = ROOT / "eval" / "benchmarks" / "delegation_model_proxy_v1"
MODEL = ROOT / "eval" / "benchmarks" / "delegation_model_v1"
README = (BENCHMARK / "README.md").read_text(encoding="utf-8")

# The city records and the report are not committed; the checks that read
# them run where they have been regenerated (python -m
# eval.delegation_model_proxy publish --mode ladder_record)
needs_report = pytest.mark.skipif(
    not has_report(BENCHMARK), reason="the report is kept out of the repository"
)
needs_local = pytest.mark.skipif(
    not (has_cities(BENCHMARK) and has_report(BENCHMARK)),
    reason="the city records and the report are kept out of the repository",
)
needs_ladder_cities = pytest.mark.skipif(
    not (has_cities(BENCHMARK) and has_cities(LADDER)),
    reason="both ladder runs' city records are needed",
)
needs_model_cities = pytest.mark.skipif(
    not (has_cities(BENCHMARK) and model_benchmark.has_cities(MODEL)),
    reason="both benchmarks' city records are needed",
)

THREE = "representative_with_direct"
PROXY = "proxy_representative_fallback"
FOUR = "liquid_representative_fallback"
TEN = "record_length.10_per_topic"
TWENTY = "record_length.20_per_topic"
HUNDRED = "record_length.100_per_topic"
JUDGING = "judging.also_by_other_topics"


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def metadata() -> dict[str, Any]:
    value: dict[str, Any] = json.loads((BENCHMARK / METADATA).read_text(encoding="utf-8"))
    return value


def manifest() -> dict[str, Any]:
    value: dict[str, Any] = json.loads((BENCHMARK / MANIFEST).read_text(encoding="utf-8"))
    return value


@pytest.fixture(scope="module")
def sweep_rows() -> dict[tuple[str, str, str, str], dict[str, str]]:
    with (BENCHMARK / "sweeps.csv").open(encoding="utf-8", newline="") as handle:
        return {
            (r["point"], r["level"], r["name"], r["measure"]): r for r in csv.DictReader(handle)
        }


def table(header: str) -> list[list[str]]:
    """The cells of the README table whose header row starts with `header`."""
    lines = README.splitlines()
    start = next(i for i, line in enumerate(lines) if line.startswith(header))
    rows = []
    for line in lines[start + 2 :]:
        if not line.startswith("|"):
            break
        rows.append([cell.strip().replace("−", "-") for cell in line.strip("|").split("|")])
    return rows


def numbers(cell: str) -> list[str]:
    """'+3.0 [2.9, 3.1] {1.6, 5.0}' as ['3.0', '2.9', '3.1', '1.6', '5.0']."""
    return [n.lstrip("+") for n in re.findall(r"[+-]?\d+\.\d", cell)]


def pct(value: str) -> str:
    """A share as the README prints it: percent, one decimal."""
    return f"{100 * float(value):.1f}"


def summary(row: dict[str, str], prefix: str = "") -> list[str]:
    """A summary as the README prints it: mean [mean interval] {middle 95%}."""
    fields = ("mean", "mean_low", "mean_high", "low", "high")
    return [pct(row[prefix + field]) for field in fields]


# ---------------------------------------------------------------------------
# The published files
# ---------------------------------------------------------------------------


class TestPublishedFiles:
    def test_every_file_matches_its_recorded_hash(self) -> None:
        outputs = metadata()["outputs"]
        assert set(outputs) == {CITIES, REPORT, MANIFEST, *SUMMARIES}
        for name, digest in outputs.items():
            if name in LOCAL and not (BENCHMARK / name).exists():
                continue
            assert sha256(BENCHMARK / name) == digest, name

    def test_the_city_records_and_the_report_are_not_committed(self) -> None:
        ignored = (BENCHMARK / ".gitignore").read_text(encoding="utf-8").splitlines()
        assert all(name in ignored for name in LOCAL)
        assert metadata()["local_files"] == list(LOCAL)

    def test_without_the_local_files_every_committed_file_is_still_checked(
        self, tmp_path: Path
    ) -> None:
        copy_dir = tmp_path / "benchmark"
        shutil.copytree(BENCHMARK, copy_dir, ignore=shutil.ignore_patterns(*LOCAL))
        none = tmp_path / "none"
        assert verify(copy_dir, model_directory=none, ladder_directory=none) == []
        (copy_dir / "sweeps.csv").write_bytes(b"tampered\n")
        assert verify(copy_dir, model_directory=none, ladder_directory=none) == [
            "sweeps.csv does not match its recorded hash"
        ]

    def test_the_run_is_the_recorded_run(self) -> None:
        meta, run = metadata(), manifest()
        assert meta["benchmark_id"] == RECORD_BENCHMARK_ID and run["mode"] == ladder.RECORD_MODE
        check_manifest(run, development=meta["development"])
        assert meta["run_commit"] == run["commit"]
        assert run["declared"] == _normal(ladder.declared(ladder.RECORD_MODE))
        if not meta["development"]:
            assert run["commit"] == RECORD_RUN_COMMIT and not run["dirty"]
        assert meta["baseline"] == {
            "point": MAIN,
            "positions": SWEEP_POSITIONS,
            "same_as": "eval/benchmarks/delegation_model_proxy_v1",
        }
        assert meta["inference_provider_calls"] == 0 and meta["participant_data"] is False

    def test_the_points_are_the_declared_points(self) -> None:
        with (BENCHMARK / "points.csv").open(encoding="utf-8", newline="") as handle:
            rows = list(csv.DictReader(handle))
        assert [r["point"] for r in rows] == [p.name for p in ladder.points_of(ladder.RECORD_MODE)]
        for row in rows[1:]:
            assert row["baseline"] == baseline_of(point(row["point"])).name == MAIN
            assert row["cities"] == row["paired_cities"] == str(SWEEP_POSITIONS)
        assert rows[0]["point"] == MAIN and rows[0]["cities"] == str(SWEEP_POSITIONS)

    @needs_report
    def test_the_report_is_the_runs_own_and_the_summaries_rebuild_from_it(self) -> None:
        report = load_report(BENCHMARK)
        check_report(manifest(), report)
        assert main_csv(report) == (BENCHMARK / "main.csv").read_bytes()
        assert sweeps_csv(report) == (BENCHMARK / "sweeps.csv").read_bytes()

    @needs_local
    def test_the_summaries_rebuild_and_the_report_is_reproduced(self) -> None:
        none = BENCHMARK / "none"
        assert verify(BENCHMARK, model_directory=none, ladder_directory=none) == []
        assert reanalyse(BENCHMARK) == []

    @needs_ladder_cities
    def test_the_repeated_main_cities_are_the_ladders(self) -> None:
        ours, theirs = load_cities(BENCHMARK), load_cities(LADDER)
        assert check_against_ladder(ours, theirs) == []
        altered = copy.deepcopy([r for r in ours if r["point"] == MAIN][:1])
        altered[0]["levels"]["0.5"]["measures"][PROXY]["all"]["matching"] += 1
        assert check_against_ladder(altered, theirs) != []

    @needs_model_cities
    def test_every_shared_result_is_the_model_runs(self) -> None:
        theirs = model_rows(MODEL)
        assert theirs is not None
        assert check_against_model(load_cities(BENCHMARK), theirs) == []


class TestChecks:
    def test_a_record_run_is_not_taken_for_the_ladder(self) -> None:
        run = manifest()
        with pytest.raises(PublishError, match="declared settings"):
            check_manifest({**run, "mode": ladder.MODE}, development=True)
        with pytest.raises(PublishError, match="not one of the ladder's runs"):
            check_manifest({**run, "mode": "sweeps"}, development=True)
        if RECORD_RUN_COMMIT is None:
            with pytest.raises(PublishError, match="no run commit"):
                check_manifest({**run, "dirty": False, "diff_sha256": None})


# ---------------------------------------------------------------------------
# The README's tables are the summaries
# ---------------------------------------------------------------------------

LEVELS = {"10%": "0.1", "50%": "0.5", "90%": "0.9"}
RECORDS = {"10": TEN, "20": TWENTY, "50 (main run)": MAIN, "100": HUNDRED}
STAND_IN = "stand_in_fidelity"


@pytest.fixture(scope="module")
def main_rows() -> dict[tuple[str, str, str], dict[str, str]]:
    with (BENCHMARK / "main.csv").open(encoding="utf-8", newline="") as handle:
        return {(r["level"], r["name"], r["measure"]): r for r in csv.DictReader(handle)}


def lookup(
    main_rows: dict[tuple[str, str, str], dict[str, str]],
    sweep_rows: dict[tuple[str, str, str, str], dict[str, str]],
    at: str,
    level: str,
    name: str,
) -> tuple[dict[str, str], str]:
    """A point's summary of `name` and the prefix of its own columns."""
    if at == MAIN:
        return main_rows[level, name, STAND_IN], ""
    return sweep_rows[at, level, name, STAND_IN], "own_"


class TestReadme:
    def test_the_ladder_table_is_the_summaries(self, main_rows: Any, sweep_rows: Any) -> None:
        rows = table("| Turnout | Record per topic | 3 | Proxy | 4 |")
        assert [(r[0], r[1]) for r in rows] == [(t, n) for t in LEVELS for n in RECORDS]
        for turnout, record, *cells in rows:
            for name, cell in zip((THREE, PROXY, FOUR), cells, strict=True):
                found, prefix = lookup(main_rows, sweep_rows, RECORDS[record], LEVELS[turnout], name)
                assert cell == pct(found[prefix + "mean"]), (turnout, record, name)

    def test_the_steps_table_is_the_summaries(self, main_rows: Any, sweep_rows: Any) -> None:
        rows = table("| Turnout | Record per topic | Dilution, record |")
        assert [(r[0], r[1]) for r in rows] == [(t, n) for t in LEVELS for n in RECORDS]
        for turnout, record, *cells in rows:
            for name, cell in zip(("proxy_minus_3", "4_minus_proxy"), cells, strict=True):
                found, prefix = lookup(main_rows, sweep_rows, RECORDS[record], LEVELS[turnout], name)
                assert numbers(cell) == summary(found, prefix), (turnout, record, name)

    def test_the_perfect_table_is_the_same_at_every_record_length(
        self, main_rows: Any, sweep_rows: Any
    ) -> None:
        rows = table("| Turnout | Perfect proxy | P4 |")
        assert [r[0] for r in rows] == list(LEVELS)
        means = ("perfect_proxy_representative_fallback", "perfect_representative_fallback")
        steps = ("perfect_proxy_minus_3", "perfect_4_minus_perfect_proxy")
        for turnout, *cells in rows:
            level = LEVELS[turnout]
            for at in RECORDS.values():
                for name, cell in zip(means, cells[:2], strict=True):
                    found, prefix = lookup(main_rows, sweep_rows, at, level, name)
                    assert cell == pct(found[prefix + "mean"]), (turnout, at, name)
                for name, cell in zip(steps, cells[2:], strict=True):
                    found, prefix = lookup(main_rows, sweep_rows, at, level, name)
                    assert numbers(cell) == summary(found, prefix), (turnout, at, name)

    def test_the_judging_table_is_the_summaries(self, main_rows: Any, sweep_rows: Any) -> None:
        rows = table("| Turnout | Proxy | 4, per topic only |")
        assert [r[0] for r in rows] == list(LEVELS)
        for turnout, proxy, alone, judged, bundled_alone, bundled_judged in rows:
            level = LEVELS[turnout]
            found, _ = lookup(main_rows, sweep_rows, MAIN, level, PROXY)
            assert proxy == pct(found["mean"])
            # The proxy is the main run's at the judging point
            assert sweep_rows[JUDGING, level, PROXY, STAND_IN]["own_mean"] == found["mean"]
            found, _ = lookup(main_rows, sweep_rows, MAIN, level, FOUR)
            assert alone == pct(found["mean"])
            found, prefix = lookup(main_rows, sweep_rows, JUDGING, level, FOUR)
            assert judged == pct(found[prefix + "mean"])
            found, prefix = lookup(main_rows, sweep_rows, MAIN, level, "4_minus_proxy")
            assert numbers(bundled_alone) == summary(found, prefix)
            found, prefix = lookup(main_rows, sweep_rows, JUDGING, level, "4_minus_proxy")
            assert numbers(bundled_judged) == summary(found, prefix)

    def test_no_record_length_breaks_even_at_any_level(self, main_rows: Any, sweep_rows: Any) -> None:
        """The README's first reading: 4 short of the proxy everywhere, interval below zero."""
        levels = sorted({level for level, _, _ in main_rows if level != "everyone"})
        for at in (*RECORDS.values(), JUDGING):
            for level in levels:
                found, prefix = lookup(main_rows, sweep_rows, at, level, "4_minus_proxy")
                assert float(found[prefix + "mean_high"]) < 0, (at, level)
