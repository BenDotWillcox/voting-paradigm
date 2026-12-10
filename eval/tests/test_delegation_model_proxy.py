"""Tests for demo 5's model ladder benchmark, eval/benchmarks/delegation_model_proxy_v1/."""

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
from delegation.model.scenarios import MAIN, baseline_of, point
from eval import delegation_model as model_benchmark
from eval.delegation_model import PublishError, _normal, main_csv
from eval.delegation_model_proxy import (
    CITIES,
    LOCAL,
    MANIFEST,
    METADATA,
    REPORT,
    RUN_COMMIT,
    SOURCE,
    SUMMARIES,
    _source_sha256,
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
BENCHMARK = ROOT / "eval" / "benchmarks" / "delegation_model_proxy_v1"
MODEL = ROOT / "eval" / "benchmarks" / "delegation_model_v1"
README = (BENCHMARK / "README.md").read_text(encoding="utf-8")

# The city records and the report are not committed; the checks that read
# them run where they have been regenerated (python -m eval.delegation_model_proxy
# publish)
needs_report = pytest.mark.skipif(
    not has_report(BENCHMARK), reason="the report is kept out of the repository"
)
needs_local = pytest.mark.skipif(
    not (has_cities(BENCHMARK) and has_report(BENCHMARK)),
    reason="the city records and the report are kept out of the repository",
)
needs_model_cities = pytest.mark.skipif(
    not (has_cities(BENCHMARK) and model_benchmark.has_cities(MODEL)),
    reason="both benchmarks' city records are needed",
)

THREE = "representative_with_direct"
PROXY = "proxy_representative_fallback"
FOUR = "liquid_representative_fallback"
PERFECT_PROXY = "perfect_proxy_representative_fallback"
P4 = "perfect_representative_fallback"


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def metadata() -> dict[str, Any]:
    value: dict[str, Any] = json.loads((BENCHMARK / METADATA).read_text(encoding="utf-8"))
    return value


def manifest() -> dict[str, Any]:
    value: dict[str, Any] = json.loads((BENCHMARK / MANIFEST).read_text(encoding="utf-8"))
    return value


@pytest.fixture(scope="module")
def main_rows() -> dict[tuple[str, str, str], dict[str, str]]:
    with (BENCHMARK / "main.csv").open(encoding="utf-8", newline="") as handle:
        return {(r["level"], r["name"], r["measure"]): r for r in csv.DictReader(handle)}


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
        assert LOCAL == (CITIES, REPORT)
        assert all(name in ignored for name in LOCAL)
        assert metadata()["local_files"] == list(LOCAL)

    def test_without_the_local_files_every_committed_file_is_still_checked(
        self, tmp_path: Path
    ) -> None:
        copy_dir = tmp_path / "benchmark"
        shutil.copytree(BENCHMARK, copy_dir, ignore=shutil.ignore_patterns(*LOCAL))
        assert not has_cities(copy_dir) and not has_report(copy_dir)
        assert verify(copy_dir, model_directory=tmp_path / "none") == []
        (copy_dir / "sweeps.csv").write_bytes(b"tampered\n")
        assert verify(copy_dir, model_directory=tmp_path / "none") == [
            "sweeps.csv does not match its recorded hash"
        ]
        (copy_dir / "points.csv").unlink()
        assert "points.csv is missing" in verify(copy_dir, model_directory=tmp_path / "none")

    def test_the_run_is_the_recorded_run(self) -> None:
        meta, run = metadata(), manifest()
        check_manifest(run, development=meta["development"])
        assert meta["run_commit"] == run["commit"]
        assert run["declared"] == _normal(ladder.declared())
        if not meta["development"]:
            assert run["commit"] == RUN_COMMIT and not run["dirty"]
        assert meta["shared_results"] == list(ladder.SHARED)
        assert meta["inference_provider_calls"] == 0 and meta["participant_data"] is False

    @needs_report
    def test_the_report_is_the_runs_own_and_the_summaries_rebuild_from_it(self) -> None:
        report = load_report(BENCHMARK)
        check_report(manifest(), report)
        assert main_csv(report) == (BENCHMARK / "main.csv").read_bytes()
        assert sweeps_csv(report) == (BENCHMARK / "sweeps.csv").read_bytes()

    def test_the_points_are_the_declared_points(self) -> None:
        with (BENCHMARK / "points.csv").open(encoding="utf-8", newline="") as handle:
            rows = list(csv.DictReader(handle))
        assert [r["point"] for r in rows] == [p.name for p in ladder.POINTS]
        for row in rows[1:]:
            assert row["baseline"] == baseline_of(point(row["point"])).name
            assert row["cities"] == row["paired_cities"] == "48"
        assert rows[0]["point"] == MAIN and rows[0]["cities"] == "200"

    def test_the_summaries_were_built_by_the_publisher_as_it_is(self) -> None:
        assert metadata()["source_sha256_lf_normalized"] == {SOURCE: _source_sha256()}

    @needs_local
    def test_the_summaries_rebuild_and_every_city_checks_out(self) -> None:
        assert verify(BENCHMARK, analyse=False, model_directory=BENCHMARK / "none") == []

    @needs_local
    def test_the_report_is_reproduced_from_the_published_cities(self) -> None:
        assert reanalyse(BENCHMARK) == []

    @needs_model_cities
    def test_every_shared_result_is_the_model_runs(self) -> None:
        theirs = model_rows(MODEL)
        assert theirs is not None
        ours = load_cities(BENCHMARK)
        assert check_against_model(ours, theirs) == []
        # And a single altered count is caught
        altered = copy.deepcopy(ours[:1])
        altered[0]["levels"]["0.5"]["measures"][FOUR]["all"]["matching"] += 1
        assert check_against_model(altered, theirs) != []


class TestChecks:
    def test_a_run_from_another_commit_or_a_dirty_checkout_is_refused(self) -> None:
        run = manifest()
        if RUN_COMMIT is not None:
            check_manifest({**run, "commit": RUN_COMMIT, "dirty": False, "diff_sha256": None})
            with pytest.raises(PublishError, match="commit"):
                check_manifest({**run, "commit": "0" * 40, "dirty": False, "diff_sha256": None})
        with pytest.raises(PublishError):
            check_manifest({**run, "dirty": True, "diff_sha256": "f" * 64})
        # A development run is publishable, and says so
        check_manifest({**run, "dirty": True, "diff_sha256": "f" * 64}, development=True)

    def test_a_run_with_other_settings_is_refused(self) -> None:
        run = copy.deepcopy(manifest())
        run["declared"]["contrasts"].pop("proxy_minus_3")
        with pytest.raises(PublishError, match="declared settings"):
            check_manifest(run, development=True)

    @needs_report
    def test_a_report_that_is_not_the_runs_own_complete_analysis_is_refused(self) -> None:
        run, report = manifest(), load_report(BENCHMARK)
        check_report(run, report)
        with pytest.raises(PublishError, match="own analysis"):
            check_report(run, {**report, "reanalysis": True})
        with pytest.raises(PublishError, match="missing"):
            check_report(run, {**report, "missing_points": ["x"]})
        incomplete = copy.deepcopy(report)
        incomplete["points"][MAIN]["complete"] = False
        with pytest.raises(PublishError, match="incomplete"):
            check_report(run, incomplete)
        wrong = copy.deepcopy(report)
        first = next(iter(wrong["gaps"]["points"]))
        wrong["gaps"]["points"][first]["baseline"] = "another point"
        with pytest.raises(PublishError, match="baseline"):
            check_report(run, wrong)


# ---------------------------------------------------------------------------
# What the README reads
# ---------------------------------------------------------------------------


class TestReadmeReadings:
    def test_the_ladder(self, main_rows: dict[tuple[str, str, str], dict[str, str]]) -> None:
        rows = table("| Turnout | 3 | Proxy |")
        assert [row[0] for row in rows] == ["10%", "50%", "90%"]
        for row in rows:
            level = str(float(row[0].rstrip("%")) / 100).rstrip("0").rstrip(".")
            for cell, name in zip(row[1:6], (THREE, PROXY, FOUR, PERFECT_PROXY, P4), strict=True):
                assert cell == pct(main_rows[level, name, "stand_in_fidelity"]["mean"])

    def test_the_two_steps(self, main_rows: dict[tuple[str, str, str], dict[str, str]]) -> None:
        rows = table("| Turnout | Dilution, record |")
        assert [row[0] for row in rows] == ["10%", "50%", "90%"]
        names = ("proxy_minus_3", "4_minus_proxy", "perfect_proxy_minus_3", "perfect_4_minus_perfect_proxy")
        for row in rows:
            level = str(float(row[0].rstrip("%")) / 100).rstrip("0").rstrip(".")
            for cell, name in zip(row[1:], names, strict=True):
                assert numbers(cell) == summary(main_rows[level, name, "stand_in_fidelity"]), (level, name)

    def test_belief_structure(
        self, sweep_rows: dict[tuple[str, str, str, str], dict[str, str]]
    ) -> None:
        rows = table("| Belief structure |")
        names = ("proxy_minus_3", "4_minus_proxy", "perfect_proxy_minus_3", "perfect_4_minus_perfect_proxy")
        points = [p.name for p in ladder.POINTS[1:]]
        assert len(rows) == len(points)
        for row, name in zip(rows, points, strict=True):
            for cell, contrast in zip(row[1:], names, strict=True):
                assert numbers(cell) == summary(sweep_rows[name, "0.5", contrast, "stand_in_fidelity"], "own_")
