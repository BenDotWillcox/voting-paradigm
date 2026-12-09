"""
The perfect-information choice: a benchmark for choosing delegates by record.

Model card (prompts/demo-5-model.md), "Measures", and build plan item 9:

  - Everyone, delegates further along a chain included, chooses with
    perfect knowledge of everyone's views and voting rates. Per topic, the
    candidate who would deliver the most agreement, under the same rule of
    beating the representative (and the same trust margin).
  - What a candidate would deliver is computed on 1,000 new questions per
    topic drawn from the same model as the city's own questions, never the
    scored ones: the chance that the candidate's ballot matches yours, times
    how often they vote, plus, under the representative fallback, your
    representative's ballot when the candidate skips. Your representative
    delivers their own ballot when they attend.
  - Residents with no record choose too: perfect knowledge does not need
    one. Representatives never delegate, and only residents willing to
    serve can be chosen, as in the choice by record.
  - It is a benchmark, not a ceiling: like the choice by record it credits
    your representative when a delegate skips, though the vote really goes
    to the delegate's own delegate.

The new questions come from their own stream, so drawing them moves nothing
else, and the agreement they give depends only on the city's residents, not
on turnout, so one computation serves every level of the dial.
"""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from typing import Final

import numpy as np

from ..comparison import beliefs as _beliefs
from ..comparison import population as _population
from ..comparison.arrangements import population_tie_key
from ..comparison.beliefs import BeliefCityConfig, BeliefModel, load_beliefs
from ..comparison.choice import KEEP
from ..comparison.population import (
    NO,
    NOT_CAST,
    YES,
    FloatArray,
    Population,
    PopulationConfig,
    QuestionSet,
)
from .city import PERFECT_QUESTIONS_STREAM, City
from .estimates import (
    FALLBACK_REPRESENTATIVE,
    FALLBACKS,
    Choice,
    best_candidates,
    candidate_mask,
)

PERFECT_QUESTIONS_PER_TOPIC: Final = 1_000


@lru_cache(maxsize=1)
def _fitted_model() -> BeliefModel:
    return load_beliefs()


def perfect_questions(
    population: Population,
    *,
    per_topic: int = PERFECT_QUESTIONS_PER_TOPIC,
    model: BeliefModel | None = None,
) -> QuestionSet:
    """
    New questions for the city's residents, drawn exactly as v1 draws the
    city's own (`beliefs._questions` for the fitted population,
    `population._questions` for the structural one) but from the model's own
    stream. Only the sincere ballots are used.
    """
    if per_topic < 1:
        raise ValueError("per_topic must be at least 1")
    config = population.config
    if isinstance(config, BeliefCityConfig):
        return _beliefs._questions(
            model or _fitted_model(),
            config,
            population.positions,
            population.turnout,
            per_topic=per_topic,
            weights=None,
            purpose=PERFECT_QUESTIONS_STREAM,
            prefix="p",
        )
    if isinstance(config, PopulationConfig):
        return _population._questions(
            config,
            population.positions,
            population.turnout,
            per_dimension=per_topic,
            purpose=PERFECT_QUESTIONS_STREAM,
            prefix="p",
        )
    raise TypeError(f"unknown population config {type(config).__name__}")


@dataclass(frozen=True, eq=False)
class Agreement:
    """How often two residents' ballots match on a new question of a topic."""

    # [topic][resident, resident]
    shares: tuple[FloatArray, ...]
    questions_per_topic: int


def perfect_agreement(
    population: Population,
    *,
    per_topic: int = PERFECT_QUESTIONS_PER_TOPIC,
    model: BeliefModel | None = None,
) -> Agreement:
    """Agreement between every pair of residents, per topic, on new questions."""
    questions = perfect_questions(population, per_topic=per_topic, model=model)
    shares: list[FloatArray] = []
    for k in range(len(population.categories)):
        votes = questions.sincere[:, questions.dimension == k]
        if (votes == NOT_CAST).any():
            raise ValueError("new questions must carry a sincere ballot for everyone")
        yes = (votes == YES).astype(np.float64)
        no = (votes == NO).astype(np.float64)
        shares.append(np.asarray((yes @ yes.T + no @ no.T) / votes.shape[1]))
    return Agreement(tuple(shares), per_topic)


def attendance(city: City) -> FloatArray:
    """[person, topic]: how often each person votes, representatives at the office rate."""
    rates = city.rates.copy()
    rates[city.serves, :] = city.office_rate
    return rates


def expected_delivery(
    city: City, agreement: Agreement, fallback: str
) -> tuple[tuple[FloatArray, ...], FloatArray]:
    """
    What delegating to each candidate would deliver, per topic
    ([resident, candidate]), and what each resident's representative
    delivers ([resident, topic]), as the expected share of questions with a
    matching ballot.
    """
    if fallback not in FALLBACKS:
        raise ValueError(f"fallback must be one of {FALLBACKS}")
    if len(agreement.shares) != city.topics:
        raise ValueError("one agreement matrix per topic is needed")
    rate = attendance(city)
    people = np.arange(city.size)
    rep = city.representative
    candidates: list[FloatArray] = []
    representative = np.empty((city.size, city.topics), dtype=np.float64)
    for k, share in enumerate(agreement.shares):
        own_rep = rate[rep, k] * share[people, rep]
        representative[:, k] = own_rep
        delivered = rate[None, :, k] * share
        if fallback == FALLBACK_REPRESENTATIVE:
            delivered = delivered + (1.0 - rate[None, :, k]) * own_rep[:, None]
        candidates.append(np.asarray(delivered, dtype=np.float64))
    return tuple(candidates), representative


def choose_perfectly(city: City, agreement: Agreement, fallback: str) -> Choice:
    """
    The perfect-information choice under one fallback. The returned
    choice's estimates are the expected deliveries it chose by; it carries
    no corrected estimates.
    """
    candidates, representative = expected_delivery(city, agreement, fallback)
    allowed = candidate_mask(city)
    ties = population_tie_key(city.population)
    people = city.size
    delegate = np.full((people, city.topics), KEEP, dtype=np.int64)
    best_estimate = np.full((people, city.topics), np.nan, dtype=np.float64)
    choosers = ~city.serves
    for k, delivered in enumerate(candidates):
        top, best = best_candidates(np.where(allowed, delivered, -np.inf), ties)
        ranked = choosers & np.isfinite(top)
        best_estimate[ranked, k] = top[ranked]
        beats = ranked & (top > representative[:, k] + city.margin)
        delegate[beats, k] = best[beats]
    trials = np.zeros((people, city.topics), dtype=np.int64)
    cast = city.record != NOT_CAST
    topic = city.population.history.dimension
    for k in range(city.topics):
        trials[:, k] = cast[:, topic == k].sum(axis=1)
    return Choice(
        fallback=fallback,
        delegate=delegate,
        candidate_estimate=best_estimate,
        representative_estimate=representative,
        trials=trials,
        estimates=(),
    )
