"""
Demo 5's model benchmark: the main and sweep runs of the liquid-democracy
model (prompts/demo-5-model.md), packaged so that every summary can be
checked without rerunning the hour of simulation.

  python -m eval.delegation_model publish
      Package the recorded runs (.cache/liquid-model/{main,sweeps}) into
      eval/benchmarks/delegation_model_v1/: every recorded city and both
      reports exactly as the runner wrote them (gzipped), the two run
      manifests, and CSV summaries read from the reports. Refuses a run that
      is not from the run commit, clean, complete and analysed on its own
      code.
  python -m eval.delegation_model rebuild
      Rewrite the summaries and metadata.json from the published reports.
  python -m eval.delegation_model verify
      Check every published hash and both runs' provenance. Where the sweeps
      report is present, rebuild the summaries; where the city records are,
      re-read both reports from them with the current runner. Any difference
      from the published files is an error.

What is committed and what stays local. The city records (about 17 MB
gzipped) and the sweeps report (about 4.5 MB gzipped: every measure of every
arrangement at every level of 20 points) are kept out of the repository: the
benchmark's .gitignore excludes them and metadata.json keeps their hashes.
The main run's report is small and committed, so main.csv can always be
rebuilt. `publish` from the recorded runs regenerates the local files byte
for byte.

Nothing here simulates a city or changes a reading: the summaries are the
reports' own numbers, flattened to CSV. The sweeps CSV keeps what the sweeps
are read on (the headline arrangements on five measures, and every declared
difference on stand-in fidelity); the sweeps report keeps everything.
Build plan: prompts/demo-5-model-build.md, slice 5.
"""

from __future__ import annotations

import argparse
import gzip
import json
import sys
import tempfile
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Any, Final

from delegation.comparison.runner import _dumps
from delegation.model import runner
from delegation.model.scenarios import DIAL, MAIN, SWEEPS, baseline_of, level_label, point

from .delegation_frontier import _csv, _gzip, _num, _sha256

ROOT: Final = Path(__file__).resolve().parents[1]
BENCHMARK_ID: Final = "delegation_model_v1"
DEFAULT_RUNS: Final = ROOT / ".cache" / "liquid-model"
DEFAULT_OUT: Final = ROOT / "eval" / "benchmarks" / BENCHMARK_ID
# The commit both runs were made from (slice 4, the runner)
RUN_COMMIT: Final = "d823f3b34dfcd0b9f73f4a4cec94b06d4954609a"
MODES: Final = ("main", "sweeps")

# Recorded inputs, copied from the runs
CITIES: Final = {mode: f"{mode}_cities.jsonl.gz" for mode in MODES}
REPORTS: Final = {mode: f"{mode}_report.json.gz" for mode in MODES}
MANIFEST: Final = "manifest.json"
# Kept out of the repository (see the module docstring)
LOCAL: Final = (*CITIES.values(), REPORTS["sweeps"])
# Derived from the reports
SUMMARIES: Final = ("points.csv", "main.csv", "sweeps.csv")
METADATA: Final = "metadata.json"
SOURCE: Final = "eval/delegation_model.py"

# One summary over cities (measures.Spread), in its field order
SPREAD: Final = ("cities", "not_applicable", "mean", "mean_low", "mean_high", "low", "high")
# What the sweeps are read on (card, "Sweeps"): the headline arrangements
# (3, 4, 5 and the perfect-information choices) on these measures, where
# the arrangement has them, and every declared difference on stand-in
# fidelity. The sweeps report keeps every other measure
SWEEP_ARRANGEMENTS: Final = runner.HEADLINE
SWEEP_MEASURES: Final = (
    "stand_in_fidelity",
    "outcome_agreement",
    "overhead",
    "largest_share_worst",
    "bundling_distinct",
)
SWEEP_CONTRAST_MEASURES: Final = ("stand_in_fidelity",)
SECTIONS: Final = ("arrangements", "contrasts")


class PublishError(ValueError):
    """A run, or a published file, that cannot be published or verified as is."""


# ---------------------------------------------------------------------------
# Reading the recorded runs
# ---------------------------------------------------------------------------


def _read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def _normal(value: Any) -> Any:
    """A value as it reads back from the runner's JSON (tuples as lists, NaN as null)."""
    return json.loads(_dumps(value))


def _city_lines(run: Path) -> list[bytes]:
    """
    Every recorded city of a run as its exact recorded bytes, in (point,
    position) order. Each file is one line of compact JSON as the runner
    wrote it, so a line can be put back as the file it came from.
    """
    lines: list[tuple[tuple[str, int], bytes]] = []
    for path in (run / runner.CITIES).glob("*/*.json"):
        data = path.read_bytes()
        if b"\n" in data or b"\r" in data:
            raise PublishError(f"{path} is not one line of JSON")
        row = json.loads(data)
        if path != runner.city_path(run, row["point"], int(row["position"])):
            raise PublishError(f"{path} does not hold the city its name says")
        lines.append(((row["point"], int(row["position"])), data))
    return [data for _, data in sorted(lines)]


def check_manifest(mode: str, manifest: Mapping[str, Any]) -> None:
    """A run is publishable only from the run commit, clean, with the declared settings."""
    expected = {
        "mode": mode,
        "commit": RUN_COMMIT,
        "dirty": False,
        "diff_sha256": None,
        "runner_version": runner.RUNNER_VERSION,
    }
    for key, value in expected.items():
        if manifest.get(key) != value:
            raise PublishError(f"the {mode} run has {key} {manifest.get(key)!r}, not {value!r}")
    if manifest.get("declared") != _normal(runner.declared()):
        raise PublishError(f"the {mode} run was not made with the declared settings")


def check_report(mode: str, manifest: Mapping[str, Any], report: Mapping[str, Any]) -> None:
    """The run's own analysis of every declared point, complete."""
    if report.get("manifest") != manifest:
        raise PublishError(f"the {mode} report was not written for this run's manifest")
    if report.get("mode") != mode or report.get("reanalysis") is not False:
        raise PublishError(f"the {mode} report is not the run's own analysis")
    if report.get("missing_points"):
        raise PublishError(f"the {mode} run is missing {report['missing_points']}")
    incomplete = [key for key, entry in report["points"].items() if not entry.get("complete")]
    if incomplete:
        raise PublishError(f"the {mode} run has incomplete points: {incomplete}")
    declared = [MAIN] if mode == "main" else [p.name for p in SWEEPS]
    if list(report["points"]) != declared:
        raise PublishError(f"the {mode} report does not hold exactly the declared points")
    if mode == "sweeps":
        gaps = report.get("gaps", {})
        if gaps.get("main_reference") != "ok":
            raise PublishError("the sweeps report did not read the main run as its reference")
        if list(gaps.get("points", {})) != declared:
            raise PublishError("the sweeps report does not compare every point with its baseline")
        for name, gap in gaps["points"].items():
            if gap.get("status") != "ok" or gap.get("baseline") != baseline_of(point(name)).name:
                raise PublishError(f"{name} is not compared with its declared baseline")


def check_rows(mode: str, rows: Sequence[Mapping[str, Any]]) -> None:
    """Exactly the declared cities of the run, each with its declared settings."""
    try:
        declared = runner.validate([dict(row) for row in rows], mode)
    except ValueError as error:
        raise PublishError(str(error)) from error
    if len(rows) != len(declared):
        raise PublishError(f"the {mode} run has {len(rows)} of {len(declared)} declared cities")


def check_shared(manifests: Mapping[str, Mapping[str, Any]]) -> None:
    """Both runs from the same code, data, settings and environment."""
    shared = (
        "commit",
        "dirty",
        "diff_sha256",
        "beliefs_sha256",
        "declared",
        "python",
        "numpy",
        "scipy",
    )
    for key in shared:
        if manifests["main"].get(key) != manifests["sweeps"].get(key):
            raise PublishError(f"the main and sweep runs differ in {key}")


def publish(runs: Path, out: Path) -> list[Path]:
    """Copy the runs into `out`, then build the summaries and metadata."""
    manifests: dict[str, Any] = {}
    staged: dict[str, bytes] = {}
    for mode in MODES:
        run = runs / mode
        manifest = _read_json(run / runner.MANIFEST)
        report_bytes = (run / "report.json").read_bytes()
        lines = _city_lines(run)
        check_manifest(mode, manifest)
        check_report(mode, manifest, json.loads(report_bytes))
        check_rows(mode, [json.loads(line) for line in lines])
        manifests[mode] = manifest
        staged[CITIES[mode]] = _gzip(b"".join(line + b"\n" for line in lines))
        staged[REPORTS[mode]] = _gzip(report_bytes)
    check_shared(manifests)
    out.mkdir(parents=True, exist_ok=True)
    for name, data in staged.items():
        (out / name).write_bytes(data)
    (out / MANIFEST).write_bytes((_dumps(manifests, indent=2) + "\n").encode("utf-8"))
    return [out / name for name in staged] + [out / MANIFEST] + rebuild(out)


# ---------------------------------------------------------------------------
# The published files
# ---------------------------------------------------------------------------


def load_cities(directory: Path, mode: str) -> list[dict[str, Any]]:
    data = gzip.decompress((directory / CITIES[mode]).read_bytes())
    return [json.loads(line) for line in data.splitlines()]


def load_report(directory: Path, mode: str) -> dict[str, Any]:
    report: dict[str, Any] = json.loads(gzip.decompress((directory / REPORTS[mode]).read_bytes()))
    return report


def has_cities(directory: Path) -> bool:
    """Whether both runs' city records are present (they are not committed)."""
    return all((directory / CITIES[mode]).exists() for mode in MODES)


def has_reports(directory: Path) -> bool:
    """Whether both reports are present (the sweeps report is not committed)."""
    return all((directory / REPORTS[mode]).exists() for mode in MODES)


def _spread(summary: Mapping[str, Any] | None) -> list[str]:
    if summary is None:
        return [""] * len(SPREAD)
    return [_num(summary[field]) for field in SPREAD]


def _labels() -> list[str]:
    return [level_label(level) for level in DIAL]


def points_csv(main: Mapping[str, Any], sweeps: Mapping[str, Any]) -> bytes:
    """Every point: what it changes, its baseline and its cities."""
    rows = []
    entries = {MAIN: main["points"][MAIN], **sweeps["points"]}
    for name, entry in entries.items():
        p = point(name)
        gap = sweeps["gaps"]["points"].get(name)
        rows.append(
            [
                name,
                p.family,
                p.label,
                "" if name == MAIN else baseline_of(p).name,
                _num(entry["cities"]),
                _num(entry["expected_cities"]),
                _num(entry["complete"]),
                "" if gap is None else _num(gap["cities"]),
            ]
        )
    header = [
        "point",
        "family",
        "label",
        "baseline",
        "cities",
        "expected_cities",
        "complete",
        "paired_cities",
    ]
    return _csv(header, rows)


def main_csv(main: Mapping[str, Any]) -> bytes:
    """Every summary of the main run: each measure of each arrangement, and each declared difference."""
    rows = []
    levels = main["points"][MAIN]["levels"]
    for label in _labels():
        for section in SECTIONS:
            for name, measures in levels[label][section].items():
                for measure, summary in measures.items():
                    rows.append([label, section, name, measure, *_spread(summary)])
    return _csv(["level", "section", "name", "measure", *SPREAD], rows)


def _sweep_keys(section: str, own: Mapping[str, Any]) -> list[tuple[str, str]]:
    """The (name, measure) pairs the sweeps are read on, in declared order."""
    if section == "arrangements":
        return [
            (name, measure)
            for name in SWEEP_ARRANGEMENTS
            for measure in SWEEP_MEASURES
            if measure in own[name]
        ]
    return [(name, measure) for name in runner.CONTRASTS for measure in SWEEP_CONTRAST_MEASURES]


def sweeps_csv(sweeps: Mapping[str, Any]) -> bytes:
    """
    Each sweep point's own summaries and its paired gap to its baseline
    (point minus baseline, city by city at the same positions), on what the
    sweeps are read on.
    """
    rows = []
    for name, entry in sweeps["points"].items():
        gap_levels = sweeps["gaps"]["points"][name]["levels"]
        for label in _labels():
            for section in SECTIONS:
                own = entry["levels"][label][section]
                gap = gap_levels[label][section]
                for arrangement, measure in _sweep_keys(section, own):
                    rows.append(
                        [
                            name,
                            label,
                            section,
                            arrangement,
                            measure,
                            *_spread(own[arrangement][measure]),
                            *_spread(gap[arrangement][measure]),
                        ]
                    )
    header = [
        "point",
        "level",
        "section",
        "name",
        "measure",
        *(f"own_{field}" for field in SPREAD),
        *(f"gap_{field}" for field in SPREAD),
    ]
    return _csv(header, rows)


def summaries(directory: Path) -> dict[str, bytes]:
    """Every summary CSV, from the published reports alone."""
    main, sweeps = load_report(directory, "main"), load_report(directory, "sweeps")
    return {
        "points.csv": points_csv(main, sweeps),
        "main.csv": main_csv(main),
        "sweeps.csv": sweeps_csv(sweeps),
    }


def _source_sha256() -> str:
    return _sha256((ROOT / SOURCE).read_bytes().replace(b"\r\n", b"\n"))


def metadata(directory: Path, built: Mapping[str, bytes]) -> bytes:
    """Provenance: the runs, their environment, and every file's hash."""
    manifests = _read_json(directory / MANIFEST)
    main = manifests["main"]
    recorded = [*CITIES.values(), *REPORTS.values(), MANIFEST]
    outputs = {name: _sha256((directory / name).read_bytes()) for name in recorded}
    outputs.update({name: _sha256(data) for name, data in built.items()})
    sweeps = load_report(directory, "sweeps")["points"]
    value = {
        "benchmark_id": BENCHMARK_ID,
        "generator": "python -m eval.delegation_model publish",
        "run_commit": RUN_COMMIT,
        "runner_version": main["runner_version"],
        "beliefs_sha256": main["beliefs_sha256"],
        "environment": {k: main[k] for k in ("python", "numpy", "scipy")},
        "runs": {
            "main": {
                "points": 1,
                "cities": load_report(directory, "main")["points"][MAIN]["cities"],
            },
            "sweeps": {"points": len(sweeps), "cities": sum(p["cities"] for p in sweeps.values())},
        },
        "levels": _labels(),
        "local_files": list(LOCAL),
        "participant_data": False,
        "inference_provider_calls": 0,
        "source_sha256_lf_normalized": {SOURCE: _source_sha256()},
        "outputs": dict(sorted(outputs.items())),
    }
    return (_dumps(value, indent=2, sort_keys=True) + "\n").encode("utf-8")


def build(directory: Path) -> dict[str, bytes]:
    if not (has_cities(directory) and has_reports(directory)):
        raise PublishError(
            f"the local files are not all in {directory}: regenerate them with publish from the recorded runs"
        )
    built = summaries(directory)
    built[METADATA] = metadata(directory, built)
    return built


def rebuild(directory: Path) -> list[Path]:
    """Rewrite the summaries and metadata.json from the published files."""
    paths = []
    for name, data in build(directory).items():
        path = directory / name
        path.write_bytes(data)
        paths.append(path)
    return paths


# ---------------------------------------------------------------------------
# Verification
# ---------------------------------------------------------------------------


def _unpack(directory: Path, mode: str, run: Path) -> None:
    """The published cities of one run, back in the runner's directory layout."""
    manifest = _read_json(directory / MANIFEST)[mode]
    run.mkdir(parents=True)
    (run / runner.MANIFEST).write_text(_dumps(manifest, indent=2) + "\n", encoding="utf-8")
    for line in gzip.decompress((directory / CITIES[mode]).read_bytes()).splitlines():
        row = json.loads(line)
        path = runner.city_path(run, row["point"], int(row["position"]))
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(line)


def reanalyse(directory: Path) -> list[str]:
    """
    Re-read both reports from the published cities with the current runner.
    Returns the report sections that differ from the published reports
    (empty when every summary is reproduced exactly).
    """
    differences = []
    with tempfile.TemporaryDirectory() as scratch:
        base = Path(scratch)
        for mode in MODES:
            _unpack(directory, mode, base / mode)
        for mode in MODES:
            fresh = runner.analyse(base / mode, mode, main_out=base / "main", allow_reanalysis=True)
            published = load_report(directory, mode)
            for section in ("points", "missing_points", "gaps"):
                if section in published or section in fresh:
                    if _normal(fresh.get(section)) != published.get(section):
                        differences.append(f"{mode}: {section}")
    return differences


def verify(directory: Path, *, analyse: bool = True) -> list[str]:
    """
    Every problem with a published benchmark directory; empty when it holds.

    Without the local files it checks every committed file's hash and both
    runs' provenance. With the sweeps report it also checks that report and
    rebuilds the summaries; with the city records as well it checks every
    city and, with `analyse`, re-reads both reports from them.
    """
    problems = []
    recorded = _read_json(directory / METADATA)["outputs"]
    for name, digest in recorded.items():
        path = directory / name
        if not path.exists():
            if name not in LOCAL:
                problems.append(f"{name} is missing")
        elif _sha256(path.read_bytes()) != digest:
            problems.append(f"{name} does not match its recorded hash")
    manifests = _read_json(directory / MANIFEST)
    cities = has_cities(directory)
    try:
        check_shared(manifests)
        for mode in MODES:
            check_manifest(mode, manifests[mode])
            if (directory / REPORTS[mode]).exists():
                check_report(mode, manifests[mode], load_report(directory, mode))
            if cities:
                check_rows(mode, load_cities(directory, mode))
    except PublishError as error:
        problems.append(str(error))
    if not (cities and has_reports(directory)):
        return problems
    for name, data in build(directory).items():
        if (directory / name).read_bytes() != data:
            problems.append(f"{name} does not rebuild byte for byte")
    if analyse:
        problems.extend(f"reanalysis differs in {section}" for section in reanalyse(directory))
    return problems


def main(argv: Sequence[str] | None = None) -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    sub = parser.add_subparsers(dest="command", required=True)
    cmd = sub.add_parser("publish")
    cmd.add_argument("--runs", type=Path, default=DEFAULT_RUNS)
    cmd.add_argument("--out", type=Path, default=DEFAULT_OUT)
    for name in ("rebuild", "verify"):
        sub.add_parser(name).add_argument("directory", type=Path, nargs="?", default=DEFAULT_OUT)
    args = parser.parse_args(argv)
    try:
        if args.command == "publish":
            for path in publish(args.runs, args.out):
                print(f"wrote {path}")
        elif args.command == "rebuild":
            for path in rebuild(args.directory):
                print(f"wrote {path}")
        else:
            problems = verify(args.directory)
            for problem in problems:
                print(problem)
            if problems:
                sys.exit(1)
            if has_cities(args.directory) and has_reports(args.directory):
                print("every hash holds, the summaries rebuild, and both reports are reproduced")
            else:
                print(
                    "every committed hash holds and both runs are the recorded runs. The local files are "
                    "not all here, so the summaries and reports were not re-derived; regenerate them with "
                    "publish from the recorded runs to check those too."
                )
    except PublishError as error:
        sys.exit(str(error))


if __name__ == "__main__":
    main()
