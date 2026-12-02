"""
Choosing delegates by record, in the app's city.

Port Alder voted directly for its first years (delegation/history.py). When
it switched to liquid delegation, every resident who delegates chose, for each
category they hand over, the resident whose past votes agree with theirs
most. This module applies the study's rule to that history, with the
study's own functions (delegation/comparison/choice.py, imported and not
changed):

  - A past question counts for a category when the router puts it under the
    category's topic at the threshold: the pool category or any other
    wording of it (CityHistory.topics).
  - A category with fewer than MIN_OWN_RECORD past questions of its own uses
    the record of the broad category it sits inside, the one with the
    longest record. A category inside nothing uses its own record, however
    short.
  - Agreement is counted as in the study: the trials are the voter's own
    past ballots in the record, a match is a candidate who cast the same
    ballot, and a candidate's absence counts as a miss. Candidates are
    ranked by the lower end of the 80% credible interval, then the posterior
    mean, then a seeded tie key. The candidates are the city's residents:
    people outside the city have no record.
  - A voter with no ballot of their own in a record keeps the category.
  - The acceptance level is calibrated as in the study: the highest level at
    which overhead on the history is at most CAP. Overhead is counted in
    past decisions, as the study's is: of the past questions each resident
    was issued in the categories they consider handing over (a category's
    own questions, not its fallback record), the share they would have
    decided themself. A category with few past questions of its own weighs
    little. The residents who keep every decision are not counted: they
    never consider handing anything over.
  - Everyone chooses at once, from the same history. The network's creation
    check (graph.add_delegation) refuses a delegation that would close a
    loop within one category, so delegations are entered strongest match
    first and the weaker side of such a loop keeps the category. The
    calibration counts those refusals, so the overhead it reports is the
    network's. (The study leaves such loops to the loop rule instead; the
    app's network does not allow them.)

Someone outside the simulated residents (the viewer) is ranked the same
way against them (`recommend`): for a category's record when they hand it
over, or for every past question when they choose one proxy for
everything.

Limits: one seeded toy history, and the record mixes political agreement with
attendance, as the study's does.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import TYPE_CHECKING

import numpy as np

from .comparison.choice import Agreement, agreement, tie_key
from .comparison.population import NO, NOT_CAST, YES, BoolArray, FloatArray, VoteArray
from .types import Category, CategoryId, Delegation, PersonId, QuestionId

if TYPE_CHECKING:
    from .history import CityHistory

# A category needs this many past questions of its own to be judged on them
MIN_OWN_RECORD = 10
# At most this share of the pairs residents consider may stay with them (the
# study's overhead cap)
CAP = 0.10

__all__ = [
    "CAP",
    "MIN_OWN_RECORD",
    "NO",
    "NOT_CAST",
    "YES",
    "CategoryRecord",
    "Match",
    "PastVotes",
    "RecordChoice",
    "category_records",
    "choose_by_record",
    "recommend",
]


@dataclass(frozen=True, eq=False)
class PastVotes:
    """Every resident's own ballots on the past questions."""

    # Rows: the city's residents, the viewer excluded
    people: tuple[PersonId, ...]
    # Columns: the past questions, in the history's order
    questions: tuple[QuestionId, ...]
    # YES, NO or NOT_CAST; a question not issued to a person is NOT_CAST
    votes: VoteArray
    # True where the question was issued to the person (their jurisdiction)
    issued: BoolArray

    def ballot(self, person: PersonId, question: QuestionId) -> int:
        """YES, NO or NOT_CAST; NOT_CAST for anyone without a record."""
        if person not in self.people:
            return NOT_CAST
        row = self.people.index(person)
        return int(self.votes[row, self.questions.index(question)])


@dataclass(frozen=True)
class CategoryRecord:
    """The past questions a category's delegate is chosen on."""

    # The pool category the category is a wording of (itself if it is one)
    topic: CategoryId
    # The topic whose questions are used: the topic, or the broad category
    # it sits inside when its own record is short
    source: CategoryId
    questions: tuple[QuestionId, ...]
    # The topic's own past questions: the decisions the category covered
    own: tuple[QuestionId, ...]


def category_records(
    history: CityHistory,
    categories: Sequence[Category],
    wording_of: Mapping[CategoryId, CategoryId],
    nesting: Sequence[tuple[CategoryId, CategoryId]],
    minimum: int = MIN_OWN_RECORD,
) -> dict[CategoryId, CategoryRecord]:
    """
    The record each category's delegate is chosen on.

    Args:
        history: The past questions and the topics each counts for
        categories: Every category, other wordings included
        wording_of: The pool category each other wording is a wording of
        nesting: (narrow, broad) pairs: the first category sits inside the
            second
        minimum: The own record a category needs to be used on its own
    """
    order = [past.question.id for past in history.questions]
    by_topic: dict[CategoryId, list[QuestionId]] = {}
    for question in order:
        for topic in history.topics.get(question, frozenset()):
            by_topic.setdefault(topic, []).append(question)

    pool = [c.id for c in categories if c.id not in wording_of]
    rank = {category: index for index, category in enumerate(pool)}
    outer: dict[CategoryId, list[CategoryId]] = {}
    for narrow, broad in nesting:
        # Pool categories only: a wording sits where its pool category does
        if narrow in rank and broad in rank:
            outer.setdefault(narrow, []).append(broad)

    def record_of(topic: CategoryId) -> CategoryRecord:
        own = tuple(by_topic.get(topic, ()))
        parents = outer.get(topic, [])
        if len(own) >= minimum or not parents:
            return CategoryRecord(topic, topic, own, own)
        # The broad category with the longest record; ties to pool order
        source = min(parents, key=lambda p: (-len(by_topic.get(p, ())), rank[p]))
        return CategoryRecord(topic, source, tuple(by_topic.get(source, ())), own)

    return {
        category.id: record_of(wording_of.get(category.id, category.id))
        for category in categories
    }


@dataclass(frozen=True, eq=False)
class RecordChoice:
    """Who each delegating resident chose, and the level they chose at."""

    # The calibrated acceptance level and the overhead it gives
    acceptance: float
    overhead: float
    # False when no level keeps overhead within the cap; the level with the
    # lowest overhead is then used, as in the study
    feasible: bool
    # The (resident, category) pairs residents considered handing over
    considered: int
    # The past decisions in those pairs: (resident, past question) pairs,
    # counted once for each considered category the question is about
    decisions: int
    # Delegations to enter, strongest match first
    chosen: tuple[Delegation, ...]
    # Cleared the level but would have closed a loop within the category
    refused: tuple[Delegation, ...]
    people: tuple[PersonId, ...]
    records: Mapping[CategoryId, CategoryRecord]
    agreements: Mapping[CategoryId, Agreement]
    # The seeded tie key the ranking used
    ties: FloatArray

    def lower(self, person: PersonId, category: CategoryId, candidate: PersonId) -> float:
        """The lower bound of a person's agreement with a candidate on a category's record."""
        a = self.agreements[self.records[category].source]
        return float(a.lower[self.people.index(person), self.people.index(candidate)])

    def ranked(self, person: PersonId, category: CategoryId) -> list[PersonId]:
        """
        The candidates for a person's category, best first, who clear the
        acceptance level. Empty for anyone with no ballot in the record.
        """
        if person not in self.people:
            return []
        row = self.people.index(person)
        a = self.agreements[self.records[category].source]
        if a.trials[row].max(initial=0) == 0:
            return []
        return [
            self.people[int(c)]
            for c in a.ranking(row, self.ties)
            if a.lower[row, int(c)] >= self.acceptance
        ]



def choose_by_record(
    votes: PastVotes,
    records: Mapping[CategoryId, CategoryRecord],
    considered: Sequence[tuple[PersonId, Category]],
    seed: int,
    cap: float = CAP,
) -> RecordChoice:
    """
    Choose every considered delegation at once, at the calibrated level.

    Args:
        votes: The residents' own past ballots
        records: Each category's record (category_records)
        considered: (resident, category) pairs residents would hand over if a
            good enough candidate exists, in the order they were drawn
        seed: The tie key's seed
        cap: The highest share of considered pairs that may stay with the
            resident
    """
    if not 0.0 <= cap <= 1.0:
        raise ValueError("cap must be in [0, 1]")
    people = votes.people
    index = {person: row for row, person in enumerate(people)}
    column = {question: col for col, question in enumerate(votes.questions)}
    ties = tie_key(seed, len(people))

    agreements: dict[CategoryId, Agreement] = {}
    for record in records.values():
        if record.source not in agreements:
            columns = [column[q] for q in record.questions]
            agreements[record.source] = agreement(votes.votes[:, columns])

    # Each considered pair's past decisions, best candidate, and that
    # candidate's lower bound
    total = 0
    drafted: list[tuple[float, int, str, int, PersonId, Category, PersonId]] = []
    for person, category in considered:
        row = index.get(person)
        if row is None:
            continue  # no record in the city, and no past decisions
        record = records[category.id]
        weight = int(votes.issued[row, [column[q] for q in record.own]].sum())
        total += weight
        a = agreements[record.source]
        if a.trials[row].max(initial=0) == 0:
            continue  # no ballot of their own in the record: they keep it
        ranked = a.ranking(row, ties)
        if not len(ranked):
            continue
        top = int(ranked[0])
        drafted.append(
            (
                float(a.lower[row, top]),
                row,
                category.id,
                weight,
                person,
                category,
                people[top],
            )
        )
    # Strongest match first; ties by resident order, then category id
    drafted.sort(key=lambda entry: (-entry[0], entry[1], entry[2]))

    # The creation check, per category, as delegations are entered in order
    held: dict[CategoryId, dict[PersonId, PersonId]] = {}
    refused_flags: list[bool] = []
    for _, _, category_id, _, person, _, delegate in drafted:
        chain = held.setdefault(category_id, {})
        current: PersonId | None = delegate
        walked: set[PersonId] = set()
        closes = False
        while current is not None and current not in walked:
            if current == person:
                closes = True
                break
            walked.add(current)
            current = chain.get(current)
        refused_flags.append(closes)
        if not closes:
            chain[person] = delegate

    level, overhead, feasible = _calibrate(
        [entry[0] for entry in drafted],
        [entry[3] for entry in drafted],
        refused_flags,
        total,
        cap,
    )
    chosen: list[Delegation] = []
    refused: list[Delegation] = []
    for entry, was_refused in zip(drafted, refused_flags):
        bound, _, _, _, person, category, delegate = entry
        if bound < level:
            break
        (refused if was_refused else chosen).append(Delegation(person, category.id, delegate))
    return RecordChoice(
        acceptance=level,
        overhead=overhead,
        feasible=feasible,
        considered=len(considered),
        decisions=total,
        chosen=tuple(chosen),
        refused=tuple(refused),
        people=people,
        records=dict(records),
        agreements=agreements,
        ties=ties,
    )


@dataclass(frozen=True)
class Match:
    """One resident's agreement with someone's past ballots on a record."""

    person: PersonId
    # Past questions in the record on which they cast the same ballot
    agreed: int
    # The ranked person's own ballots in the record: a resident's absence
    # counts as a miss, so this is the same for every resident
    votes: int
    # Lower end of the 80% central credible interval for agreement
    lower: float


def recommend(
    votes: PastVotes,
    own: VoteArray,
    questions: Sequence[QuestionId],
    seed: int,
    limit: int | None = None,
) -> list[Match]:
    """
    The residents whose past ballots agree most with one person's own, as
    a delegating resident ranks them (`RecordChoice.ranked`).

    Args:
        votes: The residents' past ballots
        own: The person's ballots, one per past question in `votes`' order
            (YES, NO or NOT_CAST); they are not one of the residents
        questions: The record: the past questions agreement is counted on
        seed: Seeds the tie key between equally ranked residents
        limit: At most this many, best first

    Returns:
        Best first: lower bound, then posterior mean, then a seeded tie key.
        Empty when the person cast no ballot in the record, since nothing
        then tells the residents apart.
    """
    if own.shape != (len(votes.questions),):
        raise ValueError("own needs one ballot per past question")
    column = {question: col for col, question in enumerate(votes.questions)}
    columns = [column[q] for q in questions]
    # The person is row 0, ahead of every resident
    stacked = np.vstack([own[None, columns], votes.votes[:, columns]]).astype(np.int8)
    a = agreement(stacked)
    if int(a.trials[0].max(initial=0)) == 0:
        return []
    ranked = a.ranking(0, tie_key(seed, len(votes.people) + 1))
    if limit is not None:
        ranked = ranked[:limit]
    return [
        Match(
            person=votes.people[int(c) - 1],
            agreed=int(a.matches[0, int(c)]),
            votes=int(a.trials[0, int(c)]),
            lower=float(a.lower[0, int(c)]),
        )
        for c in ranked
    ]


def _calibrate(
    bounds: Sequence[float],
    weights: Sequence[int],
    refused: Sequence[bool],
    total: int,
    cap: float,
) -> tuple[float, float, bool]:
    """
    The highest level whose overhead is at most the cap.

    `bounds` are the best candidates' lower bounds, strongest first, and
    `weights` each pair's past decisions; `total` is the past decisions of
    every considered pair. At a level L the pairs with a bound of at least L
    delegate, minus those the creation check refuses; every other pair's
    decisions stay with its resident. The pairs that delegate at L are a
    prefix of the order, so a refusal does not depend on L and overhead only
    falls as L falls. Level 1 delegates nothing (no lower bound reaches it).
    """
    if total == 0:
        return 1.0, 0.0, True
    if cap >= 1.0:
        return 1.0, 1.0, True
    delegated = 0
    best: tuple[float, float] = (1.0, 1.0)  # (level, overhead) with nothing delegated
    position = 0
    while position < len(bounds):
        level = bounds[position]
        while position < len(bounds) and bounds[position] == level:
            delegated += 0 if refused[position] else weights[position]
            position += 1
        overhead = 1.0 - delegated / total
        if overhead <= cap + 1e-12:
            return level, overhead, True
        if overhead < best[1]:
            best = (level, overhead)
    return best[0], best[1], False
