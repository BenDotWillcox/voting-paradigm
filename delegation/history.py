"""
The city's past: the questions Port Alder voted on directly before it
switched to liquid delegation.

Residents choose their delegates by agreement on these questions, as the
study's residents do on their history (prompts/demo-5-walkthrough.md,
"H2 in detail"). The questions are hand-written in
delegation/data/history_v1.json, drafted in batches by topic. Each one
carries what the decision model reads (title, summary and its yes/no
options), its kind and jurisdiction, and the support numbers that set
everyone's sincere ballot, as the current measures do.

A question that raises taxes or spending is tagged "raises", and one that
cuts them "cuts". Its pull along the public-spending dimension must agree:
toward spending for "raises", against it for "cuts". That keeps the past
votes consistent, so that residents who agree on one tax question tend to
agree on the next, which is what makes choosing a delegate by record mean
something.

The city voted directly until SWITCH_DAY, then switched to liquid
delegation. date_papers groups the questions into the papers they were voted
on: one round a quarter for four years before the switch, each round with a
city-wide paper and a paper for each district that had questions. The order
is seeded, so every round mixes topics.

Reading the file is the only I/O here, and it happens when load_history is
called, not at import.
"""

from __future__ import annotations

import json
import random
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal

from .scenario import DATA, SCENARIO_SIMULATION, YES_NO, read_option_support
from .simulate import CITY, OptionSupport, Support, district_area, jurisdictions
from .types import CategoryId, JurisdictionId, Question, QuestionId

HISTORY_SCHEMA = "delegation_history.v1"
HISTORY_PATH = DATA / "history_v1.json"

Fiscal = Literal["raises", "cuts"]
FISCAL: tuple[Fiscal, ...] = ("raises", "cuts")

# The public-spending dimension, first of the three issue dimensions
SPENDING = 0

# The day, counted from today, the city switched from voting directly to
# liquid delegation: shortly before the earliest dated delegation change
# (SimulationConfig.earliest_change) and the earliest closed paper
SWITCH_DAY = -340
# Past papers closed once a quarter for four years, the last a month before
# the switch
PAST_ROUNDS = 16
ROUND_SPACING = 91
LAST_ROUND = -370


class InvalidHistoryError(ValueError):
    """The history file breaks one of its rules."""


@dataclass(frozen=True)
class PastQuestion:
    """One question from the city's direct-voting years."""

    question: Question
    jurisdiction: JurisdictionId
    kind: str
    # What a Yes does to taxes or spending, where it does either
    fiscal: Fiscal | None
    support: Support
    # The drafting batch it came from
    batch: str


@dataclass(frozen=True)
class PastPaper:
    """One paper from the direct-voting years: city-wide or one district's."""

    id: str
    jurisdiction: JurisdictionId
    # The day it closed, counted from today
    closes: int
    questions: tuple[QuestionId, ...]


@dataclass(frozen=True)
class CityHistory:
    """The direct-voting years: the past questions, their papers and topics."""

    questions: tuple[PastQuestion, ...]
    papers: tuple[PastPaper, ...]
    # The pool categories each past question counts for: those the router
    # puts it under at the threshold, a category counting when any of its
    # wordings does
    topics: Mapping[QuestionId, frozenset[CategoryId]]
    switch_day: int = SWITCH_DAY


def date_papers(
    questions: Sequence[PastQuestion], seed: int
) -> tuple[PastPaper, ...]:
    """
    The papers the past questions were voted on, earliest first.

    Questions are dealt to PAST_ROUNDS rounds in a seeded order, so each
    round mixes topics. In each round the city-wide questions form one paper
    and each district's another; a paper keeps the questions in the order
    they were written.
    """
    written = {past.question.id: index for index, past in enumerate(questions)}
    order = list(questions)
    random.Random(f"{seed}:history-papers").shuffle(order)
    rounds: list[list[PastQuestion]] = [[] for _ in range(PAST_ROUNDS)]
    for index, past in enumerate(order):
        rounds[index % PAST_ROUNDS].append(past)

    places = jurisdictions(SCENARIO_SIMULATION)
    papers: list[PastPaper] = []
    for number, members in enumerate(rounds, start=1):
        closes = LAST_ROUND - (PAST_ROUNDS - number) * ROUND_SPACING
        for place in places:
            ids = tuple(
                past.question.id
                for past in sorted(members, key=lambda p: written[p.question.id])
                if past.jurisdiction == place
            )
            if ids:
                papers.append(PastPaper(f"past-{number:02d}-{place}", place, closes, ids))
    return tuple(papers)


def read_past_question(raw: Mapping[str, Any], batch: str) -> PastQuestion:
    """
    One past question from its written form.

    Raises:
        InvalidHistoryError: If a field is missing, the jurisdiction is
            unknown, a site lies outside its district, or the fiscal tag
            disagrees with the question's pull on public spending
    """
    qid = raw.get("id", "?")
    for field in ("id", "jurisdiction", "kind", "title", "summary", "support"):
        if field not in raw:
            raise InvalidHistoryError(f"Past question {qid!r} has no {field!r}")
    if "options" in raw or "ballot_type" in raw:
        raise InvalidHistoryError(f"Past question {qid!r}: past questions are yes/no")

    jurisdiction: JurisdictionId = raw["jurisdiction"]
    if jurisdiction not in jurisdictions(SCENARIO_SIMULATION):
        raise InvalidHistoryError(
            f"Past question {qid!r} has unknown jurisdiction {jurisdiction!r}"
        )

    yes = read_option_support(raw["support"])
    _check_support(qid, yes)
    if yes.site is not None and jurisdiction != CITY:
        x0, y0, x1, y1 = district_area(SCENARIO_SIMULATION, jurisdiction)
        x, y = yes.site
        if not (x0 <= x <= x1 and y0 <= y <= y1):
            raise InvalidHistoryError(
                f"Past question {qid!r} has a site outside {jurisdiction}"
            )

    fiscal = raw.get("fiscal")
    if fiscal is not None and fiscal not in FISCAL:
        raise InvalidHistoryError(
            f"Past question {qid!r} has unknown fiscal tag {fiscal!r}"
        )
    spending = yes.lean[SPENDING] if yes.lean else 0.0
    if fiscal == "raises" and spending <= 0:
        raise InvalidHistoryError(
            f"Past question {qid!r} raises taxes or spending "
            "but does not lean toward public spending"
        )
    if fiscal == "cuts" and spending >= 0:
        raise InvalidHistoryError(
            f"Past question {qid!r} cuts taxes or spending "
            "but does not lean against public spending"
        )

    return PastQuestion(
        question=Question(raw["id"], raw["title"], raw["summary"], YES_NO),
        jurisdiction=jurisdiction,
        kind=raw["kind"],
        fiscal=fiscal,
        support=Support({"yes": yes}),
        batch=batch,
    )


def _check_support(qid: str, yes: OptionSupport) -> None:
    dimensions = SCENARIO_SIMULATION.dimensions
    if len(yes.lean) != dimensions:
        raise InvalidHistoryError(
            f"Past question {qid!r} needs a lean on each of the "
            f"{dimensions} issue dimensions"
        )
    numbers = (yes.appeal, yes.local, *yes.lean)
    if any(abs(value) > 1 for value in numbers):
        raise InvalidHistoryError(
            f"Past question {qid!r} has a support number outside [-1, 1]"
        )


def load_history(path: Path = HISTORY_PATH) -> tuple[PastQuestion, ...]:
    """
    Every past question, in the order written.

    Raises:
        InvalidHistoryError: If the schema is not the expected one, a
            question breaks a rule, or two questions share an id
    """
    raw: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
    if raw.get("schema") != HISTORY_SCHEMA:
        raise InvalidHistoryError(f"{path.name}: expected schema {HISTORY_SCHEMA!r}")
    past: list[PastQuestion] = []
    seen: set[str] = set()
    for batch in raw["batches"]:
        for measure in batch["measures"]:
            question = read_past_question(measure, batch["id"])
            if question.question.id in seen:
                raise InvalidHistoryError(
                    f"Past question id {question.question.id!r} is used twice"
                )
            seen.add(question.question.id)
            past.append(question)
    return tuple(past)
