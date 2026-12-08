"""
Which topic a scored question is routed under, for each person.

In the main run filing is exact: every question is filed under its own
topic, for everyone (the fixed-list design of the model card). A route is a
topic index, or KEEP_ROUTE when the question stays with the person's
representative whatever they delegated (a false keep, in the router-error
sweep).

Each person's route applies to their own vote and to every vote that passes
through them, as in the account app, where each holder applies their own
delegations.

Router error (model card, "Sweeps"; build plan item 8) stands in for
categories in people's own words, with the router test's measured rates
(`eval/benchmarks/delegation_router_v1`, at the app's threshold of 0.7):

  - Errors fall on particular questions. 15 of the test's 68 questions had a
    misjudged question-category pair, so each scored question is confusing
    with probability 15/68, and errors are drawn only on confusing ones, at
    rates divided by 15/68 so the measured averages are kept.
  - Each rate applies where it was measured. All 21 false keeps happened
    when the voter held a category the question belonged to (21 of 309 such
    cases), and all 4 false delegations when they held none (4 of 235). So
    a false keep falls only on a topic the person delegated (the vote stays
    with their representative), and a false delegation only on a topic they
    kept while delegating some other topic (the vote goes to that topic's
    delegate).
  - Where a misdirected vote goes is bracketed: one of the person's other
    delegated topics, in proportion to how closely views on the two topics
    move together in the CES fit (related), or with equal chance (random).
  - Which questions are confusing, and every error draw, come from the
    city's own streams: the same across the dial and the arrangements. Only
    whom a person delegated to, which the arrangement decides, changes
    which draws take effect.
"""

from __future__ import annotations

from dataclasses import dataclass
from fractions import Fraction
from typing import Final

import numpy as np

from ..comparison.beliefs import BeliefModel
from ..comparison.choice import KEEP
from ..comparison.irt import implied_correlation
from ..comparison.population import BoolArray, FloatArray, IntArray, stream
from .city import (
    ROUTER_DESTINATIONS_STREAM,
    ROUTER_ERRORS_STREAM,
    ROUTER_QUESTIONS_STREAM,
    City,
)

KEEP_ROUTE: Final = -1

# The router test's counts (eval/benchmarks/delegation_router_v1, 0.7)
CONFUSING: Final = Fraction(15, 68)
FALSE_KEEPS: Final = Fraction(21, 309)
FALSE_DELEGATIONS: Final = Fraction(4, 235)

# Where a misdirected vote goes
RELATED: Final = "related"
RANDOM: Final = "random"
DESTINATIONS: Final = (RELATED, RANDOM)


def exact_routes(city: City) -> IntArray:
    """[person, scored question]: every question under its own topic."""
    return np.asarray(
        np.broadcast_to(city.topic_of[None, :], city.sincere.shape).copy(), dtype=np.int64
    )


@dataclass(frozen=True)
class RouterError:
    """One router-error setting: where misdirected votes go, and a multiple of the rates."""

    destination: str
    scale: float = 1.0

    def __post_init__(self) -> None:
        if self.destination not in DESTINATIONS:
            raise ValueError(f"destination must be one of {DESTINATIONS}")
        if not 0.0 < self.scale or self.false_keep > 1.0 or self.false_delegation > 1.0:
            raise ValueError("scale must be positive and keep every rate at most 1")

    @property
    def false_keep(self) -> float:
        """The chance of a false keep on a confusing question, for a topic you delegated."""
        return float(self.scale * FALSE_KEEPS / CONFUSING)

    @property
    def false_delegation(self) -> float:
        """The chance of a false delegation on a confusing question, for a topic you kept."""
        return float(self.scale * FALSE_DELEGATIONS / CONFUSING)


def topic_relatedness(model: BeliefModel) -> FloatArray:
    """
    [topic, topic]: how closely views on two topics move together in the
    CES fit, as the absolute correlation between the latent utilities of
    two typical questions (each topic's mean loadings) at the fit's scale.
    Topics are in the model's order, which is the population's.
    """
    k = model.dimensions
    loadings = np.array([model.topic_means[t][:k] for t in model.topics])
    return np.asarray(np.abs(implied_correlation(loadings)), dtype=np.float64)


@dataclass(frozen=True, eq=False)
class Router:
    """A city's router-error draws, and the routes they give for any delegations."""

    error: RouterError
    # [question]: the question is confusing
    confusing: BoolArray
    # [person, question]: an error happens when this is below the rate
    draw: FloatArray
    # [person, question]: where a misdirected vote goes, read against the
    # cumulative weights of the person's other delegated topics
    destination: FloatArray
    # [topic, topic]: the weights of a related destination
    relatedness: FloatArray

    def routes(self, city: City, delegate: IntArray) -> IntArray:
        """[person, question]: the routes, given everyone's delegations."""
        topic = city.topic_of
        routes = exact_routes(city)
        held = delegate != KEEP
        held_here = held[:, topic]
        confusing = self.confusing[None, :]
        false_keep = confusing & held_here & (self.draw < self.error.false_keep)
        routes[false_keep] = KEEP_ROUTE
        holds_other = held.any(axis=1)[:, None] & ~held_here
        false_delegation = confusing & holds_other & (self.draw < self.error.false_delegation)
        person, question = np.nonzero(false_delegation)
        if person.size:
            weights = held[person].astype(np.float64)
            if self.error.destination == RELATED:
                weights = weights * self.relatedness[topic[question]]
            # A held topic with no measured relation to any other still
            # gets a chance: equal weights when every weight is zero
            flat = weights.sum(axis=1) <= 0.0
            weights[flat] = held[person[flat]]
            cumulative = np.cumsum(weights, axis=1)
            target = self.destination[person, question] * cumulative[:, -1]
            routes[person, question] = np.argmax(cumulative > target[:, None], axis=1)
        return routes


def router(city: City, error: RouterError, relatedness: FloatArray) -> Router:
    """The router-error draws of one city, from its own streams."""
    seed = city.population.config.seed
    people, count = city.sincere.shape
    if relatedness.shape != (city.topics, city.topics):
        raise ValueError("relatedness must be [topic, topic]")
    confusing = stream(seed, ROUTER_QUESTIONS_STREAM).random(count) < float(CONFUSING)
    draw = stream(seed, ROUTER_ERRORS_STREAM).random((people, count))
    destination = stream(seed, ROUTER_DESTINATIONS_STREAM).random((people, count))
    return Router(
        error=error,
        confusing=np.asarray(confusing, dtype=np.bool_),
        draw=np.asarray(draw, dtype=np.float64),
        destination=np.asarray(destination, dtype=np.float64),
        relatedness=relatedness,
    )
