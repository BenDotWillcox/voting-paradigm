"""Choose Port Alder's delegates and proxies from the pre-delegation record.

A resident compares the best candidate with their own representative, on
their own direct votes. Topic wordings share a topic's evidence. A proxy
uses every past question once, including questions that fit several topics.
The same scorer supplies the Hub's recommendations.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import TYPE_CHECKING

from .advice import score_record
from .comparison.choice import tie_key
from .comparison.population import NO, NOT_CAST, YES, BoolArray, VoteArray
from .types import Category, CategoryId, Delegation, PersonId, QuestionId

if TYPE_CHECKING:
    from .history import CityHistory

__all__ = [
    "NO", "NOT_CAST", "YES", "CategoryRecord", "PastVotes", "RecordChoice",
    "category_records", "choose_by_record", "personal_proxies",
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
    own: tuple[QuestionId, ...]


def category_records(
    history: CityHistory,
    categories: Sequence[Category],
    wording_of: Mapping[CategoryId, CategoryId],
) -> dict[CategoryId, CategoryRecord]:
    """Keep even a short or empty topic on its own questions, in ballot order."""
    by_topic: dict[CategoryId, list[QuestionId]] = {}
    for item in history.questions:
        question = item.question.id
        for topic in history.topics.get(question, frozenset()):
            by_topic.setdefault(topic, []).append(question)
    records = {}
    for category in categories:
        topic = wording_of.get(category.id, category.id)
        records[category.id] = CategoryRecord(topic, tuple(by_topic.get(topic, ())))
    return records


@dataclass(frozen=True)
class RecordChoice:
    """Decisions about the topics residents considered, before example links to the viewer."""

    considered: int
    no_record: int
    no_improvement: int
    chosen: tuple[Delegation, ...]
    records: Mapping[CategoryId, CategoryRecord]
    rankings: Mapping[tuple[PersonId, CategoryId], tuple[PersonId, ...]]
    best_count: Mapping[tuple[PersonId, CategoryId], int]

    def ranked(
        self, person: PersonId, category: CategoryId, *, best_only: bool = False
    ) -> list[PersonId]:
        """Qualifying candidates, optionally restricted to those tied for first."""
        pair = (person, category)
        ranked = self.rankings.get(pair, ())
        return list(ranked[:self.best_count[pair]] if ranked and best_only else ranked)


def choose_by_record(
    votes: PastVotes,
    records: Mapping[CategoryId, CategoryRecord],
    considered: Sequence[tuple[PersonId, Category]],
    seed: int,
    representatives: Mapping[PersonId, PersonId],
    office_votes: Mapping[PersonId, VoteArray],
) -> RecordChoice:
    """Everyone chooses at once. Only a strict improvement permits a handoff."""
    people = votes.people
    index = {person: row for row, person in enumerate(people)}
    ties = tie_key(seed, len(people))
    # Fit the priors just once per distinct record. Keep only the qualifying
    # rankings that can be used by the city, not one full matrix per topic.
    groups: dict[tuple[QuestionId, ...], list[tuple[int, CategoryId]]] = {}
    for person, category in considered:
        if person not in index or representatives[person] == person:
            continue
        questions = records[category.id].own
        groups.setdefault(questions, []).append((index[person], category.id))

    no_record = no_improvement = 0
    rankings: dict[tuple[PersonId, CategoryId], tuple[PersonId, ...]] = {}
    best_count: dict[tuple[PersonId, CategoryId], int] = {}
    drafted: list[tuple[float, int, CategoryId, PersonId]] = []
    for questions, pairs in groups.items():
        scores = score_record(votes, questions, representatives, office_votes)
        for row, category_id in pairs:
            if not scores.trials[row]:
                no_record += 1
                continue
            order = scores.ranking(row, ties)
            if not len(order):
                no_improvement += 1
                continue
            person = people[row]
            ranked = tuple(people[i] for i in order)
            rankings[person, category_id] = ranked
            best = scores.candidates[row, order[0]]
            best_count[person, category_id] = int((scores.candidates[row, order] == best).sum())
            gain = float(best - scores.baseline[row])
            drafted.append((-gain, row, category_id, ranked[0]))

    # Preserve the seeded order by gain, including when residents choose
    # each other. The first direct voter is determined per question.
    chosen = tuple(
        Delegation(people[row], category_id, delegate)
        for _, row, category_id, delegate in sorted(drafted)
    )

    return RecordChoice(
        considered=sum(map(len, groups.values())),
        no_record=no_record,
        no_improvement=no_improvement,
        chosen=chosen,
        records=records,
        rankings=rankings,
        best_count=best_count,
    )


def personal_proxies(
    past: PastVotes,
    own: VoteArray,
    viewer: PersonId,
    seed: int,
    choosing: set[PersonId],
    representatives: Mapping[PersonId, PersonId],
    office_votes: Mapping[PersonId, VoteArray],
) -> dict[PersonId, PersonId]:
    """Apply the same comparison once to the whole record, allowing proxy loops.

    Everyone can consider the viewer with a published record. The nine
    example topic links do not govern eligibility for a personal proxy.
    """
    people = (viewer, *past.people)
    scores = score_record(
        past, past.questions, representatives, office_votes, (own, representatives[viewer])
    )
    ties = tie_key(seed, len(people))
    proxies: dict[PersonId, PersonId] = {}
    for row, person in enumerate(past.people, 1):
        if person not in choosing:
            continue
        for candidate in scores.ranking(row, ties):
            if candidate == 0 and not scores.trials[0]:
                continue
            proxies[person] = people[candidate]
            break
    return proxies
