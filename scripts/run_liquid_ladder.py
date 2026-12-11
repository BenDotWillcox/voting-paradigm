"""
Run the ladder of demo 5's model: the personal proxy beside representative
democracy with direct voting, liquid democracy and the perfect-information
choice (`delegation.model.ladder`; model card, Revision 11).

  python -m scripts.run_liquid_ladder run
      The main run's 200 cities and the three belief-structure points' 48,
      at every level of the dial, then the analysis. Run only from a
      committed checkout (--allow-dirty for development).
  python -m scripts.run_liquid_ladder run --mode ladder_record
      The record run (model card, Revision 12): the main run's first 48
      cities, the three record-length points and the judging point.
  python -m scripts.run_liquid_ladder analyse
      Write report.json and report.md for a finished (or partial) run.

Output defaults to .cache/liquid-model/<mode>/ (Git-ignored). Each finished
city is written atomically to its own file, so a run resumes where it
stopped.
"""

from __future__ import annotations

import argparse
import os
import sys
import time
from pathlib import Path

from delegation.model import ladder

ROOT = Path(__file__).resolve().parents[1]


def _default_out(mode: str) -> Path:
    return ROOT / ".cache" / "liquid-model" / mode


def _analyse(out: Path, allow_reanalysis: bool) -> None:
    try:
        result = ladder.analyse(out, allow_reanalysis=allow_reanalysis)
    except (RuntimeError, ValueError) as error:
        sys.exit(str(error))
    path = ladder.write_report(out, result)
    print(f"wrote {path} and {path.with_suffix('.md')}", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    sub = parser.add_subparsers(dest="command", required=True)
    run = sub.add_parser("run")
    run.add_argument("--mode", choices=tuple(ladder.MODES), default=ladder.MODE)
    run.add_argument("--out", type=Path)
    run.add_argument("--workers", type=int, default=max(1, (os.cpu_count() or 2) - 2))
    run.add_argument("--allow-dirty", action="store_true", help="development only")
    report = sub.add_parser("analyse")
    report.add_argument("--mode", choices=tuple(ladder.MODES), default=ladder.MODE)
    report.add_argument("--out", type=Path)
    report.add_argument(
        "--allow-reanalysis",
        action="store_true",
        help="analyse with different code, recording both",
    )
    args = parser.parse_args()
    args.out = args.out or _default_out(args.mode)

    if args.command == "analyse":
        _analyse(args.out, args.allow_reanalysis)
        return

    count = len(ladder.tasks(args.mode))
    print(f"{args.mode}: {count} cities into {args.out} with {args.workers} workers", flush=True)
    started = time.time()

    def progress(done: int, total: int) -> None:
        elapsed = time.time() - started
        left = elapsed / done * (total - done)
        print(
            f"  {done}/{total} cities, {elapsed / 60:.1f} min elapsed, ~{left / 60:.0f} min left",
            flush=True,
        )

    try:
        ran = ladder.run(
            args.out,
            mode=args.mode,
            workers=args.workers,
            allow_dirty=args.allow_dirty,
            progress=progress,
        )
    except RuntimeError as error:
        sys.exit(str(error))
    print(f"ran {ran} cities in {(time.time() - started) / 60:.1f} min", flush=True)
    _analyse(args.out, False)


if __name__ == "__main__":
    main()
