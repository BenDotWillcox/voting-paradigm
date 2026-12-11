#!/usr/bin/env python3
"""Why chosen delegates fall further short of their records as turnout rises.

Section 2 of the liquid democracy essay quotes how far the delegates
residents choose topic by topic fall short of what their corrected records
promised: the shortfall grows with turnout, while the personal proxy's stays
about flat (public/data/liquid-story/model.json, 200 cities). This computes,
for the model's example city (city 1 of the main run) at every level of the
dial, the two things that explain it, with the model's own code
(`delegation.model`), as the main run computed the city:

- how crowded the top is. For every topic a resident hands on (one delegate
  per topic, representative fallback: arrangement 4), how many of the
  candidates they could choose would truly deliver within three points of
  the best of them. "Truly deliver" is a simple expected agreement on a new
  question, from the model's 1,000 new questions per topic: the
  candidate's own vote at their own rate, and the resident's representative's
  (at the office-holder rate) when the candidate doesn't vote. Chains are
  ignored. The more near-ties at the top, the more the winner is simply the
  luckiest of them;
- how hard the correction pulls. Each topic's correction pulls every
  candidate's record towards the city's typical agreement as if it were
  worth this many past questions of evidence (the fitted prior's strength,
  `delegation.model.estimates.BetaPrior`). It is fitted to how agreement
  varies across all pairs in the city, not to the crowded top.

Also, for reference, the mean shortfall in this one city: the corrected
estimate the choice was made on minus the agreement the delegate delivered
on the scored questions.

One city, so read it as a mechanism, not a measurement: the essay's
shortfall itself comes from the 200 cities.

It writes public/data/liquid-story/shortfall.json. scripts/build_liquid_story.py
pins it in manifest.json.

Usage:
    python scripts/build_liquid_shortfall.py          # write shortfall.json
    python scripts/build_liquid_shortfall.py --check  # recompute; compare with the committed file
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path
from typing import Any, Final

import numpy as np

ROOT: Final = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from delegation.comparison.choice import KEEP  # noqa: E402
from delegation.model import DIAL, MAIN_POINT, REPRESENTATIVE_FALLBACK, level_label  # noqa: E402
from delegation.model.estimates import candidate_mask  # noqa: E402
from delegation.model.measures import delivered_agreement  # noqa: E402
from delegation.model.perfect import _fitted_model, perfect_agreement  # noqa: E402
from delegation.model.scenarios import EXAMPLE_POSITION  # noqa: E402

OUT: Final = ROOT / "public" / "data" / "liquid-story" / "shortfall.json"
ARTIFACT_VERSION: Final = 1
# A candidate within this much of the best is a near-tie
WITHIN: Final = 0.03


def _round(value: float, digits: int = 6) -> float:
    return round(float(value), digits)


def _lower_median(values: list[Any]) -> Any:
    """The middle value, or the lower of the two middle values."""
    ordered = sorted(values)
    if not ordered:
        raise ValueError("median of nothing")
    return ordered[(len(ordered) - 1) // 2]


def compute() -> dict[str, Any]:
    model = _fitted_model()
    # As the runner does: agreement depends on views only, so it is computed
    # once for every level
    population = MAIN_POINT.population(EXAMPLE_POSITION, DIAL[0], model)
    agreement = perfect_agreement(population, model=model)
    shares = agreement.shares
    levels: dict[str, Any] = {}
    for level in DIAL:
        city, results = MAIN_POINT.run(EXAMPLE_POSITION, level, model=model, agreement=agreement)
        choice = results[REPRESENTATIVE_FALLBACK].choice
        delivered, _ = delivered_agreement(city, choice)
        allowed = candidate_mask(city)
        rows = np.arange(city.size)
        contenders: list[int] = []
        shortfall: list[float] = []
        for k in range(city.topics):
            own = shares[k][rows, city.representative]
            rate = city.rates[:, k]
            expected = rate[None, :] * shares[k] + (1.0 - rate[None, :]) * city.office_rate * own[:, None]
            for resident in np.flatnonzero(choice.delegate[:, k] != KEEP):
                options = expected[resident, allowed[resident]]
                contenders.append(int((options >= options.max() - WITHIN).sum()))
                shortfall.append(float(choice.candidate_estimate[resident, k] - delivered[resident, k]))
        strengths = [float(estimate.candidate_prior.strength) for estimate in choice.estimates]
        if not contenders:
            raise ValueError(f"level {level}: nothing was handed on")
        levels[level_label(level)] = {
            "delegations": len(contenders),
            "contenders_median": int(_lower_median(contenders)),
            "prior_strength_median": _round(_lower_median(strengths), 3),
            "shortfall_mean": _round(np.mean(shortfall)),
        }
    return {
        "artifact_version": ARTIFACT_VERSION,
        "generator": "scripts/build_liquid_shortfall.py",
        "source": f"delegation/model, main run, city {EXAMPLE_POSITION}",
        "arrangement": REPRESENTATIVE_FALLBACK,
        "within": WITHIN,
        "levels": levels,
    }


def dumps(payload: Any) -> str:
    return json.dumps(payload, ensure_ascii=False, indent=2, allow_nan=False) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--check", action="store_true", help="recompute and compare with the committed file"
    )
    args = parser.parse_args(argv)
    body = dumps(compute()).encode("utf-8")
    if args.check:
        if not OUT.exists() or OUT.read_bytes() != body:
            print(f"{OUT} differs from a fresh build")
            return 1
        print(f"{OUT.name} rebuilds byte for byte ({hashlib.sha256(body).hexdigest()[:12]})")
        return 0
    OUT.parent.mkdir(parents=True, exist_ok=True)
    # Bytes, not text mode: Windows text mode would write CRLF
    OUT.write_bytes(body)
    print(f"wrote {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
