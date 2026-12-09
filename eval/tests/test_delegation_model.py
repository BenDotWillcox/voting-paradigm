"""Tests for demo 5's model benchmark, eval/benchmarks/delegation_model_v1/."""

from __future__ import annotations

import copy
import csv
import hashlib
import json
import re
import shutil
from fractions import Fraction
from pathlib import Path
from typing import Any

import pytest

from delegation.model import runner
from delegation.model.routing import FALSE_DELEGATIONS, FALSE_KEEPS
from delegation.model.scenarios import DIAL, MAIN, SWEEPS, baseline_of, level_label
from eval.delegation_model import (
    CITIES,
    LOCAL,
    MANIFEST,
    METADATA,
    MODES,
    REPORTS,
    RUN_COMMIT,
    SOURCE,
    SUMMARIES,
    PublishError,
    _normal,
    _source_sha256,
    check_manifest,
    check_report,
    check_shared,
    has_cities,
    has_reports,
    load_report,
    main_csv,
    reanalyse,
    verify,
)

ROOT = Path(__file__).resolve().parents[2]
BENCHMARK = ROOT / "eval" / "benchmarks" / "delegation_model_v1"
README = (BENCHMARK / "README.md").read_text(encoding="utf-8")

# The local files are not committed; the checks that read them run where
# they have been regenerated (python -m eval.delegation_model publish)
needs_local = pytest.mark.skipif(
    not (has_cities(BENCHMARK) and has_reports(BENCHMARK)),
    reason="the city records and the sweeps report are kept out of the repository",
)

FOURS = ("0.1", "0.5", "0.9")
STAND_IN_LEVELS = [level_label(level) for level in DIAL if level < 1.0]
THREE = "representative_with_direct"
FOUR = "liquid_representative_fallback"
FIVE = "liquid_abstention_fallback"
P4 = "perfect_representative_fallback"


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def manifests() -> dict[str, Any]:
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


def pct(value: str) -> str:
    """A share as the README prints it: percent, one decimal."""
    return f"{100 * float(value):.1f}"


def plain(text: str) -> str:
    """README text with typographic minus signs as ASCII."""
    return text.replace("−", "-")


def table(header: str) -> list[list[str]]:
    """The cells of the README table whose header row starts with `header`."""
    lines = README.splitlines()
    start = next(i for i, line in enumerate(lines) if line.startswith(header))
    rows = []
    for line in lines[start + 2 :]:
        if not line.startswith("|"):
            break
        rows.append([plain(cell.strip()) for cell in line.strip("|").split("|")])
    return rows


def interval(cell: str) -> list[str]:
    """'+3.0 [2.9, 3.1] {1.6, 5.0}' as ['3.0', '2.9', '3.1', '1.6', '5.0']."""
    return [n.lstrip("+") for n in re.findall(r"[+-]?\d+\.\d", cell)]


# ---------------------------------------------------------------------------
# The published files
# ---------------------------------------------------------------------------


class TestPublishedFiles:
    def test_every_file_matches_its_recorded_hash(self) -> None:
        outputs = json.loads((BENCHMARK / METADATA).read_text(encoding="utf-8"))["outputs"]
        assert set(outputs) == {*CITIES.values(), *REPORTS.values(), MANIFEST, *SUMMARIES}
        for name, digest in outputs.items():
            if name in LOCAL and not (BENCHMARK / name).exists():
                continue
            assert sha256(BENCHMARK / name) == digest, name

    def test_the_local_files_are_not_committed(self) -> None:
        ignored = (BENCHMARK / ".gitignore").read_text(encoding="utf-8").splitlines()
        assert "*_cities.jsonl.gz" in ignored and "sweeps_report.json.gz" in ignored
        assert set(LOCAL) == {*CITIES.values(), REPORTS["sweeps"]}
        assert REPORTS["main"] not in LOCAL

    def test_without_the_local_files_every_committed_file_is_still_checked(
        self, tmp_path: Path
    ) -> None:
        copy_dir = tmp_path / "benchmark"
        shutil.copytree(BENCHMARK, copy_dir, ignore=shutil.ignore_patterns(*LOCAL))
        assert not has_cities(copy_dir) and not has_reports(copy_dir)
        assert verify(copy_dir) == []
        (copy_dir / "sweeps.csv").write_bytes(b"tampered\n")
        assert verify(copy_dir) == ["sweeps.csv does not match its recorded hash"]

    def test_a_missing_committed_file_is_a_problem(self, tmp_path: Path) -> None:
        copy_dir = tmp_path / "benchmark"
        shutil.copytree(BENCHMARK, copy_dir, ignore=shutil.ignore_patterns(*LOCAL))
        (copy_dir / "points.csv").unlink()
        assert verify(copy_dir) == ["points.csv is missing"]

    def test_both_runs_are_the_recorded_runs(self) -> None:
        recorded = manifests()
        assert list(recorded) == list(MODES)
        for mode in MODES:
            manifest = recorded[mode]
            assert manifest["commit"] == RUN_COMMIT
            assert manifest["dirty"] is False and manifest["diff_sha256"] is None
            assert manifest["runner_version"] == runner.RUNNER_VERSION
            assert manifest["declared"] == _normal(runner.declared())
        report = load_report(BENCHMARK, "main")
        assert report["manifest"] == recorded["main"]
        assert report["reanalysis"] is False and report["missing_points"] == []
        assert report["points"][MAIN]["cities"] == 200

    def test_main_csv_rebuilds_from_the_committed_report(self) -> None:
        assert main_csv(load_report(BENCHMARK, "main")) == (BENCHMARK / "main.csv").read_bytes()

    def test_the_points_are_the_declared_points(self) -> None:
        with (BENCHMARK / "points.csv").open(encoding="utf-8", newline="") as handle:
            rows = list(csv.DictReader(handle))
        assert [r["point"] for r in rows] == [MAIN, *(p.name for p in SWEEPS)]
        assert all(r["complete"] == "true" for r in rows)
        assert [r["cities"] for r in rows] == ["200"] + ["48"] * len(SWEEPS)
        assert all(r["paired_cities"] == "48" for r in rows[1:])

    def test_the_summaries_were_built_by_the_publisher_as_it_is(self) -> None:
        # An edit to the publisher means republishing, so the hash moves too
        metadata = json.loads((BENCHMARK / METADATA).read_text(encoding="utf-8"))
        assert metadata["source_sha256_lf_normalized"] == {SOURCE: _source_sha256()}

    @needs_local
    def test_the_summaries_rebuild_and_every_city_checks_out(self) -> None:
        assert verify(BENCHMARK, analyse=False) == []

    @needs_local
    def test_both_reports_are_reproduced_from_the_published_cities(self) -> None:
        # The current runner, reading the published cities afresh, gives
        # exactly the published reports
        assert reanalyse(BENCHMARK) == []


# ---------------------------------------------------------------------------
# What the publisher refuses
# ---------------------------------------------------------------------------


class TestChecks:
    def test_a_run_from_another_commit_or_a_dirty_checkout_is_refused(self) -> None:
        manifest = manifests()["main"]
        check_manifest("main", manifest)
        for key, value in (
            ("commit", "0" * 40),
            ("dirty", True),
            ("diff_sha256", "x"),
            ("mode", "sweeps"),
        ):
            changed = {**manifest, key: value}
            with pytest.raises(PublishError, match=key):
                check_manifest("main", changed)

    def test_a_run_with_other_settings_is_refused(self) -> None:
        manifest = copy.deepcopy(manifests()["main"])
        manifest["declared"]["office_rate"] = 0.5
        with pytest.raises(PublishError, match="declared settings"):
            check_manifest("main", manifest)

    def test_a_report_that_is_not_the_runs_own_complete_analysis_is_refused(self) -> None:
        manifest = manifests()["main"]
        report = load_report(BENCHMARK, "main")
        check_report("main", manifest, report)
        cases = [
            ({**report, "reanalysis": True}, "own analysis"),
            ({**report, "manifest": {**manifest, "started": "later"}}, "manifest"),
            ({**report, "missing_points": [MAIN]}, "missing"),
        ]
        incomplete = copy.deepcopy(report)
        incomplete["points"][MAIN]["complete"] = False
        cases.append((incomplete, "incomplete"))
        for changed, message in cases:
            with pytest.raises(PublishError, match=message):
                check_report("main", manifest, changed)

    def test_a_sweeps_report_must_read_the_main_run_as_its_reference(self) -> None:
        manifest = manifests()["sweeps"]
        name = SWEEPS[0].name
        points = {p.name: {"complete": True} for p in SWEEPS}
        gaps = {p.name: {"status": "ok", "baseline": baseline_of(p).name} for p in SWEEPS}
        report = {
            "mode": "sweeps",
            "manifest": manifest,
            "reanalysis": False,
            "missing_points": [],
            "points": points,
            "gaps": {"main_reference": "ok", "points": gaps},
        }
        check_report("sweeps", manifest, report)
        no_reference = {
            **report,
            "gaps": {**report["gaps"], "main_reference": "main run not available"},
        }
        with pytest.raises(PublishError, match="reference"):
            check_report("sweeps", manifest, no_reference)
        wrong = copy.deepcopy(report)
        wrong["gaps"]["points"][name]["baseline"] = "belief_structure.two_blocks_of_four"
        with pytest.raises(PublishError, match="baseline"):
            check_report("sweeps", manifest, wrong)

    def test_runs_from_different_code_are_refused(self) -> None:
        recorded = manifests()
        check_shared(recorded)
        with pytest.raises(PublishError, match="commit"):
            check_shared(
                {"main": recorded["main"], "sweeps": {**recorded["sweeps"], "commit": "0" * 40}}
            )


# ---------------------------------------------------------------------------
# The README, read again from the published summaries
# ---------------------------------------------------------------------------


class TestReadmeReadings:
    def test_the_main_table(self, main_rows: dict[tuple[str, str, str], dict[str, str]]) -> None:
        rows = table("| Turnout | 3 | 4 | 5 | P4 | 4 minus 3 |")
        assert [r[0] for r in rows] == ["10%", "50%", "90%"]
        for row, level in zip(rows, FOURS, strict=True):
            means = [
                pct(main_rows[(level, a, "stand_in_fidelity")]["mean"])
                for a in (THREE, FOUR, FIVE, P4)
            ]
            assert row[1:5] == means
            lead = main_rows[(level, "4_minus_3", "stand_in_fidelity")]
            fields = ("mean", "mean_low", "mean_high", "low", "high")
            assert interval(row[5]) == [pct(lead[f]) for f in fields]

    def test_liquid_leads_3_in_the_middle_95_percent_of_cities_at_every_level(
        self, main_rows: dict[tuple[str, str, str], dict[str, str]]
    ) -> None:
        assert all(
            float(main_rows[(lv, "4_minus_3", "stand_in_fidelity")]["low"]) > 0
            for lv in STAND_IN_LEVELS
        )
        assert main_rows[("everyone", FOUR, "stand_in_fidelity")]["mean"] == ""

    def test_the_fallbacks(self, main_rows: dict[tuple[str, str, str], dict[str, str]]) -> None:
        def mean(level: str, name: str) -> str:
            return pct(main_rows[(level, name, "stand_in_fidelity")]["mean"])

        assert mean("0.1", "4_minus_5") == "1.2"
        later = [lv for lv in STAND_IN_LEVELS if float(lv) >= 0.4]
        assert all(
            abs(float(main_rows[(lv, "4_minus_5", "stand_in_fidelity")]["mean"])) <= 1 / 300
            for lv in later
        )
        assert (mean("0.1", "fallback_contribution"), mean("0.9", "fallback_contribution")) == (
            "2.9",
            "0.2",
        )
        assert (mean("0.1", "choosing_with_skips"), mean("0.5", "choosing_with_skips")) == (
            "-1.7",
            "-1.0",
        )

    def test_finding_delegates_from_records(
        self, main_rows: dict[tuple[str, str, str], dict[str, str]]
    ) -> None:
        gaps = [
            pct(main_rows[(lv, "perfect_minus_record_4", "stand_in_fidelity")]["mean"])
            for lv in FOURS
        ]
        assert gaps == ["13.3", "9.9", "6.0"]
        check = [
            pct(main_rows[("0.5", a, m)]["mean"])
            for a in (FOUR, FIVE)
            for m in ("chosen_estimate", "chosen_delivered")
        ]
        assert check == ["75.9", "72.0", "80.3", "70.9"]

    def test_who_gains(self, main_rows: dict[tuple[str, str, str], dict[str, str]]) -> None:
        names = (
            "versus_against_to_matching",
            "versus_matching_to_against",
            "versus_residents_rise",
            "versus_residents_fall",
        )
        assert [pct(main_rows[("0.5", FOUR, n)]["mean"]) for n in names] == [
            "22.3",
            "14.2",
            "70.7",
            "17.3",
        ]
        light = [
            pct(main_rows[("0.5", a, "light_record_stand_in_fidelity")]["mean"])
            for a in (FOUR, THREE)
        ]
        assert light == ["64.0", "60.2"]
        empty = [
            main_rows[("0.5", a, "empty_record_stand_in_fidelity")]["mean"] for a in (FOUR, THREE)
        ]
        assert empty[0] == empty[1] and pct(empty[0]) == "59.8"

    def test_overhead(self, main_rows: dict[tuple[str, str, str], dict[str, str]]) -> None:
        assert [pct(main_rows[(lv, FOUR, "overhead")]["mean"]) for lv in FOURS] == [
            "18.8",
            "29.4",
            "9.3",
        ]
        assert [pct(main_rows[(lv, FIVE, "overhead")]["mean"]) for lv in FOURS] == [
            "4.3",
            "20.4",
            "9.1",
        ]
        assert all(
            float(main_rows[(lv, FOUR, "overhead_looped")]["mean"]) < 0.01 for lv in STAND_IN_LEVELS
        )
        for name in ("representative", THREE):
            assert all(pct(main_rows[(lv, name, "overhead")]["mean"]) == "1.0" for lv in FOURS)

    def test_concentration_and_bundling(
        self, main_rows: dict[tuple[str, str, str], dict[str, str]]
    ) -> None:
        def mean(level: str, name: str, measure: str) -> str:
            return pct(main_rows[(level, name, measure)]["mean"])

        assert [
            mean(lv, FOUR, m)
            for lv in ("0.1", "0.5")
            for m in ("largest_share_mean", "largest_share_worst")
        ] == [
            "14.8",
            "19.1",
            "3.2",
            "4.9",
        ]
        assert mean("0.1", "representative", "largest_share_mean") == "20.0"
        assert mean("0.1", THREE, "largest_share_worst") == "19.5"
        assert (mean("0.1", P4, "largest_share_mean"), mean("0.1", P4, "largest_share_worst")) == (
            "22.4",
            "37.8",
        )
        distinct = [
            f"{float(main_rows[('0.5', a, 'bundling_distinct')]['mean']):.1f}" for a in (FOUR, P4)
        ]
        assert distinct == ["6.6", "5.0"]
        assert (mean("0.5", FOUR, "bundling_top_share"), mean("0.5", P4, "bundling_top_share")) == (
            "24.9",
            "40.8",
        )

    def test_outcomes(self, main_rows: dict[tuple[str, str, str], dict[str, str]]) -> None:
        expected = {
            "direct": ["92.9", "97.7", "99.3"],
            FOUR: ["86.6", "96.6", "99.1"],
            THREE: ["82.9", "88.9", "97.6"],
            "representative": ["81.6", "82.1", "82.4"],
        }
        for name, values in expected.items():
            assert [
                pct(main_rows[(lv, name, "outcome_agreement")]["mean"]) for lv in FOURS
            ] == values, name

    def test_the_sweep_table(
        self, sweep_rows: dict[tuple[str, str, str, str], dict[str, str]]
    ) -> None:
        rows = table("| Point | 4 | Change | 4 minus 3 | Overhead |")
        assert len(rows) == len(SWEEPS)
        for row, sweep in zip(rows, SWEEPS, strict=True):
            own = sweep_rows[(sweep.name, "0.5", FOUR, "stand_in_fidelity")]
            lead = sweep_rows[(sweep.name, "0.5", "4_minus_3", "stand_in_fidelity")]
            overhead = sweep_rows[(sweep.name, "0.5", FOUR, "overhead")]
            assert row[1] == pct(own["own_mean"]), sweep.name
            assert interval(row[2]) == [
                pct(own[f]) for f in ("gap_mean", "gap_mean_low", "gap_mean_high")
            ], sweep.name
            assert row[3].lstrip("+") == pct(lead["own_mean"]), sweep.name
            assert row[4] == pct(overhead["own_mean"]), sweep.name

    def test_liquid_leads_3_at_every_level_of_every_sweep_point(
        self, sweep_rows: dict[tuple[str, str, str, str], dict[str, str]]
    ) -> None:
        smallest = {}
        for contrast in ("4_minus_3", "5_minus_3"):
            rows = [
                sweep_rows[(p.name, lv, contrast, "stand_in_fidelity")]
                for p in SWEEPS
                for lv in STAND_IN_LEVELS
            ]
            assert all(float(r["own_low"]) > 0 for r in rows), contrast
            least = min(rows, key=lambda r: float(r["own_mean"]))
            smallest[contrast] = (pct(least["own_mean"]), least["point"], least["level"])
        assert smallest["4_minus_3"] == ("1.0", "record_length.10_per_topic", "0.1")
        least_5 = smallest["5_minus_3"]
        assert (least_5[0], least_5[2]) == ("0.3", "0.1")

    def test_the_sweep_bullets(
        self, sweep_rows: dict[tuple[str, str, str, str], dict[str, str]]
    ) -> None:
        def own(point: str, level: str, name: str, measure: str) -> str:
            return pct(sweep_rows[(point, level, name, measure)]["own_mean"])

        worst = "largest_share_worst"
        assert own("city_size.200_residents", "0.1", FOUR, worst) == "43.5"
        assert own("city_size.200_residents", "0.1", THREE, worst) == "48.2"
        assert own("city_size.1_000_residents", "0.1", FOUR, worst) == "10.5"
        assert own("willing.a_fifth_of_residents", "0.1", FOUR, worst) == "26.4"
        judging = sweep_rows[("judging.also_by_other_topics", "0.5", FOUR, "bundling_distinct")]
        assert f"{float(judging['own_mean']):.1f}" == "3.8"
        baseline = float(judging["own_mean"]) - float(judging["gap_mean"])
        assert f"{baseline:.1f}" == "6.6"

    def test_where_a_misdirected_vote_goes_barely_matters(
        self, sweep_rows: dict[tuple[str, str, str, str], dict[str, str]]
    ) -> None:
        related, random = (f"router_error.measured_rates_{t}_topic" for t in ("related", "random"))
        for level in STAND_IN_LEVELS:
            a = float(sweep_rows[(related, level, FOUR, "stand_in_fidelity")]["own_mean"])
            b = float(sweep_rows[(random, level, FOUR, "stand_in_fidelity")]["own_mean"])
            assert a != b and abs(a - b) < 1e-4, level
        # The router test's counts, as the README quotes them
        assert (FALSE_DELEGATIONS, FALSE_KEEPS) == (Fraction(4, 235), Fraction(21, 309))
        assert "4 in 235 in the router" in README and "21 in 309 in the test" in README
