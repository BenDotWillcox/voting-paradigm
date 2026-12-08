"""
The model card's measures, for one arrangement on one city at one level of
the dial, and their summaries across cities.

Model card (prompts/demo-5-model.md), "Measures" and "Scenarios". Every
measure is kept as whole-number counts, so a city's record is exact and
summaries rebuild byte for byte; the shares are read from the counts
(`values`).

  - Stand-in fidelity (lead measure): on the questions a resident does not
    vote on, the share where the ballot counted for them matches what they
    would have chosen. A resident's own vote is their casting under the
    arrangement: under direct democracy every resident's own rate; under 2
    to 5 representatives at the office-holder rate. With everyone voting
    there are no such questions and it is not applicable.
  - Fidelity, and the shares with no ballot and with a ballot against the
    resident, over all questions.
  - Delegation reach: the share of resident-topics delegated.
  - Bundling: per resident who delegates, how many different people their
    delegated topics go to, and the share going to their most-used delegate.
  - Against arrangement 3: on the questions a resident does not vote on and
    whose topic they delegated, arrangement 3's outcome (a matching ballot,
    one against them, none) against this arrangement's; per delegated
    resident-topic, whether stand-in fidelity falls, stays or rises; both by
    the length of the resident's own record on the topic. And per resident,
    over all their questions, whether stand-in fidelity falls.
  - Overhead, described: a loop that comes back to you, and others' votes
    that reach you, apart and together.
  - Concentration: the largest single decider's share of a question's votes
    (of all residents, as in v1), on average and at a city's worst question.
  - Lost delegated votes and loops.
  - Outcome agreement with the full-turnout winner.
  - The low end: stand-in fidelity for residents with a light record (under
    a tenth of past questions) and with none.
  - The published check on choosing: for the delegates chosen, the estimate
    chosen by beside the agreement delivered on the scored questions, read
    the way the estimate counts it (the delegate's ballot; when they skip,
    the representative's under the representative fallback, a miss under
    the abstention fallback).

Summaries across cities (card, "Scenarios"): the mean of city values, the
uncertainty of that mean (labelled as such), and the middle 95% of city
values; differences between arrangements are taken city by city.
"""

from __future__ import annotations

import math
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Final

import numpy as np
import numpy.typing as npt
from scipy.stats import t as student_t

from ..comparison.choice import KEEP
from ..comparison.population import NOT_CAST, BoolArray, IntArray, VoteArray
from .arrangements import DIRECT, FULL_TURNOUT, REPRESENTATIVE_WITH_DIRECT, Result
from .city import City
from .estimates import FALLBACK_REPRESENTATIVE, Choice
from .resolve import NOBODY

# Lower edges of the record-length bins: a resident's own past votes on the
# topic (none, 1 to 4, 5 to 9, 10 to 24, 25 or more)
RECORD_BINS: Final = (0, 1, 5, 10, 25)
BIN_LABELS: Final = ("0", "1-4", "5-9", "10-24", "25+")
# The three outcomes of a question for a resident
OUTCOMES: Final = ("matching", "against", "none")
# Falls, stays the same, rises
CHANGES: Final = ("falls", "same", "rises")


@dataclass(frozen=True)
class Tally:
    """Outcomes over a set of resident-question pairs."""

    pairs: int
    matching: int
    against: int
    none: int


@dataclass(frozen=True)
class Versus:
    """This arrangement against arrangement 3 (representative with direct voting)."""

    # [bin][arrangement 3's outcome][this arrangement's outcome]: questions a
    # resident does not vote on whose topic they delegated
    table: tuple[tuple[tuple[int, ...], ...], ...]
    # [bin][falls, same, rises]: delegated resident-topics with at least one
    # question the resident does not vote on
    topics: tuple[tuple[int, ...], ...]
    # [falls, same, rises]: residents with at least one such question, over
    # all their questions
    residents: tuple[int, ...]


@dataclass(frozen=True)
class Bundling:
    """Residents who delegate, by how many topics they delegate."""

    # [delegated topics][different delegates]
    distinct: tuple[tuple[int, ...], ...]
    # [delegated topics][topics going to their most-used delegate]
    top: tuple[tuple[int, ...], ...]


@dataclass(frozen=True)
class Calibration:
    """The estimate chosen by beside the agreement delivered, summed."""

    # Delegated resident-topics, and over them the chosen delegate's
    # estimate and delivered agreement, and the representative's
    delegated: int
    candidate_estimate: float
    candidate_delivered: float
    representative_estimate: float
    representative_delivered: float
    # Resident-topics the resident could rank candidates on, and over them
    # the representative's estimate and delivered agreement
    ranked: int
    ranked_representative_estimate: float
    ranked_representative_delivered: float


@dataclass(frozen=True)
class ArrangementMeasures:
    """Every measure for one arrangement on one city at one level, as counts."""

    arrangement: str
    people: int
    questions: int
    # All resident-question pairs, and those where the resident does not vote
    all: Tally
    stand_in: Tally
    # The low end: stand-in pairs of residents with a light record, and with none
    light_residents: int
    light_stand_in: Tally
    empty_residents: int
    empty_stand_in: Tally
    # Delegation reach
    resident_topics: int
    delegated_topics: int
    # Overhead: pairs where the resident's vote would loop back to them,
    # where someone else's vote reached them, and either
    looped: int
    reached: int
    overhead: int
    # Delegated votes: handed on, finding nobody who voted, of those ending
    # with no ballot, and ending on a loop; pairs on a loop; loops summed
    # over questions
    handed: int
    failed: int
    lost: int
    loop_end: int
    on_loop: int
    loops: int
    # Concentration: the largest number of votes one decider decided on a
    # question, summed over questions, and at the worst question
    largest_sum: int
    largest_max: int
    # Questions whose winner is the full-turnout winner
    agree: int
    # For the arrangements with delegates
    bundling: Bundling | None = None
    versus: Versus | None = None
    calibration: Calibration | None = None


def _outcome(counted: VoteArray, sincere: VoteArray) -> IntArray:
    """0 matching, 1 against, 2 no ballot."""
    return np.asarray(
        np.where(counted == NOT_CAST, 2, np.where(counted == sincere, 0, 1)), dtype=np.int64
    )


def _tally(outcome: IntArray, mask: BoolArray) -> Tally:
    counts = np.bincount(outcome[mask], minlength=3)
    return Tally(int(mask.sum()), int(counts[0]), int(counts[1]), int(counts[2]))


def record_lengths(city: City) -> IntArray:
    """[resident, topic]: the resident's own past votes on the topic."""
    cast = city.record != NOT_CAST
    topic = city.population.history.dimension
    lengths = np.zeros((city.size, city.topics), dtype=np.int64)
    for k in range(city.topics):
        lengths[:, k] = cast[:, topic == k].sum(axis=1)
    return lengths


def record_bin(lengths: IntArray) -> IntArray:
    """The bin of each record length (`RECORD_BINS`)."""
    return np.asarray(np.searchsorted(np.asarray(RECORD_BINS), lengths, side="right") - 1)


def voted(city: City, arrangement: str) -> BoolArray:
    """[resident, question]: who casts their own ballot under the arrangement."""
    if arrangement == FULL_TURNOUT:
        return np.ones(city.sincere.shape, dtype=np.bool_)
    if arrangement == DIRECT:
        return city.direct_casts
    return city.casts


def _changes(this: IntArray, base: IntArray) -> tuple[int, int, int]:
    return (int((this < base).sum()), int((this == base).sum()), int((this > base).sum()))


def _versus(city: City, choice: Choice, outcome: IntArray, base: IntArray) -> Versus:
    stand_in = ~city.casts
    topic = city.topic_of
    delegated = choice.delegate[:, topic] != KEEP
    bins = record_bin(record_lengths(city))
    bin_of = bins[:, topic]
    table = np.zeros((len(RECORD_BINS), 3, 3), dtype=np.int64)
    pairs = stand_in & delegated
    np.add.at(table, (bin_of[pairs], base[pairs], outcome[pairs]), 1)

    topics = np.zeros((len(RECORD_BINS), 3), dtype=np.int64)
    this_match = (outcome == 0) & stand_in
    base_match = (base == 0) & stand_in
    for k in range(city.topics):
        columns = topic == k
        questions = stand_in[:, columns].sum(axis=1)
        held = (choice.delegate[:, k] != KEEP) & (questions > 0)
        this_k = this_match[:, columns].sum(axis=1)[held]
        base_k = base_match[:, columns].sum(axis=1)[held]
        for b in range(len(RECORD_BINS)):
            in_bin = bins[held, k] == b
            topics[b] += _changes(this_k[in_bin], base_k[in_bin])

    anyone = stand_in.any(axis=1)
    residents = _changes(this_match.sum(axis=1)[anyone], base_match.sum(axis=1)[anyone])
    return Versus(
        table=tuple(tuple(tuple(int(x) for x in row) for row in grid) for grid in table),
        topics=tuple(tuple(int(x) for x in row) for row in topics),
        residents=residents,
    )


def _bundling(city: City, choice: Choice) -> Bundling:
    size = city.topics + 1
    distinct = np.zeros((size, size), dtype=np.int64)
    top = np.zeros((size, size), dtype=np.int64)
    for row in choice.delegate:
        chosen = row[row != KEEP]
        if chosen.size == 0:
            continue
        _, counts = np.unique(chosen, return_counts=True)
        distinct[chosen.size, counts.size] += 1
        top[chosen.size, counts.max()] += 1
    return Bundling(
        distinct=tuple(tuple(int(x) for x in row) for row in distinct),
        top=tuple(tuple(int(x) for x in row) for row in top),
    )


def delivered_agreement(city: City, choice: Choice) -> tuple[np.ndarray, np.ndarray]:
    """
    [resident, topic]: on the scored questions of each topic, the share
    where the chosen delegate delivers a matching ballot, read the way the
    estimate counts it (NaN where the resident delegated nobody), and the
    share where the resident's representative does.
    """
    sincere = city.sincere
    casts = city.casts
    topic = city.topic_of
    people = np.arange(city.size)
    rep = city.representative
    rep_ballot = np.where(casts[rep], sincere[rep], NOT_CAST)
    rep_match = rep_ballot == sincere
    delegate_share = np.full((city.size, city.topics), np.nan, dtype=np.float64)
    rep_share = np.empty((city.size, city.topics), dtype=np.float64)
    for k in range(city.topics):
        columns = np.flatnonzero(topic == k)
        rep_share[:, k] = rep_match[:, columns].mean(axis=1)
        holders = people[choice.delegate[:, k] != KEEP]
        if holders.size == 0:
            continue
        d = choice.delegate[holders, k]
        ballot = np.where(casts[d][:, columns], sincere[d][:, columns], NOT_CAST)
        if choice.fallback == FALLBACK_REPRESENTATIVE:
            ballot = np.where(ballot == NOT_CAST, rep_ballot[holders][:, columns], ballot)
        delegate_share[holders, k] = (ballot == sincere[holders][:, columns]).mean(axis=1)
    return delegate_share, rep_share


def _calibration(city: City, choice: Choice) -> Calibration:
    delivered, rep_delivered = delivered_agreement(city, choice)
    held = choice.delegate != KEEP
    ranked = np.isfinite(choice.candidate_estimate)
    return Calibration(
        delegated=int(held.sum()),
        candidate_estimate=float(choice.candidate_estimate[held].sum()),
        candidate_delivered=float(delivered[held].sum()),
        representative_estimate=float(choice.representative_estimate[held].sum()),
        representative_delivered=float(rep_delivered[held].sum()),
        ranked=int(ranked.sum()),
        ranked_representative_estimate=float(choice.representative_estimate[ranked].sum()),
        ranked_representative_delivered=float(rep_delivered[ranked].sum()),
    )


def measure(
    city: City, result: Result, *, reference: Result, base: Result
) -> ArrangementMeasures:
    """
    Every measure for one arrangement.

    Args:
        city: The city at one level of the dial
        result: The arrangement's result
        reference: The full-turnout result, for outcome agreement
        base: Arrangement 3's result, for the comparison against it
    """
    resolution = result.resolution
    sincere = city.sincere
    people, questions = sincere.shape
    outcome = _outcome(resolution.counted, sincere)
    everyone = np.ones((people, questions), dtype=np.bool_)
    stand_in = ~voted(city, result.arrangement)
    cast = city.record != NOT_CAST
    light = city.light_record
    empty = ~cast.any(axis=1)

    largest = np.zeros(questions, dtype=np.int64)
    for q in range(questions):
        deciders = resolution.decider[:, q]
        deciders = deciders[deciders != NOBODY]
        if deciders.size:
            largest[q] = np.bincount(deciders).max()

    choice = result.choice
    bundling = versus = calibration = None
    delegated_topics = 0
    if choice is not None:
        delegated_topics = int((choice.delegate != KEEP).sum())
        bundling = _bundling(city, choice)
        versus = _versus(city, choice, outcome, _outcome(base.resolution.counted, sincere))
        calibration = _calibration(city, choice)

    return ArrangementMeasures(
        arrangement=result.arrangement,
        people=people,
        questions=questions,
        all=_tally(outcome, everyone),
        stand_in=_tally(outcome, stand_in),
        light_residents=int(light.sum()),
        light_stand_in=_tally(outcome, stand_in & light[:, None]),
        empty_residents=int(empty.sum()),
        empty_stand_in=_tally(outcome, stand_in & empty[:, None]),
        resident_topics=people * city.topics,
        delegated_topics=delegated_topics,
        looped=int(resolution.looped.sum()),
        reached=int(resolution.reached.sum()),
        overhead=int((resolution.looped | resolution.reached).sum()),
        handed=int(resolution.handed.sum()),
        failed=int(resolution.failed.sum()),
        lost=int((resolution.failed & (resolution.counted == NOT_CAST)).sum()),
        loop_end=int(resolution.loop_end.sum()),
        on_loop=int(resolution.on_loop.sum()),
        loops=int(resolution.loops.sum()),
        largest_sum=int(largest.sum()),
        largest_max=int(largest.max(initial=0)),
        agree=sum(a == b for a, b in zip(result.winners, reference.winners, strict=True)),
        bundling=bundling,
        versus=versus,
        calibration=calibration,
    )


def measure_all(city: City, results: Mapping[str, Result]) -> dict[str, ArrangementMeasures]:
    """Every measure for every result of one level (`run_model`)."""
    reference = results[FULL_TURNOUT]
    base = results[REPRESENTATIVE_WITH_DIRECT]
    return {
        name: measure(city, result, reference=reference, base=base)
        for name, result in results.items()
    }


def _share(part: int | float, whole: int | float) -> float:
    return float(part) / float(whole) if whole else math.nan


def values(m: ArrangementMeasures) -> dict[str, float]:
    """
    The measures as shares, by name. A share whose denominator is empty is
    NaN: not applicable (stand-in fidelity with everyone voting) or, for a
    group, nobody in it.
    """
    pairs = m.people * m.questions
    out: dict[str, float] = {
        "stand_in_fidelity": _share(m.stand_in.matching, m.stand_in.pairs),
        "stand_in_against": _share(m.stand_in.against, m.stand_in.pairs),
        "stand_in_none": _share(m.stand_in.none, m.stand_in.pairs),
        "fidelity": _share(m.all.matching, m.all.pairs),
        "against": _share(m.all.against, m.all.pairs),
        "none": _share(m.all.none, m.all.pairs),
        "stand_in_share": _share(m.stand_in.pairs, m.all.pairs),
        "light_record_share": _share(m.light_residents, m.people),
        "light_record_stand_in_fidelity": _share(m.light_stand_in.matching, m.light_stand_in.pairs),
        "empty_record_share": _share(m.empty_residents, m.people),
        "empty_record_stand_in_fidelity": _share(m.empty_stand_in.matching, m.empty_stand_in.pairs),
        "reach": _share(m.delegated_topics, m.resident_topics),
        "overhead_looped": _share(m.looped, pairs),
        "overhead_reached": _share(m.reached, pairs),
        "overhead": _share(m.overhead, pairs),
        "handed_share": _share(m.handed, pairs),
        "failed_share": _share(m.failed, m.handed),
        "lost_share": _share(m.lost, m.handed),
        "loop_end_share": _share(m.loop_end, m.handed),
        "loop_share": _share(m.on_loop, pairs),
        "loops_per_question": _share(m.loops, m.questions),
        "largest_share_mean": _share(m.largest_sum, m.people * m.questions),
        "largest_share_worst": _share(m.largest_max, m.people),
        "outcome_agreement": _share(m.agree, m.questions),
    }
    if m.bundling is not None:
        distinct = np.asarray(m.bundling.distinct)
        top = np.asarray(m.bundling.top)
        delegators = int(distinct.sum())
        held = np.arange(distinct.shape[0])
        out["delegators_share"] = _share(delegators, m.people)
        out["bundling_distinct"] = _share(
            float((distinct * np.arange(distinct.shape[1])[None, :]).sum()), delegators
        )
        with np.errstate(divide="ignore", invalid="ignore"):
            to_top = np.arange(top.shape[1])[None, :] / held[:, None]
            shares = np.where(held[:, None] > 0, to_top, 0)
        out["bundling_top_share"] = _share(float((top * shares).sum()), delegators)
    if m.versus is not None:
        table = np.asarray(m.versus.table)
        delegated_pairs = int(table.sum())
        out["versus_delegated_stand_in_share"] = _share(delegated_pairs, m.stand_in.pairs)
        out["versus_against_to_matching"] = _share(int(table[:, 1, 0].sum()), delegated_pairs)
        out["versus_matching_to_against"] = _share(int(table[:, 0, 1].sum()), delegated_pairs)
        out["versus_matching_to_none"] = _share(int(table[:, 0, 2].sum()), delegated_pairs)
        out["versus_none_to_matching"] = _share(int(table[:, 2, 0].sum()), delegated_pairs)
        for b, label in enumerate(BIN_LABELS):
            pairs_b = int(table[b].sum())
            out[f"versus_against_to_matching_{label}"] = _share(int(table[b, 1, 0]), pairs_b)
            out[f"versus_matching_to_against_{label}"] = _share(int(table[b, 0, 1]), pairs_b)
            topics_b = m.versus.topics[b]
            out[f"versus_topics_fall_{label}"] = _share(topics_b[0], sum(topics_b))
        topics = np.asarray(m.versus.topics).sum(axis=0)
        out["versus_topics_fall"] = _share(int(topics[0]), int(topics.sum()))
        out["versus_topics_rise"] = _share(int(topics[2]), int(topics.sum()))
        residents = m.versus.residents
        out["versus_residents_fall"] = _share(residents[0], sum(residents))
        out["versus_residents_rise"] = _share(residents[2], sum(residents))
    if m.calibration is not None:
        c = m.calibration
        out["chosen_estimate"] = _share(c.candidate_estimate, c.delegated)
        out["chosen_delivered"] = _share(c.candidate_delivered, c.delegated)
        out["chosen_representative_estimate"] = _share(c.representative_estimate, c.delegated)
        out["chosen_representative_delivered"] = _share(c.representative_delivered, c.delegated)
        out["representative_estimate"] = _share(c.ranked_representative_estimate, c.ranked)
        out["representative_delivered"] = _share(c.ranked_representative_delivered, c.ranked)
    return out


@dataclass(frozen=True)
class Spread:
    """
    A measure across cities: the mean of city values with the uncertainty
    of that mean (a 95% t interval, labelled as the uncertainty of the
    average, not as spread), and the middle 95% of city values (2.5th to
    97.5th percentile), the spread of the model's cities. Cities where the
    measure is not applicable are left out and counted.
    """

    cities: int
    not_applicable: int
    mean: float
    mean_low: float
    mean_high: float
    low: float
    high: float


def spread(city_values: Sequence[float]) -> Spread:
    """Summarise one measure over cities."""
    raw = np.asarray(city_values, dtype=np.float64)
    defined = raw[~np.isnan(raw)]
    missing = int(raw.size - defined.size)
    n = int(defined.size)
    if n == 0:
        nan = math.nan
        return Spread(0, missing, nan, nan, nan, nan, nan)
    mean = float(defined.mean())
    if n > 1:
        half = float(student_t.ppf(0.975, n - 1) * defined.std(ddof=1) / math.sqrt(n))
    else:
        half = math.nan
    low, high = np.percentile(defined, [2.5, 97.5])
    return Spread(n, missing, mean, mean - half, mean + half, float(low), float(high))


def spreads(columns: npt.ArrayLike) -> list[Spread]:
    """
    `spread` of every column of a [city, measure] array, with exactly the
    same numbers, for the summaries' speed: columns defined in every city
    are summarised together, each reduced along its own contiguous row as
    `spread` reduces it; the rest one by one.
    """
    data = np.ascontiguousarray(np.asarray(columns, dtype=np.float64).T)
    if data.ndim != 2:
        raise ValueError("a [city, measure] array is needed")
    measures, n = data.shape
    out: list[Spread] = []
    full = np.asarray(~np.isnan(data).any(axis=1))
    rows = np.ascontiguousarray(data[full])
    if rows.size:
        mean = rows.mean(axis=1)
        if n > 1:
            half = student_t.ppf(0.975, n - 1) * rows.std(axis=1, ddof=1) / math.sqrt(n)
        else:
            half = np.full(rows.shape[0], math.nan)
        low, high = np.percentile(rows, [2.5, 97.5], axis=1)
    j = 0
    for i in range(measures):
        if not full[i]:
            out.append(spread(data[i]))
            continue
        m, h = float(mean[j]), float(half[j])
        out.append(Spread(n, 0, m, m - h, m + h, float(low[j]), float(high[j])))
        j += 1
    return out


def difference(first: Sequence[float], second: Sequence[float]) -> Spread:
    """
    First minus second, city by city: every arrangement runs on the same
    cities, so the spread is of the per-city differences.
    """
    a = np.asarray(first, dtype=np.float64)
    b = np.asarray(second, dtype=np.float64)
    if a.shape != b.shape:
        raise ValueError("the same cities are needed for a difference")
    return spread(list(a - b))
