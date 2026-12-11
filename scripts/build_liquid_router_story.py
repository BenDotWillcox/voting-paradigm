#!/usr/bin/env python3
"""Export the router test's recorded judgments for the liquid democracy essay.

The essay's router figures (prompts/demo-5-essay.md, section 7) show where
one question goes for a voter's own categories, and what moving the
threshold trades. Both rest on the router evaluation's recorded answers
(eval/benchmarks/delegation_router_v1/): nothing here calls a model.

It writes public/data/liquid-story/router.json:

- the category pool and the labelled questions, with every recorded
  judgment (a score per question and category, in pool order);
- the 544 voter cases, each routed with the real rule (`delegation.route`
  through the evaluation's own helpers), both as plain highest-score-wins
  and with the narrower-category rule over the fixture's labelled nesting,
  so the page's routing can be checked against them;
- the threshold sweep, recomputed with the same code and checked against
  the evaluation's summary.json.

Usage:
    python scripts/build_liquid_router_story.py          # write router.json
    python scripts/build_liquid_router_story.py --check  # rebuild; compare with the committed file
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path
from typing import Any, Final

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from delegation.jev import JEV_MODEL  # noqa: E402
from delegation.judgments import JudgmentStore, gather_judgments  # noqa: E402
from eval.delegation_router import (  # noqa: E402
    FIXTURE_PATH,
    STUDY_ID,
    RouterEvalConfig,
    labelled_nesting,
    load_fixture,
    routed_key,
    score_router,
    voter_cases,
)

ROUTER_VERSION: Final = 1
OUT: Final = ROOT / "public" / "data" / "liquid-story" / "router.json"
BENCHMARK: Final = ROOT / "eval" / "benchmarks" / STUDY_ID
JUDGMENTS: Final = BENCHMARK / "judgments.jsonl"
SUMMARY: Final = BENCHMARK / "summary.json"
# Fields of each threshold's tally the essay uses
GRID_FIELDS: Final = (
    "threshold",
    "cases",
    "delegable",
    "correct_delegations",
    "false_delegations",
    "correct_keeps",
    "false_keeps",
    "coverage",
)


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _relative(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def build() -> dict[str, Any]:
    fixture = load_fixture()
    config = RouterEvalConfig()
    judgments = gather_judgments(
        [labelled.question for labelled in fixture.questions],
        [entry.category for entry in fixture.categories],
        JudgmentStore(JUDGMENTS),
        model=JEV_MODEL,
    ).judgments
    expected = len(fixture.questions) * len(fixture.categories)
    if len(judgments) != expected:
        raise AssertionError(f"expected {expected} recorded judgments, found {len(judgments)}")

    nesting = labelled_nesting(fixture)
    cases = voter_cases(fixture, config)
    threshold = config.operating_threshold

    def score(question: str, key: str) -> float:
        return judgments[(question, fixture.entry(key).category.id)]

    # The threshold sweep, recomputed and held to the evaluation's summary
    summary = json.loads(SUMMARY.read_text(encoding="utf-8"))
    grid = []
    for step in config.thresholds:
        tally = {"threshold": step, **score_router(fixture, cases, judgments, step).as_json()}
        grid.append({field: tally[field] for field in GRID_FIELDS})
    recorded = [{field: row[field] for field in GRID_FIELDS} for row in summary["router_by_threshold"]]
    if grid != recorded:
        raise AssertionError("the recomputed threshold sweep differs from summary.json")

    return {
        "artifact_version": ROUTER_VERSION,
        "generator": "scripts/build_liquid_router_story.py",
        "inputs": {
            _relative(path): _sha256(path) for path in (FIXTURE_PATH, JUDGMENTS, SUMMARY)
        },
        "model": JEV_MODEL,
        "threshold": threshold,
        "categories": [
            {"key": entry.key, "text": entry.category.text, "parent": entry.parent}
            for entry in fixture.categories
        ],
        "questions": [
            {
                "id": labelled.question.id,
                "title": labelled.question.title,
                "summary": labelled.question.summary,
                "acceptable": sorted(labelled.acceptable),
                "squarely_inside": sorted(labelled.squarely_inside),
                "scores": [score(labelled.question.id, key) for key in fixture.keys],
            }
            for labelled in fixture.questions
        ],
        "cases": [
            {
                "question": case.question,
                "keys": list(case.keys),
                "plain": routed_key(fixture, case, judgments, threshold)[1],
                "rule": routed_key(fixture, case, judgments, threshold, nesting)[1],
            }
            for case in cases
        ],
        "grid": grid,
    }


def dumps(payload: Any) -> str:
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--check", action="store_true", help="rebuild and compare with the committed file"
    )
    args = parser.parse_args(argv)
    body = dumps(build()).encode("utf-8")
    if args.check:
        if not OUT.exists() or OUT.read_bytes() != body:
            print(f"{OUT} differs from a fresh build")
            return 1
        print(f"{OUT.name} rebuilds byte for byte ({hashlib.sha256(body).hexdigest()[:12]})")
        return 0
    OUT.parent.mkdir(parents=True, exist_ok=True)
    # Bytes, not text mode: Windows text mode would write CRLF
    OUT.write_bytes(body)
    print(f"wrote {OUT} ({len(body) / 1024:.1f} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
