"""
Demo 5's model, the ladder: the personal proxy beside representative
democracy with direct voting, liquid democracy and the perfect-information
choice (`delegation.model.ladder`; model card, Revisions 11 and 12), packaged
so every summary can be checked without rerunning it. Two runs, each its own
benchmark directory:

  ladder         eval/benchmarks/delegation_model_proxy_v1: the main run's
                 200 cities and the three belief-structure points
  ladder_record  eval/benchmarks/delegation_model_proxy_record_v1: the
                 record-length points and the judging point, with the main
                 run's first 48 cities repeated as their baseline

  python -m eval.delegation_model_proxy publish [--mode ladder_record]
      Package the recorded run (.cache/liquid-model/<mode>) into its
      benchmark directory: every recorded city and the report exactly as
      the runner wrote them (gzipped), the run manifest, and CSV summaries
      read from the report. Refuses a run that is not from the run commit,
      clean, complete and analysed on its own code.
  python -m eval.delegation_model_proxy rebuild [--mode ladder_record]
      Rewrite the summaries and metadata.json from the published report.
  python -m eval.delegation_model_proxy verify [--mode ladder_record]
      Check every published hash and the run's provenance; where the city
      records are present, rebuild the summaries and re-read the report from
      them with the current code; where the model benchmark's own city
      records are present too (eval/benchmarks/delegation_model_v1), check
      that every result both runs record is the same, city by city; for the
      record run, where the ladder's city records are present, check that
      its repeat of the main run's first 48 cities is the ladder's exactly.

What is committed and what stays local. The city records (about 4 MB
gzipped) and the report (about 0.7 MB gzipped: every measure of every
arrangement and difference at every level of the four points) stay local:
the benchmark's .gitignore excludes them and metadata.json keeps their
hashes. `publish` from the recorded run regenerates them byte for byte.

The ladder's 3, 4 and per-topic perfect-information choice are the model
run's exactly (the code is deterministic and the runs share cities), which
the check against the model benchmark's records confirms; the story build
also checks the two benchmarks' summaries of them agree.
"""

from __future__ import annotations

import argparse
import gzip
import json
import sys
import tempfile
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Final

from delegation.comparison.runner import _dumps
from delegation.model import ladder, runner
from delegation.model.arrangements import LADDER
from delegation.model.scenarios import MAIN, baseline_of, level_label, point

from . import delegation_model as model_benchmark
from .delegation_frontier import _csv, _gzip, _num, _sha256
from .delegation_model import (
    SECTIONS,
    SPREAD,
    SWEEP_MEASURES,
    PublishError,
    _city_lines,
    _labels,
    _normal,
    _read_json,
    _spread,
    main_csv,
)

ROOT: Final = Path(__file__).resolve().parents[1]
BENCHMARK_ID: Final = "delegation_model_proxy_v1"
RECORD_BENCHMARK_ID: Final = "delegation_model_proxy_record_v1"
DEFAULT_RUN: Final = ROOT / ".cache" / "liquid-model" / ladder.MODE
DEFAULT_OUT: Final = ROOT / "eval" / "benchmarks" / BENCHMARK_ID
RECORD_DEFAULT_OUT: Final = ROOT / "eval" / "benchmarks" / RECORD_BENCHMARK_ID
# The commit each run was made from. None until the run is made from a
# commit: a development run (uncommitted code) is publishable only with
# `development`, which metadata.json records
RUN_COMMIT: Final[str | None] = "f5284227de65e37ef60d40d9bf6d7ce48acaac8f"
RECORD_RUN_COMMIT: Final[str | None] = "23c098d444338b7db6ed668388058bfaa53bf3ba"


@dataclass(frozen=True)
class Benchmark:
    """One of the ladder's runs, as published."""

    mode: str
    benchmark_id: str
    run_commit: str | None
    default_run: Path
    default_out: Path


BENCHMARKS: Final = {
    ladder.MODE: Benchmark(ladder.MODE, BENCHMARK_ID, RUN_COMMIT, DEFAULT_RUN, DEFAULT_OUT),
    ladder.RECORD_MODE: Benchmark(
        ladder.RECORD_MODE,
        RECORD_BENCHMARK_ID,
        RECORD_RUN_COMMIT,
        ROOT / ".cache" / "liquid-model" / ladder.RECORD_MODE,
        RECORD_DEFAULT_OUT,
    ),
}


def benchmark_of(manifest: Mapping[str, Any]) -> Benchmark:
    """The benchmark a run's manifest belongs to, by its mode."""
    mode = manifest.get("mode")
    if mode not in BENCHMARKS:
        raise PublishError(f"{mode!r} is not one of the ladder's runs")
    return BENCHMARKS[str(mode)]

# Recorded inputs, copied from the run
CITIES: Final = "cities.jsonl.gz"
REPORT: Final = "report.json.gz"
MANIFEST: Final = "manifest.json"
# Kept out of the repository (see the module docstring)
LOCAL: Final = (CITIES, REPORT)
# Derived from the report
SUMMARIES: Final = ("points.csv", "main.csv", "sweeps.csv")
METADATA: Final = "metadata.json"
SOURCE: Final = "eval/delegation_model_proxy.py"

# What the belief-structure points are read on: the ladder's arrangements on
# the model's sweep measures, and every declared difference on stand-in
# fidelity. The report keeps every other measure
SWEEP_ARRANGEMENTS: Final = LADDER
SWEEP_CONTRAST_MEASURES: Final = ("stand_in_fidelity",)


# ---------------------------------------------------------------------------
# Checking the recorded run
# ---------------------------------------------------------------------------


def check_manifest(manifest: Mapping[str, Any], *, development: bool = False) -> None:
    """
    A run is publishable only from its run commit, clean, with the declared
    settings; a development run from any commit, with uncommitted changes.
    """
    spec = benchmark_of(manifest)
    expected: dict[str, Any] = {"ladder_version": ladder.LADDER_VERSION}
    if not development:
        if spec.run_commit is None:
            raise PublishError(
                f"no run commit is recorded yet for {spec.mode}: publish a development run, "
                "or record the run commit"
            )
        expected.update({"commit": spec.run_commit, "dirty": False, "diff_sha256": None})
    for key, value in expected.items():
        if manifest.get(key) != value:
            raise PublishError(f"the {spec.mode} run has {key} {manifest.get(key)!r}, not {value!r}")
    if manifest.get("declared") != _normal(ladder.declared(spec.mode)):
        raise PublishError(f"the {spec.mode} run was not made with the declared settings")


def check_report(manifest: Mapping[str, Any], report: Mapping[str, Any]) -> None:
    """The run's own analysis of every declared point, complete, with every baseline."""
    if report.get("manifest") != manifest:
        raise PublishError("the report was not written for this run's manifest")
    spec = benchmark_of(manifest)
    if report.get("mode") != spec.mode or report.get("reanalysis") is not False:
        raise PublishError("the report is not the run's own analysis")
    if report.get("missing_points"):
        raise PublishError(f"the run is missing {report['missing_points']}")
    declared = [p.name for p in ladder.points_of(spec.mode)]
    if list(report["points"]) != declared:
        raise PublishError("the report does not hold exactly the declared points")
    incomplete = [key for key, entry in report["points"].items() if not entry.get("complete")]
    if incomplete:
        raise PublishError(f"the run has incomplete points: {incomplete}")
    gaps = report.get("gaps", {}).get("points", {})
    if list(gaps) != declared[1:]:
        raise PublishError("the report does not compare every sweep point with its baseline")
    for name, gap in gaps.items():
        if gap.get("status") != "ok" or gap.get("baseline") != baseline_of(point(name)).name:
            raise PublishError(f"{name} is not compared with its declared baseline")


def check_rows(rows: Sequence[Mapping[str, Any]], mode: str = ladder.MODE) -> None:
    """Exactly the declared cities of a `mode` run, each with its declared settings."""
    try:
        declared = ladder.validate([dict(row) for row in rows], mode)
    except ValueError as error:
        raise PublishError(str(error)) from error
    if len(rows) != len(declared):
        raise PublishError(f"the run has {len(rows)} of {len(declared)} declared cities")


def check_against_model(
    rows: Sequence[Mapping[str, Any]], model_rows: Sequence[Mapping[str, Any]]
) -> list[str]:
    """
    Every result the ladder shares with the model run (`ladder.SHARED`), city
    by city at every level, against the model benchmark's records. Returns
    the differences; a ladder city the model run did not record is one.
    """
    recorded = {(row["point"], int(row["position"])): row for row in model_rows}
    problems = []
    for row in rows:
        key = (row["point"], int(row["position"]))
        theirs = recorded.get(key)
        if theirs is None:
            problems.append(f"{key} is not in the model run's records")
            continue
        for label, level in row["levels"].items():
            other = theirs["levels"][label]
            if level["seed"] != other["seed"]:
                problems.append(f"{key} at {label} has another seed")
            for name in ladder.SHARED:
                if level["measures"][name] != other["measures"][name]:
                    problems.append(f"{key} at {label}: {name} differs")
    return problems


def check_against_ladder(
    rows: Sequence[Mapping[str, Any]], ladder_rows: Sequence[Mapping[str, Any]]
) -> list[str]:
    """
    The record run's repeat of the main run's first cities against the
    ladder's own records: every result, city by city at every level. Returns
    the differences.
    """
    recorded = {int(row["position"]): row for row in ladder_rows if row["point"] == MAIN}
    problems = []
    for row in rows:
        if row["point"] != MAIN:
            continue
        theirs = recorded.get(int(row["position"]))
        if theirs is None:
            problems.append(f"main position {row['position']} is not in the ladder's records")
        elif row["levels"] != theirs["levels"]:
            problems.append(f"main position {row['position']} differs from the ladder's record")
    return problems


def ladder_rows(ladder_directory: Path) -> list[dict[str, Any]] | None:
    """The ladder benchmark's city records, if they are present (they are local)."""
    if not has_cities(ladder_directory):
        return None
    return load_cities(ladder_directory)


def model_rows(model_directory: Path) -> list[dict[str, Any]] | None:
    """The model benchmark's city records, if they are present (they are local)."""
    if not model_benchmark.has_cities(model_directory):
        return None
    return [
        row
        for mode in model_benchmark.MODES
        for row in model_benchmark.load_cities(model_directory, mode)
    ]


def publish(
    run: Path,
    out: Path | None = None,
    *,
    development: bool = False,
    model_directory: Path = model_benchmark.DEFAULT_OUT,
    ladder_directory: Path = DEFAULT_OUT,
) -> list[Path]:
    """Copy the run into `out` (its benchmark's directory by default), then build the summaries and metadata."""
    manifest = _read_json(run / runner.MANIFEST)
    spec = benchmark_of(manifest)
    out = out or spec.default_out
    report_bytes = (run / "report.json").read_bytes()
    lines = _city_lines(run)
    rows = [json.loads(line) for line in lines]
    check_manifest(manifest, development=development)
    check_report(manifest, json.loads(report_bytes))
    check_rows(rows, spec.mode)
    theirs = model_rows(model_directory)
    if theirs is not None:
        problems = check_against_model(rows, theirs)
        if problems:
            raise PublishError("the shared results differ from the model run: " + "; ".join(problems[:5]))
    if spec.mode == ladder.RECORD_MODE:
        ours = ladder_rows(ladder_directory)
        if ours is not None:
            problems = check_against_ladder(rows, ours)
            if problems:
                raise PublishError("the repeated main cities differ from the ladder: " + "; ".join(problems[:5]))
    out.mkdir(parents=True, exist_ok=True)
    (out / CITIES).write_bytes(_gzip(b"".join(line + b"\n" for line in lines)))
    (out / REPORT).write_bytes(_gzip(report_bytes))
    (out / MANIFEST).write_bytes((_dumps(manifest, indent=2) + "\n").encode("utf-8"))
    return [out / CITIES, out / REPORT, out / MANIFEST, *rebuild(out, development=development)]


# ---------------------------------------------------------------------------
# The published files
# ---------------------------------------------------------------------------


def load_cities(directory: Path) -> list[dict[str, Any]]:
    data = gzip.decompress((directory / CITIES).read_bytes())
    return [json.loads(line) for line in data.splitlines()]


def load_report(directory: Path) -> dict[str, Any]:
    report: dict[str, Any] = json.loads(gzip.decompress((directory / REPORT).read_bytes()))
    return report


def has_cities(directory: Path) -> bool:
    """Whether the city records are present (they are not committed)."""
    return (directory / CITIES).exists()


def has_report(directory: Path) -> bool:
    """Whether the report is present (it is not committed)."""
    return (directory / REPORT).exists()


def points_csv(report: Mapping[str, Any]) -> bytes:
    """Every point: what it changes, its baseline and its cities."""
    rows = []
    for name, entry in report["points"].items():
        p = point(name)
        gap = report["gaps"]["points"].get(name)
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


def _sweep_keys(section: str, own: Mapping[str, Any]) -> list[tuple[str, str]]:
    """The (name, measure) pairs the sweep points are read on, in declared order."""
    if section == "arrangements":
        return [
            (name, measure)
            for name in SWEEP_ARRANGEMENTS
            for measure in SWEEP_MEASURES
            if measure in own[name]
        ]
    return [(name, measure) for name in ladder.CONTRASTS for measure in SWEEP_CONTRAST_MEASURES]


def sweeps_csv(report: Mapping[str, Any]) -> bytes:
    """
    Each belief-structure point's own summaries and its paired gap to its
    baseline (point minus baseline, city by city at the same positions), on
    what the sweep points are read on.
    """
    rows = []
    for name, gap_entry in report["gaps"]["points"].items():
        levels = report["points"][name]["levels"]
        for label in _labels():
            for section in SECTIONS:
                own = levels[label][section]
                gap = gap_entry["levels"][label][section]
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
    """Every summary CSV, from the published report alone."""
    report = load_report(directory)
    return {
        "points.csv": points_csv(report),
        "main.csv": main_csv(report),
        "sweeps.csv": sweeps_csv(report),
    }


def _source_sha256() -> str:
    return _sha256((ROOT / SOURCE).read_bytes().replace(b"\r\n", b"\n"))


def metadata(directory: Path, built: Mapping[str, bytes], *, development: bool) -> bytes:
    """Provenance: the run, its environment, and every file's hash."""
    manifest = _read_json(directory / MANIFEST)
    spec = benchmark_of(manifest)
    report = load_report(directory)
    outputs = {name: _sha256((directory / name).read_bytes()) for name in (CITIES, REPORT, MANIFEST)}
    outputs.update({name: _sha256(data) for name, data in built.items()})
    generator = "python -m eval.delegation_model_proxy publish"
    if spec.mode != ladder.MODE:
        generator += f" --mode {spec.mode}"
    value: dict[str, Any] = {
        "benchmark_id": spec.benchmark_id,
        "generator": generator,
        "run_commit": manifest["commit"],
        # A development run: made from uncommitted code, not yet from a commit
        "development": development,
        "ladder_version": manifest["ladder_version"],
        "beliefs_sha256": manifest["beliefs_sha256"],
        "environment": {k: manifest[k] for k in ("python", "numpy", "scipy")},
        "runs": {
            "points": len(report["points"]),
            "cities": sum(p["cities"] for p in report["points"].values()),
        },
        "levels": _labels(),
        "shared_with": "eval/benchmarks/delegation_model_v1",
        "shared_results": list(ladder.SHARED),
        "local_files": list(LOCAL),
        "participant_data": False,
        "inference_provider_calls": 0,
        "source_sha256_lf_normalized": {SOURCE: _source_sha256()},
        "outputs": dict(sorted(outputs.items())),
    }
    if spec.mode == ladder.RECORD_MODE:
        # The run repeats the main run's first cities as its own baseline
        value["baseline"] = {
            "point": MAIN,
            "positions": ladder.positions(point(MAIN), spec.mode),
            "same_as": f"eval/benchmarks/{BENCHMARK_ID}",
        }
    return (_dumps(value, indent=2, sort_keys=True) + "\n").encode("utf-8")


def _is_development(directory: Path) -> bool:
    path = directory / METADATA
    return bool(path.exists() and _read_json(path).get("development"))


def build(directory: Path, *, development: bool | None = None) -> dict[str, bytes]:
    if not (has_cities(directory) and has_report(directory)):
        raise PublishError(
            f"the local files are not all in {directory}: regenerate them with publish from the recorded run"
        )
    if development is None:
        development = _is_development(directory)
    built = summaries(directory)
    built[METADATA] = metadata(directory, built, development=development)
    return built


def rebuild(directory: Path, *, development: bool | None = None) -> list[Path]:
    """Rewrite the summaries and metadata.json from the published files."""
    paths = []
    for name, data in build(directory, development=development).items():
        path = directory / name
        path.write_bytes(data)
        paths.append(path)
    return paths


# ---------------------------------------------------------------------------
# Verification
# ---------------------------------------------------------------------------


def reanalyse(directory: Path) -> list[str]:
    """
    Re-read the report from the published cities with the current code.
    Returns the report sections that differ from the published report.
    """
    differences = []
    with tempfile.TemporaryDirectory() as scratch:
        run = Path(scratch) / ladder.MODE
        run.mkdir(parents=True)
        manifest = _read_json(directory / MANIFEST)
        (run / runner.MANIFEST).write_text(_dumps(manifest, indent=2) + "\n", encoding="utf-8")
        for line in gzip.decompress((directory / CITIES).read_bytes()).splitlines():
            row = json.loads(line)
            path = runner.city_path(run, row["point"], int(row["position"]))
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(line)
        fresh = ladder.analyse(run, allow_reanalysis=True)
        published = load_report(directory)
        for section in ("points", "missing_points", "gaps"):
            if _normal(fresh.get(section)) != published.get(section):
                differences.append(section)
    return differences


def verify(
    directory: Path,
    *,
    analyse: bool = True,
    model_directory: Path = model_benchmark.DEFAULT_OUT,
    ladder_directory: Path = DEFAULT_OUT,
) -> list[str]:
    """
    Every problem with the published benchmark directory; empty when it
    holds. Without the local files it checks every committed file's hash and
    the run's provenance. With the report it also checks the report; with
    the city records as well it checks every city, rebuilds the summaries
    and, with `analyse`, re-reads the report; with the model benchmark's
    city records too, it checks every shared result against the model run;
    for the record run, with the ladder's city records, it checks the
    repeated main cities against the ladder's.
    """
    problems = []
    meta = _read_json(directory / METADATA)
    for name, digest in meta["outputs"].items():
        path = directory / name
        if not path.exists():
            if name not in LOCAL:
                problems.append(f"{name} is missing")
        elif _sha256(path.read_bytes()) != digest:
            problems.append(f"{name} does not match its recorded hash")
    manifest = _read_json(directory / MANIFEST)
    spec = BENCHMARKS.get(str(manifest.get("mode")))
    if spec is None:
        return [*problems, f"{manifest.get('mode')!r} is not one of the ladder's runs"]
    try:
        if meta.get("benchmark_id") != spec.benchmark_id:
            raise PublishError(f"metadata.json is not the {spec.mode} run's")
        check_manifest(manifest, development=bool(meta.get("development")))
        if has_report(directory):
            check_report(manifest, load_report(directory))
        if has_cities(directory):
            check_rows(load_cities(directory), spec.mode)
    except PublishError as error:
        problems.append(str(error))
    if not (has_cities(directory) and has_report(directory)):
        return problems
    for name, data in build(directory).items():
        if (directory / name).read_bytes() != data:
            problems.append(f"{name} does not rebuild byte for byte")
    if analyse:
        problems.extend(f"reanalysis differs in {section}" for section in reanalyse(directory))
    theirs = model_rows(model_directory)
    if theirs is not None:
        problems.extend(check_against_model(load_cities(directory), theirs))
    if spec.mode == ladder.RECORD_MODE:
        ours = ladder_rows(ladder_directory)
        if ours is not None:
            problems.extend(check_against_ladder(load_cities(directory), ours))
    return problems


def main(argv: Sequence[str] | None = None) -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    sub = parser.add_subparsers(dest="command", required=True)
    cmd = sub.add_parser("publish")
    cmd.add_argument("--mode", choices=tuple(BENCHMARKS), default=ladder.MODE)
    cmd.add_argument("--run", type=Path)
    cmd.add_argument("--out", type=Path)
    cmd.add_argument(
        "--development",
        action="store_true",
        help="publish a run made from uncommitted code, recorded as such in metadata.json",
    )
    for name in ("rebuild", "verify"):
        other = sub.add_parser(name)
        other.add_argument("--mode", choices=tuple(BENCHMARKS), default=ladder.MODE)
        other.add_argument("directory", type=Path, nargs="?")
    args = parser.parse_args(argv)
    spec = BENCHMARKS[args.mode]
    try:
        if args.command == "publish":
            run = args.run or spec.default_run
            if benchmark_of(_read_json(run / runner.MANIFEST)) != spec:
                raise PublishError(f"{run} does not hold a {spec.mode} run")
            for path in publish(run, args.out or spec.default_out, development=args.development):
                print(f"wrote {path}")
        elif args.command == "rebuild":
            for path in rebuild(args.directory or spec.default_out):
                print(f"wrote {path}")
        else:
            directory = args.directory or spec.default_out
            problems = verify(directory)
            for problem in problems:
                print(problem)
            if problems:
                sys.exit(1)
            local = has_cities(directory) and has_report(directory)
            if not local:
                print(
                    "every committed hash holds and the run is the recorded run. The local files are "
                    "not all here, so the summaries and the report were not re-derived; regenerate them "
                    "with publish from the recorded run to check those too."
                )
            elif model_rows(model_benchmark.DEFAULT_OUT) is None:
                print(
                    "every hash holds, the summaries rebuild and the report is reproduced. The model "
                    "benchmark's city records are not here, so the shared results were not checked "
                    "against the model run."
                )
            else:
                print(
                    "every hash holds, the summaries rebuild, the report is reproduced, and every "
                    "shared result is the model run's."
                )
                if spec.mode == ladder.RECORD_MODE:
                    if ladder_rows(DEFAULT_OUT) is None:
                        print("The ladder's city records are not here, so the repeated main cities were not checked.")
                    else:
                        print("The repeated main cities are the ladder's exactly.")
    except PublishError as error:
        sys.exit(str(error))


if __name__ == "__main__":
    main()
