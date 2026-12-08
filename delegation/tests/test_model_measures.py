"""Tests for the model's perfect-information choice and measures (delegation.model)."""

from __future__ import annotations

import dataclasses
import math

import numpy as np
import pytest

from delegation.comparison.beliefs import BeliefCityConfig, load_beliefs, simulate_belief_city
from delegation.comparison.choice import KEEP
from delegation.comparison.population import (
    NOT_CAST,
    PopulationConfig,
    QuestionSet,
    simulate_population,
)
from delegation.model import (
    ABSTENTION_FALLBACK,
    DIRECT,
    FALLBACK_ABSTENTION,
    FALLBACK_REPRESENTATIVE,
    FULL_TURNOUT,
    NOBODY,
    PERFECT_ABSTENTION_FALLBACK,
    PERFECT_REPRESENTATIVE_FALLBACK,
    REPRESENTATIVE,
    REPRESENTATIVE_FALLBACK,
    REPRESENTATIVE_WITH_DIRECT,
    SWAPPED_FALLBACK,
    Agreement,
    ArrangementMeasures,
    Result,
    build_city,
    candidate_mask,
    choose_by_record,
    choose_perfectly,
    delivered_counts,
    difference,
    exact_routes,
    expected_delivery,
    liquid,
    measure,
    measure_all,
    perfect_agreement,
    perfect_questions,
    record_lengths,
    resolve,
    run_model,
    spread,
    values,
)
from delegation.model.city import City
from delegation.model.measures import (
    RECORD_BINS,
    Spread,
    delivered_agreement,
    record_bin,
    spreads,
)
from delegation.model.perfect import attendance

STRUCTURAL = PopulationConfig(
    seed=7,
    districts=3,
    residents_per_district=20,
    dimensions=3,
    history_questions_per_dimension=8,
    evaluation_questions_per_dimension=6,
)

FITTED = BeliefCityConfig(
    seed=3_000_101,
    districts=3,
    residents_per_district=40,
    history_questions_per_topic=12,
    evaluation_questions_per_topic=5,
    turnout_mean=0.45,
)

# A development city at full size, for the checks that need many residents
DEVELOPMENT = BeliefCityConfig(seed=3_000_001, turnout_mean=0.5)

# Fewer new questions keep the small fixtures fast; the code is the same
FEW = 200


@pytest.fixture(scope="module")
def structural() -> City:
    return build_city(simulate_population(STRUCTURAL))


@pytest.fixture(scope="module")
def fitted() -> City:
    return build_city(simulate_belief_city(load_beliefs(), FITTED))


@pytest.fixture(scope="module", params=["structural", "fitted"])
def city(request: pytest.FixtureRequest) -> City:
    value: City = request.getfixturevalue(request.param)
    return value


@pytest.fixture(scope="module")
def agreement(city: City) -> Agreement:
    return perfect_agreement(city.population, per_topic=FEW)


@pytest.fixture(scope="module")
def results(city: City, agreement: Agreement) -> dict[str, Result]:
    return dict(run_model(city, agreement))


@pytest.fixture(scope="module")
def measured(city: City, results: dict[str, Result]) -> dict[str, ArrangementMeasures]:
    return measure_all(city, results)


@pytest.fixture(scope="module")
def development() -> City:
    return build_city(simulate_belief_city(load_beliefs(), DEVELOPMENT))


# ---------------------------------------------------------------------------
# The perfect-information choice
# ---------------------------------------------------------------------------


def _scrambled(question_set: QuestionSet, seed: int) -> QuestionSet:
    rng = np.random.default_rng(seed)
    flipped = np.where(rng.random(question_set.sincere.shape) < 0.5, 1, -1)
    return dataclasses.replace(
        question_set, sincere=(question_set.sincere * flipped).astype(np.int8)
    )


def test_the_benchmark_never_uses_a_scored_or_past_question(city: City) -> None:
    population = city.population
    altered = dataclasses.replace(
        population,
        history=_scrambled(population.history, 1),
        evaluation=_scrambled(population.evaluation, 2),
    )
    before = perfect_agreement(population, per_topic=FEW)
    after = perfect_agreement(altered, per_topic=FEW)
    for a, b in zip(before.shares, after.shares, strict=True):
        assert np.array_equal(a, b)
    new = perfect_questions(population, per_topic=FEW)
    for old in (population.history, population.evaluation):
        assert not set(new.ids) & set(old.ids)


def test_new_questions_do_not_depend_on_turnout() -> None:
    model = load_beliefs()
    low = simulate_belief_city(model, dataclasses.replace(FITTED, turnout_mean=0.1))
    high = simulate_belief_city(model, dataclasses.replace(FITTED, turnout_mean=0.9))
    for a, b in zip(
        perfect_agreement(low, per_topic=FEW).shares,
        perfect_agreement(high, per_topic=FEW).shares,
        strict=True,
    ):
        assert np.array_equal(a, b)


def test_new_questions_are_balanced_and_reproducible(city: City) -> None:
    first = perfect_questions(city.population, per_topic=FEW)
    second = perfect_questions(city.population, per_topic=FEW)
    assert np.array_equal(first.sincere, second.sincere)
    assert np.array_equal(np.bincount(first.dimension), np.full(city.topics, FEW))
    assert not (first.sincere == NOT_CAST).any()


def test_agreement_matches_a_direct_count(city: City, agreement: Agreement) -> None:
    questions = perfect_questions(city.population, per_topic=FEW)
    rng = np.random.default_rng(0)
    for _ in range(50):
        k = int(rng.integers(city.topics))
        v, c = (int(x) for x in rng.integers(city.size, size=2))
        votes = questions.sincere[:, questions.dimension == k]
        assert agreement.shares[k][v, c] == pytest.approx((votes[v] == votes[c]).mean())
    for share in agreement.shares:
        assert np.allclose(np.diag(share), 1.0)
        assert np.array_equal(share, share.T)


def test_expected_delivery_follows_the_rule(city: City, agreement: Agreement) -> None:
    rate = attendance(city)
    assert np.all(rate[city.serves] == city.office_rate)
    four, rep_four = expected_delivery(city, agreement, FALLBACK_REPRESENTATIVE)
    five, rep_five = expected_delivery(city, agreement, FALLBACK_ABSTENTION)
    assert np.array_equal(rep_four, rep_five)
    rng = np.random.default_rng(1)
    for _ in range(50):
        k = int(rng.integers(city.topics))
        v, c = (int(x) for x in rng.integers(city.size, size=2))
        r = int(city.representative[v])
        share = agreement.shares[k]
        own_rep = rate[r, k] * share[v, r]
        assert rep_four[v, k] == pytest.approx(own_rep)
        assert five[k][v, c] == pytest.approx(rate[c, k] * share[v, c])
        assert four[k][v, c] == pytest.approx(rate[c, k] * share[v, c] + (1 - rate[c, k]) * own_rep)


@pytest.mark.parametrize("fallback", [FALLBACK_REPRESENTATIVE, FALLBACK_ABSTENTION])
def test_the_perfect_choice_follows_the_rule(
    city: City, agreement: Agreement, fallback: str
) -> None:
    choice = choose_perfectly(city, agreement, fallback)
    candidates, rep = expected_delivery(city, agreement, fallback)
    allowed = candidate_mask(city)
    assert np.all(choice.delegate[city.serves] == KEEP)
    for v in np.flatnonzero(~city.serves):
        for k in range(city.topics):
            scores = np.where(allowed[v], candidates[k][v], -np.inf)
            top = scores.max()
            assert choice.candidate_estimate[v, k] == top
            delegate = choice.delegate[v, k]
            if top > rep[v, k] + city.margin[v]:
                assert delegate != KEEP and allowed[v, delegate]
                assert candidates[k][v, delegate] == top
            else:
                assert delegate == KEEP
    assert np.array_equal(choice.trials, record_lengths(city))


def test_the_perfect_choice_lets_residents_with_no_record_choose(development: City) -> None:
    agreement = perfect_agreement(development.population, per_topic=FEW)
    choice = choose_perfectly(development, agreement, FALLBACK_REPRESENTATIVE)
    lengths = record_lengths(development)
    blank = (lengths == 0) & ~development.serves[:, None]
    assert blank.any()
    assert (choice.delegate[blank] != KEEP).any()
    by_record = choose_by_record(development, FALLBACK_REPRESENTATIVE)
    assert np.all(by_record.delegate[blank] == KEEP)


def test_the_perfect_choice_delivers_what_it_expects(development: City) -> None:
    """With 1,000 new questions the expectation is close to what is delivered."""
    agreement = perfect_agreement(development.population)
    for fallback in (FALLBACK_REPRESENTATIVE, FALLBACK_ABSTENTION):
        choice = choose_perfectly(development, agreement, fallback)
        delivered, _ = delivered_agreement(development, choice)
        held = choice.held
        gap = choice.candidate_estimate[held].mean() - delivered[held].mean()
        assert abs(gap) < 0.03


def test_the_correction_removes_most_of_the_head_start(development: City) -> None:
    """
    Chosen by their raw record, the best candidate looks far better than
    they deliver; the correction removes most of that head start. Some
    remains: on development cities the corrected estimate of chosen
    delegates stays one to five points above what they deliver.
    """
    counts = delivered_counts(development, FALLBACK_REPRESENTATIVE)
    choice = choose_by_record(development, FALLBACK_REPRESENTATIVE)
    delivered, _ = delivered_agreement(development, choice)
    held = choice.held
    raw = np.zeros_like(delivered)
    for k in range(development.topics):
        for v in np.flatnonzero(held[:, k]):
            raw[v, k] = counts.matches[k][v, choice.delegate[v, k]] / counts.trials[v, k]
    raw_gap = raw[held].mean() - delivered[held].mean()
    corrected_gap = choice.candidate_estimate[held].mean() - delivered[held].mean()
    assert raw_gap > 0.1
    assert 0.0 <= corrected_gap < raw_gap / 3


# ---------------------------------------------------------------------------
# What the fallback contributes
# ---------------------------------------------------------------------------


def test_swapped_fallback_keeps_four_delegates_and_five_fallback(
    city: City, results: dict[str, Result]
) -> None:
    four = results[REPRESENTATIVE_FALLBACK]
    swapped = results[SWAPPED_FALLBACK]
    assert four.choice is not None and swapped.choice is four.choice
    expected = resolve(city, four.choice.delegate, exact_routes(city), FALLBACK_ABSTENTION)
    assert np.array_equal(swapped.resolution.counted, expected.counted)
    differs = swapped.resolution.counted != four.resolution.counted
    assert np.all(four.resolution.failed[differs])
    assert np.all(swapped.resolution.counted[four.resolution.failed] == NOT_CAST)
    same = ~four.resolution.failed
    assert np.array_equal(swapped.resolution.counted[same], four.resolution.counted[same])


def test_run_model_names_every_result(results: dict[str, Result]) -> None:
    assert list(results) == [
        FULL_TURNOUT,
        DIRECT,
        REPRESENTATIVE,
        REPRESENTATIVE_WITH_DIRECT,
        REPRESENTATIVE_FALLBACK,
        ABSTENTION_FALLBACK,
        SWAPPED_FALLBACK,
        PERFECT_REPRESENTATIVE_FALLBACK,
        PERFECT_ABSTENTION_FALLBACK,
    ]
    for name, result in results.items():
        assert result.arrangement == name


def test_perfect_results_use_the_perfect_choice(
    city: City, agreement: Agreement, results: dict[str, Result]
) -> None:
    for fallback, name in (
        (FALLBACK_REPRESENTATIVE, PERFECT_REPRESENTATIVE_FALLBACK),
        (FALLBACK_ABSTENTION, PERFECT_ABSTENTION_FALLBACK),
    ):
        choice = results[name].choice
        assert choice is not None
        assert np.array_equal(choice.delegate, choose_perfectly(city, agreement, fallback).delegate)
        expected = liquid(city, fallback, choice=choice)
        assert np.array_equal(results[name].resolution.counted, expected.resolution.counted)


# ---------------------------------------------------------------------------
# Measures
# ---------------------------------------------------------------------------


def _outcome(counted: np.ndarray, sincere: np.ndarray) -> np.ndarray:
    return np.where(counted == NOT_CAST, 2, np.where(counted == sincere, 0, 1))


def test_tallies_add_up(city: City, measured: dict[str, ArrangementMeasures]) -> None:
    for m in measured.values():
        for tally in (m.all, m.stand_in, m.light_stand_in, m.empty_stand_in):
            assert tally.matching + tally.against + tally.none == tally.pairs
        assert m.all.pairs == city.size * len(city.topic_of)
        assert m.overhead <= m.looped + m.reached
        assert m.overhead >= max(m.looped, m.reached)
        assert m.lost <= m.failed <= m.handed
        assert m.loop_end <= m.failed


def test_stand_in_pairs_follow_each_arrangement_casting(
    city: City, measured: dict[str, ArrangementMeasures]
) -> None:
    assert measured[FULL_TURNOUT].stand_in.pairs == 0
    assert math.isnan(values(measured[FULL_TURNOUT])["stand_in_fidelity"])
    assert measured[DIRECT].stand_in.pairs == int((~city.direct_casts).sum())
    assert values(measured[DIRECT])["stand_in_fidelity"] == 0.0
    for name in (REPRESENTATIVE, REPRESENTATIVE_WITH_DIRECT, REPRESENTATIVE_FALLBACK):
        assert measured[name].stand_in.pairs == int((~city.casts).sum())
    assert values(measured[FULL_TURNOUT])["fidelity"] == 1.0
    assert values(measured[FULL_TURNOUT])["outcome_agreement"] == 1.0


def test_two_and_three_agree_on_stand_in_questions(
    measured: dict[str, ArrangementMeasures],
) -> None:
    """On a question you do not vote on, both count your representative's ballot."""
    assert measured[REPRESENTATIVE].stand_in == measured[REPRESENTATIVE_WITH_DIRECT].stand_in


def test_shares_match_a_direct_count(
    city: City, results: dict[str, Result], measured: dict[str, ArrangementMeasures]
) -> None:
    sincere = city.sincere
    stand_in = ~city.casts
    for name in (REPRESENTATIVE_FALLBACK, ABSTENTION_FALLBACK, PERFECT_REPRESENTATIVE_FALLBACK):
        counted = results[name].resolution.counted
        v = values(measured[name])
        assert v["stand_in_fidelity"] == pytest.approx((counted == sincere)[stand_in].mean())
        assert v["stand_in_none"] == pytest.approx((counted == NOT_CAST)[stand_in].mean())
        assert v["fidelity"] == pytest.approx((counted == sincere).mean())
        choice = results[name].choice
        assert choice is not None
        assert v["reach"] == pytest.approx((choice.delegate != KEEP).mean())


def test_concentration_matches_a_direct_count(
    city: City, results: dict[str, Result], measured: dict[str, ArrangementMeasures]
) -> None:
    for name, result in results.items():
        largest = []
        for q in range(len(city.topic_of)):
            deciders = [int(d) for d in result.resolution.decider[:, q] if d != NOBODY]
            largest.append(max((deciders.count(d) for d in set(deciders)), default=0))
        assert measured[name].largest_sum == sum(largest)
        assert measured[name].largest_max == max(largest)
    # A representative decides their whole district under arrangement 2
    districts = np.bincount(city.population.district)
    assert measured[REPRESENTATIVE].largest_max <= districts.max()


def test_bundling_matches_a_direct_count(
    results: dict[str, Result], measured: dict[str, ArrangementMeasures]
) -> None:
    for name in (REPRESENTATIVE_FALLBACK, PERFECT_ABSTENTION_FALLBACK):
        choice = results[name].choice
        bundling = measured[name].bundling
        assert choice is not None and bundling is not None
        distinct = np.zeros_like(np.asarray(bundling.distinct))
        top = np.zeros_like(distinct)
        for row in choice.delegate:
            chosen = [int(d) for d in row if d != KEEP]
            if chosen:
                distinct[len(chosen), len(set(chosen))] += 1
                top[len(chosen), max(chosen.count(d) for d in set(chosen))] += 1
        assert np.array_equal(distinct, np.asarray(bundling.distinct))
        assert np.array_equal(top, np.asarray(bundling.top))


def test_comparison_with_three_matches_a_direct_count(
    city: City, results: dict[str, Result], measured: dict[str, ArrangementMeasures]
) -> None:
    sincere = city.sincere
    stand_in = ~city.casts
    base = _outcome(results[REPRESENTATIVE_WITH_DIRECT].resolution.counted, sincere)
    bins = record_bin(record_lengths(city))
    for name in (REPRESENTATIVE_FALLBACK, ABSTENTION_FALLBACK, PERFECT_REPRESENTATIVE_FALLBACK):
        result = results[name]
        choice = result.choice
        versus = measured[name].versus
        assert choice is not None and versus is not None
        this = _outcome(result.resolution.counted, sincere)
        table = np.zeros((len(RECORD_BINS), 3, 3), dtype=np.int64)
        topics = np.zeros((len(RECORD_BINS), 3), dtype=np.int64)
        for v in range(city.size):
            for k in range(city.topics):
                if choice.delegate[v, k] == KEEP:
                    continue
                columns = [q for q in np.flatnonzero(city.topic_of == k) if stand_in[v, q]]
                for q in columns:
                    table[bins[v, k], base[v, q], this[v, q]] += 1
                if columns:
                    a = sum(this[v, q] == 0 for q in columns)
                    b = sum(base[v, q] == 0 for q in columns)
                    topics[bins[v, k], 0 if a < b else 1 if a == b else 2] += 1
        assert np.array_equal(table, np.asarray(versus.table))
        assert np.array_equal(topics, np.asarray(versus.topics))
        residents = [0, 0, 0]
        for v in range(city.size):
            if stand_in[v].any():
                a = int(((this[v] == 0) & stand_in[v]).sum())
                b = int(((base[v] == 0) & stand_in[v]).sum())
                residents[0 if a < b else 1 if a == b else 2] += 1
        assert tuple(residents) == versus.residents


def test_nobody_delegating_changes_nothing_against_three(
    city: City, results: dict[str, Result]
) -> None:
    four = results[REPRESENTATIVE_FALLBACK].choice
    assert four is not None
    keep_all = dataclasses.replace(four, delegate=np.full_like(four.delegate, KEEP))
    result = liquid(city, FALLBACK_REPRESENTATIVE, choice=keep_all)
    m = measure(
        city, result, reference=results[FULL_TURNOUT], base=results[REPRESENTATIVE_WITH_DIRECT]
    )
    assert m.versus is not None
    assert np.asarray(m.versus.table).sum() == 0
    assert m.versus.residents[0] == m.versus.residents[2] == 0
    assert m.delegated_topics == 0
    assert m.stand_in == measure(
        city,
        results[REPRESENTATIVE_WITH_DIRECT],
        reference=results[FULL_TURNOUT],
        base=results[REPRESENTATIVE_WITH_DIRECT],
    ).stand_in


def test_record_bins() -> None:
    lengths = np.array([0, 1, 4, 5, 9, 10, 24, 25, 50])
    assert record_bin(lengths).tolist() == [0, 1, 1, 2, 2, 3, 3, 4, 4]


def test_record_lengths_are_the_choice_trials(city: City) -> None:
    for fallback in (FALLBACK_REPRESENTATIVE, FALLBACK_ABSTENTION):
        assert np.array_equal(record_lengths(city), choose_by_record(city, fallback).trials)


def test_low_end_groups(city: City, measured: dict[str, ArrangementMeasures]) -> None:
    cast = city.record != NOT_CAST
    for m in measured.values():
        assert m.light_residents == int((cast.mean(axis=1) < 0.1).sum())
        assert m.empty_residents == int((~cast.any(axis=1)).sum())
        assert m.empty_stand_in.pairs <= m.light_stand_in.pairs <= m.stand_in.pairs


def test_delivered_agreement_is_read_as_the_estimate_counts_it(city: City) -> None:
    for fallback in (FALLBACK_REPRESENTATIVE, FALLBACK_ABSTENTION):
        choice = choose_by_record(city, fallback)
        delivered, rep = delivered_agreement(city, choice)
        sincere, casts = city.sincere, city.casts
        for v in range(city.size):
            r = int(city.representative[v])
            for k in range(city.topics):
                columns = np.flatnonzero(city.topic_of == k)
                rep_match = [casts[r, q] and sincere[r, q] == sincere[v, q] for q in columns]
                assert rep[v, k] == pytest.approx(np.mean(rep_match))
                d = int(choice.delegate[v, k])
                if d == KEEP:
                    assert math.isnan(delivered[v, k])
                    continue
                matches = []
                for q in columns:
                    if casts[d, q]:
                        matches.append(sincere[d, q] == sincere[v, q])
                    elif fallback == FALLBACK_REPRESENTATIVE:
                        matches.append(bool(casts[r, q] and sincere[r, q] == sincere[v, q]))
                    else:
                        matches.append(False)
                assert delivered[v, k] == pytest.approx(np.mean(matches))


def test_values_are_shares(measured: dict[str, ArrangementMeasures]) -> None:
    for m in measured.values():
        for name, value in values(m).items():
            if name in ("bundling_distinct", "loops_per_question"):
                assert math.isnan(value) or value >= 0
                continue
            assert math.isnan(value) or 0.0 <= value <= 1.0, name


# ---------------------------------------------------------------------------
# Summaries across cities
# ---------------------------------------------------------------------------


def test_spread_summarises_city_values() -> None:
    city_values = [0.1 * i for i in range(1, 11)] + [math.nan]
    s = spread(city_values)
    defined = np.array([0.1 * i for i in range(1, 11)])
    assert s.cities == 10 and s.not_applicable == 1
    assert s.mean == pytest.approx(defined.mean())
    assert s.low == pytest.approx(np.percentile(defined, 2.5))
    assert s.high == pytest.approx(np.percentile(defined, 97.5))
    assert s.mean_low < s.mean < s.mean_high
    empty = spread([math.nan, math.nan])
    assert empty.cities == 0 and math.isnan(empty.mean)
    single = spread([0.5])
    assert single.mean == 0.5 and math.isnan(single.mean_low)


def test_difference_is_taken_city_by_city() -> None:
    first = [0.5, 0.6, 0.7, math.nan]
    second = [0.4, 0.6, 0.5, 0.3]
    d = difference(first, second)
    assert d.cities == 3 and d.not_applicable == 1
    assert d.mean == pytest.approx((0.1 + 0.0 + 0.2) / 3)
    with pytest.raises(ValueError):
        difference([0.1], [0.1, 0.2])


def _same(a: Spread, b: Spread) -> bool:
    """Equal field by field, NaN equal to NaN."""
    return all(
        (isinstance(x, float) and math.isnan(x) and isinstance(y, float) and math.isnan(y))
        or x == y
        for x, y in zip(dataclasses.astuple(a), dataclasses.astuple(b), strict=True)
    )


@pytest.mark.parametrize("cities", [1, 2, 48, 200])
def test_spreads_give_exactly_what_spread_gives(cities: int) -> None:
    rng = np.random.default_rng(cities)
    data = rng.random((cities, 7))
    data[:, 1] = math.nan  # not applicable anywhere
    if cities > 1:
        data[0, 2] = math.nan  # not applicable in one city
    data[:, 3] = 0.25  # the same everywhere
    together = spreads(data)
    assert len(together) == 7
    for column, summary in enumerate(together):
        assert _same(summary, spread(list(data[:, column])))
