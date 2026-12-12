"""
Why chosen delegates fall short of their records (scripts/build_liquid_shortfall.py):

- shortfall.json rebuilds byte for byte from the model's code;
- it holds every level of the dial, and the pattern section 2 states: as
  turnout rises, more candidates sit within three points of the best and
  the correction pulls less.
"""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path
from types import ModuleType
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "build_liquid_shortfall.py"


@pytest.fixture(scope="module")
def builder() -> ModuleType:
    spec = importlib.util.spec_from_file_location("build_liquid_shortfall", SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture(scope="module")
def committed(builder: ModuleType) -> dict[str, Any]:
    return dict(json.loads(builder.OUT.read_text(encoding="utf-8")))


def test_rebuilds_byte_for_byte(builder: ModuleType) -> None:
    assert builder.OUT.read_bytes() == builder.dumps(builder.compute()).encode("utf-8")


def test_every_level_and_the_stated_pattern(builder: ModuleType, committed: dict[str, Any]) -> None:
    from delegation.model import DIAL, level_label

    levels = committed["levels"]
    assert list(levels) == [level_label(level) for level in DIAL]
    low, middle, high = levels["0.1"], levels["0.5"], levels["0.9"]
    assert low["contenders_median"] < middle["contenders_median"] < high["contenders_median"]
    assert low["prior_strength_median"] > middle["prior_strength_median"] > high["prior_strength_median"]
    assert low["shortfall_mean"] < middle["shortfall_mean"] < high["shortfall_mean"]
    assert all(row["delegations"] > 0 and row["contenders_median"] >= 1 for row in levels.values())
