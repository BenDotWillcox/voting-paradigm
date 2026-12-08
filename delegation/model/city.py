"""
One city of the model: v1's population, its election, and the start.

The population is v1's, drawn by `delegation.comparison` on the same seeds,
so residents, views, questions and turnout draws are v1's exactly. This
module adds what the model card puts around it (prompts/demo-5-model.md, "The
city" and "The start"):

  - The start. The city begins as representative democracy with direct
    voting. On every past question a resident may vote themself; their own
    ballots are their record. Representatives take part in past questions at
    the office-holder rate, so each resident also has a record of agreement
    with their own representative. A representative's attendance on a
    question is read from that question's existing seeded draw, as v1 read
    it on scored questions (`arrangements._counted_from`), so raising a rate
    only ever adds ballots.
  - Turnout per topic. In the main run a resident votes at the same rate on
    every topic. Under interest-driven turnout (a sweep) their rate on each
    topic rises with a seeded level of interest, independent of their views,
    and their overall rate is held exactly.
  - Who is willing to serve. Only residents willing to serve publish their
    records and can be chosen as delegates. Everyone is in the main run; a
    sweep point draws a fifth at random.
  - Trust margins: how much better a candidate must look than the
    representative. Zero in the main run.

Every draw new to the model comes from its own stream, numbered apart from
v1's (1 to 8, 21 to 26 and 31), so adding one moves no draw v1 made.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Final

import numpy as np
from scipy.optimize import brentq
from scipy.special import expit

from ..comparison.arrangements import DIAL_TURNOUT, Election, elect_representatives
from ..comparison.population import (
    NOT_CAST,
    BoolArray,
    FloatArray,
    IntArray,
    Population,
    VoteArray,
    stream,
)

# The office-holder rate: the share of roll calls on which members of the
# 118th House cast a yea or nay while serving (v1, from Voteview)
OFFICE_RATE: Final = DIAL_TURNOUT.office_rate

# Streams for draws new to the model
INTEREST_STREAM: Final = 41
WILLING_STREAM: Final = 42
MARGIN_STREAM: Final = 43
ROUTER_QUESTIONS_STREAM: Final = 44
ROUTER_ERRORS_STREAM: Final = 45
ROUTER_DESTINATIONS_STREAM: Final = 46
PERFECT_QUESTIONS_STREAM: Final = 47


@dataclass(frozen=True, eq=False)
class City:
    """
    One city as the model sees it. Arrays over residents are in the
    population's index order; [resident, question] arrays are over the
    scored (evaluation) questions unless named otherwise.
    """

    population: Population
    election: Election
    # Each resident's own representative, and whether a resident is one
    representative: IntArray
    serves: BoolArray
    # [resident, topic]: each resident's own turnout rate on each topic
    rates: FloatArray
    # The rate at which representatives take part, in the start and in
    # every arrangement that has representatives
    office_rate: float
    # Who publishes a record and can be chosen as a delegate
    willing: BoolArray
    # How much a candidate's corrected estimate must exceed the
    # representative's, as a share (0.05 is five points)
    margin: FloatArray
    # [resident, past question]: the ballot each resident cast in the start,
    # YES, NO or NOT_CAST. This is the record
    record: VoteArray
    # Whether each resident casts their own ballot under arrangements 2 to 5
    # (representatives at the office-holder rate)
    casts: BoolArray
    # Whether each resident casts their own ballot under direct democracy,
    # where nobody holds office
    direct_casts: BoolArray

    @property
    def size(self) -> int:
        return self.population.size

    @property
    def topics(self) -> int:
        return len(self.population.categories)

    @property
    def sincere(self) -> VoteArray:
        """[resident, scored question]: what each resident would choose."""
        return self.population.evaluation.sincere

    @property
    def topic_of(self) -> IntArray:
        """The topic of each scored question."""
        return self.population.evaluation.dimension

    @property
    def light_record(self) -> BoolArray:
        """Residents who voted on under a tenth of the past questions."""
        return np.asarray((self.record != NOT_CAST).mean(axis=1) < 0.1, dtype=np.bool_)


def topic_rates(turnout: FloatArray, interest: FloatArray, strength: float) -> FloatArray:
    """
    Each resident's turnout rate on each topic.

    A resident's rate on topic k is logistic(location + strength * interest[k]),
    with the location chosen so that the mean over topics is their overall
    rate exactly. Topics carry equal numbers of questions in every period the
    model runs, so that mean is also their rate over all questions. With
    strength 0, or an overall rate of exactly 0 or 1, every topic gets the
    overall rate.
    """
    if not math.isfinite(strength) or strength < 0.0:
        raise ValueError("strength must be a non-negative number")
    people, topics = interest.shape
    if turnout.shape != (people,):
        raise ValueError("one turnout rate per resident is needed")
    rates = np.repeat(turnout[:, None], topics, axis=1).astype(np.float64)
    if strength == 0.0:
        return rates
    for v in range(people):
        overall = float(turnout[v])
        if not 0.0 < overall < 1.0:
            continue
        shift = strength * interest[v]

        def gap(location: float, shift: FloatArray = shift, overall: float = overall) -> float:
            return float(expit(location + shift).mean()) - overall

        location = brentq(gap, -100.0, 100.0, xtol=1e-14, rtol=1e-15)
        rates[v] = expit(location + shift)
    return rates


def _willing(seed: int, people: int, share: float) -> BoolArray:
    """Exactly round(share * people) residents, drawn at random, or everyone."""
    if not 0.0 < share <= 1.0:
        raise ValueError("willing_share must be in (0, 1]")
    if share == 1.0:
        return np.ones(people, dtype=np.bool_)
    count = max(1, round(share * people))
    chosen = stream(seed, WILLING_STREAM).choice(people, size=count, replace=False)
    willing = np.zeros(people, dtype=np.bool_)
    willing[chosen] = True
    return willing


def _margins(
    seed: int, people: int, margin: float, margin_range: tuple[float, float] | None
) -> FloatArray:
    if margin_range is None:
        if not 0.0 <= margin <= 1.0:
            raise ValueError("margin must be in [0, 1]")
        return np.full(people, margin, dtype=np.float64)
    low, high = margin_range
    if not 0.0 <= low <= high <= 1.0:
        raise ValueError("margin_range must satisfy 0 <= low <= high <= 1")
    return np.asarray(stream(seed, MARGIN_STREAM).uniform(low, high, size=people))


def _casts(draw: FloatArray, rates: FloatArray, topic: IntArray) -> BoolArray:
    return np.asarray(draw < rates[:, topic], dtype=np.bool_)


def build_city(
    population: Population,
    *,
    office_rate: float = OFFICE_RATE,
    interest_strength: float = 0.0,
    willing_share: float = 1.0,
    margin: float = 0.0,
    margin_range: tuple[float, float] | None = None,
) -> City:
    """
    The city on a v1 population: its election, the start and the settings
    a sweep may change.

    Args:
        population: A v1 population (fitted or structural)
        office_rate: How often representatives take part; 1 when everyone
            votes
        interest_strength: Spread of interest between topics on the logit
            scale (0 in the main run; 1.0 and 2.0 in the sweep)
        willing_share: Share of residents willing to serve (1 in the main
            run; 0.2 in the sweep)
        margin: How much better a candidate must look, as a share
        margin_range: Instead of `margin`, draw each resident's own margin
            evenly from this range
    """
    if not 0.0 <= office_rate <= 1.0:
        raise ValueError("office_rate must be in [0, 1]")
    seed = population.config.seed
    people = population.size
    topics = len(population.categories)
    election = elect_representatives(population)
    representative = np.asarray(election.elected[population.district], dtype=np.int64)
    serves = np.zeros(people, dtype=np.bool_)
    serves[election.elected] = True

    interest = stream(seed, INTEREST_STREAM).standard_normal((people, topics))
    rates = topic_rates(population.turnout, interest, interest_strength)

    history = population.history
    in_start = _casts(history.turnout_draw, rates, history.dimension)
    in_start[serves] = history.turnout_draw[serves] < office_rate
    record = np.where(in_start, history.sincere, NOT_CAST).astype(np.int8)

    evaluation = population.evaluation
    direct_casts = _casts(evaluation.turnout_draw, rates, evaluation.dimension)
    casts = direct_casts.copy()
    casts[serves] = evaluation.turnout_draw[serves] < office_rate

    return City(
        population=population,
        election=election,
        representative=representative,
        serves=serves,
        rates=rates,
        office_rate=office_rate,
        willing=_willing(seed, people, willing_share),
        margin=_margins(seed, people, margin, margin_range),
        record=record,
        casts=casts,
        direct_casts=direct_casts,
    )
