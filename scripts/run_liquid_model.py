"""
Run demo 5's model and summarise it.

  python -m scripts.run_liquid_model smoke
      Every declared point on two development cities (seeds from 3,000,001),
      full size, at every level of the dial: checks the pipeline end to end
      and times it. Never a primary city.
  python -m scripts.run_liquid_model main
      v1's 200 primary cities under the main settings, at every level. Run
      only from a committed checkout.
  python -m scripts.run_liquid_model sweeps [--point record_length.10_per_topic]
      Every declared sweep point on primary positions 1 to 48, at every level.
  python -m scripts.run_liquid_model analyse main
      Write report.json and report.md for a finished (or partial) run. A
      sweeps analysis reads the main run's positions 1 to 48 as the baseline
      of most points (--main-out, default .cache/liquid-model/main).

Each finished city is written atomically to its own file, so runs resume
where they stopped; a lock stops two launches sharing a directory, and the
manifest binds a run to one commit, its diff, every declared setting and its
numerical environment. Output defaults to .cache/liquid-model/<mode>/
(Git-ignored). Design: prompts/demo-5-model-build.md, slice 4.
"""

from __future__ import annotations

import argparse
import os
import sys
import time
from collections.abc import Callable
from pathlib import Path

from delegation.model.runner import (
    MODES,
    analyse,
    main_tasks,
    run,
    smoke_tasks,
    sweep_tasks,
    write_report,
)

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT / ".cache" / "liquid-model"


def _progress(started: float) -> Callable[[int, int], None]:
    def report(count: int, total: int) -> None:
        elapsed = time.time() - started
        left = elapsed / count * (total - count)
        print(
            f"  {count}/{total} cities, {elapsed / 60:.1f} min elapsed, ~{left / 60:.0f} min left",
            flush=True,
        )

    return report


def _analyse(out: Path, mode: str, main_out: Path, allow_reanalysis: bool = False) -> None:
    try:
        result = analyse(out, mode, main_out=main_out, allow_reanalysis=allow_reanalysis)
    except (RuntimeError, ValueError) as error:
        sys.exit(str(error))
    path = write_report(out, result)
    print(f"wrote {path} and {path.with_suffix('.md')}", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    sub = parser.add_subparsers(dest="command", required=True)
    for name in MODES:
        cmd = sub.add_parser(name)
        cmd.add_argument("--out", type=Path, default=None)
        cmd.add_argument("--workers", type=int, default=max(1, (os.cpu_count() or 2) - 2))
        cmd.add_argument("--allow-dirty", action="store_true", help="development only")
        if name == "sweeps":
            cmd.add_argument("--point", default=None, help="one sweep point, by name")
    report = sub.add_parser("analyse")
    report.add_argument("mode", choices=MODES)
    report.add_argument("--out", type=Path, default=None)
    report.add_argument("--main-out", type=Path, default=DEFAULT_OUT / "main")
    report.add_argument(
        "--allow-reanalysis",
        action="store_true",
        help="analyse with different code, recording both",
    )
    args = parser.parse_args()

    if args.command == "analyse":
        out = args.out or DEFAULT_OUT / args.mode
        _analyse(out, args.mode, args.main_out, args.allow_reanalysis)
        return

    out = args.out or DEFAULT_OUT / args.command
    if args.command == "smoke":
        tasks = smoke_tasks()
    elif args.command == "main":
        tasks = main_tasks()
    else:
        tasks = sweep_tasks(args.point)
    print(f"{args.command}: {len(tasks)} cities into {out} with {args.workers} workers", flush=True)
    started = time.time()
    try:
        ran = run(
            tasks,
            out,
            args.command,
            workers=args.workers,
            allow_dirty=args.allow_dirty,
            progress=_progress(started),
        )
    except RuntimeError as error:
        sys.exit(str(error))
    print(f"ran {ran} cities in {(time.time() - started) / 60:.1f} min", flush=True)
    _analyse(out, args.command, DEFAULT_OUT / "main")


if __name__ == "__main__":
    main()
