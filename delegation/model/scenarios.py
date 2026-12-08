"""
The dial, the main run and the 20 declared sweep points.

Model card (prompts/demo-5-model.md), "Scenarios" and "Sweeps"; build plan
items 2, 4, 8, 12, 14 and 16. Everything here is declared before any run.

  - The dial: v1's ten levels of mean turnout (10% to 90%, with 45% kept so
    comparisons with v1 there stay paired), plus everyone voting, where
    representatives also vote on every question and stand-in fidelity is
    not applicable. A city's seed is the same at every level, so every
    curve keeps its residents across the dial.
  - The main run: v1's 200 primary cities (positions 1 to 200 of the
    pinned primary sequence) under the main settings.
  - The sweeps: each point changes one assumption and runs on the first 48
    positions, across the whole dial. The first four families reuse v1's
    declared sweep points exactly (`delegation.comparison.sweeps`); the
    last five are new and change only the model's own settings, so their
    cities are the main run's.

What a sweep point is compared with, at the same positions:
  - record length, turnout spread, interest, router error, trust margin,
    judging and willing to serve: the main run, on the same residents (a
    record-length point keeps residents and scored questions and draws a
    different record; a turnout-spread point keeps residents' views and
    questions and draws new turnout rates);
  - city size: the main run, but a different number of districts makes
    different cities, so it compares generated cities, not one geography;
  - belief structure: a different generator, so its points are compared
    with its own one-factor 0.87 point, and that point with the main run,
    as in v1.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, replace
from typing import Final

from ..comparison.beliefs import BeliefCityConfig, BeliefModel, simulate_belief_city
from ..comparison.population import Population, PopulationConfig, simulate_population
from ..comparison.protocol import MAX_CITIES, TURNOUT_GRID
from ..comparison.sweeps import PRIMARY_POINT, SWEEP_CITIES, SWEEPS as V1_SWEEPS, SweepPoint
from .arrangements import Result, run_model
from .city import OFFICE_RATE, City, build_city
from .estimates import (
    FALLBACKS,
    JUDGED_BY_ALL_TOPICS,
    JUDGED_BY_TOPIC,
    JUDGING,
    Choice,
    choose_by_record,
)
from .perfect import Agreement, perfect_agreement
from .routing import RANDOM, RELATED, Router, RouterError, router, topic_relatedness

# Everyone voting: the dial's last level
EVERYONE: Final = 1.0
DIAL: Final = (*TURNOUT_GRID, EVERYONE)
# The level the essay quotes where it names one
QUOTED_LEVEL: Final = 0.5
# The city the figures that follow a resident or a vote use
EXAMPLE_POSITION: Final = 1

MAIN_CITIES: Final = MAX_CITIES
SWEEP_POSITIONS: Final = SWEEP_CITIES

MAIN: Final = "main"


def level_label(level: float) -> str:
    """A dial level as it is written in records and reports."""
    return "everyone" if level == EVERYONE else f"{level:g}"


@dataclass(frozen=True)
class ModelPoint:
    """One declared configuration: the main run or a sweep point."""

    family: str
    label: str
    # v1's settings for the population (v1's primary point by default)
    city: SweepPoint = PRIMARY_POINT
    # What the point is compared with: MAIN, or another point's label
    baseline: str = MAIN
    # The model's own settings (main run: none of them changed)
    interest_strength: float = 0.0
    router: RouterError | None = None
    margin: float = 0.0
    margin_range: tuple[float, float] | None = None
    judging: str = JUDGED_BY_TOPIC
    willing_share: float = 1.0

    def __post_init__(self) -> None:
        if self.judging not in JUDGING:
            raise ValueError(f"judging must be one of {JUDGING}")

    @property
    def name(self) -> str:
        """A unique name for records and file names."""
        if self.family == MAIN:
            return MAIN
        slug = "".join(c if c.isalnum() else "_" for c in self.label.lower()).strip("_")
        while "__" in slug:
            slug = slug.replace("__", "_")
        return f"{self.family}.{slug}"

    @property
    def positions(self) -> int:
        """How many positions of the primary sequence the point runs on."""
        return MAIN_CITIES if self.family == MAIN else SWEEP_POSITIONS

    def config(
        self, position: int, level: float, *, seed: int | None = None
    ) -> BeliefCityConfig | PopulationConfig:
        """
        The population's configuration at `position` (1-based) and one level
        of the dial. `seed` replaces the position's primary seed, for checks
        on development cities that must not see a primary city.
        """
        if not 1 <= position <= self.positions:
            raise ValueError(f"position must be in 1..{self.positions}")
        if level not in DIAL:
            raise ValueError(f"level must be one of {DIAL}")
        config = self.city.config(position, QUOTED_LEVEL if level == EVERYONE else level)
        if seed is not None:
            config = replace(config, seed=seed)
        if level != EVERYONE:
            return config
        # As v1's everyone-votes setting: every resident's rate is exactly 1,
        # drawn from the city's own turnout stream, so only turnout changes
        return replace(config, turnout_mean=None, min_turnout=1.0, max_turnout=1.0)

    def population(
        self, position: int, level: float, model: BeliefModel, *, seed: int | None = None
    ) -> Population:
        """The v1 population at `position` and one level of the dial."""
        config = self.config(position, level, seed=seed)
        if isinstance(config, BeliefCityConfig):
            return simulate_belief_city(model, config)
        return simulate_population(config)

    def build(self, population: Population, level: float) -> City:
        """The model's city on a population at one level of the dial."""
        return build_city(
            population,
            office_rate=1.0 if level == EVERYONE else OFFICE_RATE,
            interest_strength=self.interest_strength,
            willing_share=self.willing_share,
            margin=self.margin,
            margin_range=self.margin_range,
        )

    def router_for(self, city: City, model: BeliefModel) -> Router | None:
        """The city's router-error draws, at a router-error point."""
        if self.router is None:
            return None
        if not isinstance(city.population.config, BeliefCityConfig):
            raise ValueError("router error is declared on the fitted population only")
        return router(city, self.router, topic_relatedness(model))

    def choices(self, city: City) -> Mapping[str, Choice] | None:
        """The choices by record of arrangements 4 and 5, where judging differs."""
        if self.judging == JUDGED_BY_TOPIC:
            return None
        return {fallback: choose_by_record(city, fallback, self.judging) for fallback in FALLBACKS}

    def run(
        self,
        position: int,
        level: float,
        *,
        model: BeliefModel,
        agreement: Agreement | None = None,
        seed: int | None = None,
    ) -> tuple[City, Mapping[str, Result]]:
        """
        Every result of one city at one level (`arrangements.run_model`).
        `agreement` is the city's agreement on new questions, the same at
        every level; computed here when not given. `seed` replaces the
        primary seed (development checks only).
        """
        population = self.population(position, level, model, seed=seed)
        city = self.build(population, level)
        if agreement is None:
            agreement = perfect_agreement(population, model=model)
        return city, run_model(
            city,
            agreement,
            router=self.router_for(city, model),
            choices=self.choices(city),
        )


def _v1(family: str, label: str) -> SweepPoint:
    """One of v1's declared sweep points, exactly as v1 declared it."""
    found = [p for p in V1_SWEEPS if p.family == family and p.label == label]
    if len(found) != 1:
        raise LookupError(f"v1 declares no single sweep point {family}: {label}")
    return found[0]


MAIN_POINT: Final = ModelPoint(MAIN, "main run")

_STRUCTURAL_BASELINE: Final = "one factor matched to CES (0.87)"

SWEEPS: Final = (
    # Record length per topic (v1's history family): 50 in the main run
    ModelPoint("record_length", "10 per topic", city=_v1("history", "10 per topic")),
    ModelPoint("record_length", "20 per topic", city=_v1("history", "20 per topic")),
    ModelPoint("record_length", "100 per topic", city=_v1("history", "100 per topic")),
    # How unevenly people vote: turnout logit SD, 2.81 (Geneva) in the main run
    ModelPoint(
        "turnout_spread", "logit SD 1.0", city=_v1("turnout_spread", "engagement spread 1.0")
    ),
    ModelPoint(
        "turnout_spread", "logit SD 3.5", city=_v1("turnout_spread", "engagement spread 3.5")
    ),
    # Belief structure: the fitted CES population in the main run
    ModelPoint(
        "belief_structure",
        _STRUCTURAL_BASELINE,
        city=_v1("belief_structure", "correlation 0.87 (CES-matched)"),
    ),
    ModelPoint(
        "belief_structure",
        "one strong factor (0.95)",
        city=_v1("belief_structure", "correlation 0.95"),
        baseline=_STRUCTURAL_BASELINE,
    ),
    ModelPoint(
        "belief_structure",
        "two blocks of four",
        city=_v1("belief_structure", "two blocks of four: 0.87 within, 0.2 across"),
        baseline=_STRUCTURAL_BASELINE,
    ),
    # City size: districts of 100 residents, 5 in the main run
    ModelPoint("city_size", "200 residents", city=_v1("districts", "2 districts")),
    ModelPoint("city_size", "1,000 residents", city=_v1("districts", "10 districts")),
    # Interest-driven turnout: none in the main run
    ModelPoint("interest", "moderate (spread 1.0)", interest_strength=1.0),
    ModelPoint("interest", "strong (spread 2.0)", interest_strength=2.0),
    # Router error: exact routing in the main run
    ModelPoint("router_error", "measured rates, related topic", router=RouterError(RELATED)),
    ModelPoint("router_error", "measured rates, random topic", router=RouterError(RANDOM)),
    ModelPoint(
        "router_error", "three times the rates, related topic", router=RouterError(RELATED, 3.0)
    ),
    # Trust margin: 0 in the main run
    ModelPoint("trust_margin", "5 points", margin=0.05),
    ModelPoint("trust_margin", "10 points", margin=0.10),
    ModelPoint("trust_margin", "each resident's own, 0 to 10 points", margin_range=(0.0, 0.10)),
    # How candidates are judged: on the topic's record alone in the main run
    ModelPoint("judging", "also by other topics", judging=JUDGED_BY_ALL_TOPICS),
    # Who is willing to serve: everyone in the main run
    ModelPoint("willing", "a fifth of residents", willing_share=0.2),
)

POINTS: Final = (MAIN_POINT, *SWEEPS)


def point(name: str) -> ModelPoint:
    """A declared point by name."""
    for candidate in POINTS:
        if candidate.name == name:
            return candidate
    raise LookupError(f"no declared point named {name!r}")


def baseline_of(sweep: ModelPoint) -> ModelPoint:
    """The point a sweep point is compared with."""
    if sweep.baseline == MAIN:
        return MAIN_POINT
    found = [p for p in SWEEPS if p.family == sweep.family and p.label == sweep.baseline]
    if len(found) != 1:
        raise LookupError(f"no single baseline {sweep.baseline!r} in {sweep.family}")
    return found[0]
