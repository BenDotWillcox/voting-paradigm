"""Tests for the personal proxy and the ladder's arrangements (delegation.model.proxy)."""

from __future__ import annotations

import dataclasses

import numpy as np
import pytest

from delegation.comparison.arrangements import population_tie_key
from delegation.comparison.beliefs import BeliefCityConfig, load_beliefs, simulate_belief_city
from delegation.comparison.choice import KEEP
from delegation.comparison.population import NOT_CAST, PopulationConfig, simulate_population
from delegation.model import (
    FALLBACK_ABSTENTION,
    FALLBACK_REPRESENTATIVE,
    FULL_TURNOUT,
    LADDER,
    PERFECT_PROXY_REPRESENTATIVE_FALLBACK,
    PERFECT_REPRESENTATIVE_FALLBACK,
    PROXY_REPRESENTATIVE_FALLBACK,
    REPRESENTATIVE_FALLBACK,
    REPRESENTATIVE_WITH_DIRECT,
    Agreement,
    Result,
    build_city,
    candidate_mask,
    choose_by_record,
    choose_perfectly,
    choose_proxy_by_record,
    choose_proxy_perfectly,
    corrected_pooled,
    delivered_counts,
    exact_routes,
    expected_delivery,
    fit_prior,
    measure_all,
    perfect_agreement,
    pooled_counts,
    record_lengths,
    resolve,
    run_ladder,
    run_model,
    topic_weights,
    values,
)
from delegation.model.city import City

STRUCTURAL = PopulationConfig(
    seed=7,
    districts=3,
    residents_per_district=20,
    dimensions=3,
    history_questions_per_dimension=8,
    evaluation_questions_per_dimension=6,
)

# One topic: pooling changes nothing, so the proxy is the per-topic choice
ONE_TOPIC = dataclasses.replace(STRUCTURAL, seed=11, dimensions=1, history_questions_per_dimension=20)

FITTED = BeliefCityConfig(
    seed=3_000_101,
    districts=3,
    residents_per_district=40,
    history_questions_per_topic=12,
    evaluation_questions_per_topic=5,
    turnout_mean=0.45,
)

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
def ladder(city: City, agreement: Agreement) -> dict[str, Result]:
    return dict(run_ladder(city, agreement))


# ---------------------------------------------------------------------------
# The proxy by record
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("fallback", [FALLBACK_REPRESENTATIVE, FALLBACK_ABSTENTION])
def test_pooled_counts_are_a_direct_count_over_the_whole_record(
    city: City, fallback: str
) -> None:
    matches, trials, represented = pooled_counts(delivered_counts(city, fallback))
    record = city.record
    rep = city.representative
    for v in range(0, city.size, 7):
        mine = record[v] != NOT_CAST
        assert trials[v] == mine.sum()
        assert represented[v] == (mine & (record[rep[v]] == record[v])).sum()
        for c in range(0, city.size, 5):
            theirs = record[c]
            if fallback == FALLBACK_REPRESENTATIVE:
                # A question the candidate skipped counts as the representative's ballot
                theirs = np.where(theirs == NOT_CAST, record[rep[v]], theirs)
            expected = (mine & (theirs == record[v]) & (theirs != NOT_CAST)).sum()
            assert matches[v, c] == expected


def test_the_pooled_correction_is_the_one_topic_correction_on_pooled_counts(city: City) -> None:
    counts = delivered_counts(city, FALLBACK_REPRESENTATIVE)
    matches, trials, represented = pooled_counts(counts)
    pooled = corrected_pooled(counts, city)
    allowed = candidate_mask(city)
    pairs = allowed & (trials > 0)[:, None]
    prior = fit_prior(matches[pairs], np.broadcast_to(trials[:, None], matches.shape)[pairs])
    assert pooled.candidate_prior == prior
    own = ~city.serves & (trials > 0)
    rep_prior = fit_prior(represented[own], trials[own])
    assert pooled.representative_prior == rep_prior
    estimate = (matches + prior.strength * prior.mean) / (trials[:, None] + prior.strength)
    assert np.array_equal(pooled.candidates, np.where(allowed, estimate, -np.inf))
    assert np.allclose(
        pooled.representative,
        (represented + rep_prior.strength * rep_prior.mean) / (trials + rep_prior.strength),
    )


@pytest.mark.parametrize("fallback", [FALLBACK_REPRESENTATIVE, FALLBACK_ABSTENTION])
def test_the_proxy_by_record_follows_the_rule(city: City, fallback: str) -> None:
    choice = choose_proxy_by_record(city, fallback)
    pooled = corrected_pooled(delivered_counts(city, fallback), city)
    _, trials, _ = pooled_counts(delivered_counts(city, fallback))
    ties = population_tie_key(city.population)
    assert choice.fallback == fallback
    assert np.all(choice.delegate[city.serves] == KEEP)
    assert np.array_equal(choice.trials, record_lengths(city))
    for v in np.flatnonzero(~city.serves):
        row = choice.delegate[v]
        # One person for every topic, or nobody
        assert len(set(row.tolist())) == 1
        if trials[v] == 0:
            assert np.all(row == KEEP) and np.all(np.isnan(choice.candidate_estimate[v]))
            continue
        scores = pooled.candidates[v]
        top = scores.max()
        best = np.flatnonzero(scores == top)
        assert np.all(choice.candidate_estimate[v] == top)
        assert np.all(choice.representative_estimate[v] == pooled.representative[v])
        if top > pooled.representative[v] + city.margin[v]:
            chosen = row[0]
            assert chosen in best and candidate_mask(city)[v, chosen]
            assert chosen == best[np.argmin(ties[v, best])]
        else:
            assert np.all(row == KEEP)


def test_a_resident_with_no_record_keeps_everything() -> None:
    city = build_city(simulate_belief_city(load_beliefs(), dataclasses.replace(FITTED, turnout_mean=0.1)))
    blank = ((city.record != NOT_CAST).sum(axis=1) == 0) & ~city.serves
    assert blank.any()
    choice = choose_proxy_by_record(city, FALLBACK_REPRESENTATIVE)
    assert np.all(choice.delegate[blank] == KEEP)


def test_with_one_topic_the_proxy_is_the_per_topic_choice() -> None:
    city = build_city(simulate_population(ONE_TOPIC))
    agreement = perfect_agreement(city.population, per_topic=FEW)
    for fallback in (FALLBACK_REPRESENTATIVE, FALLBACK_ABSTENTION):
        proxy = choose_proxy_by_record(city, fallback)
        per_topic = choose_by_record(city, fallback)
        assert (proxy.delegate != KEEP).any()
        assert np.array_equal(proxy.delegate, per_topic.delegate)
        assert np.array_equal(proxy.candidate_estimate, per_topic.candidate_estimate, equal_nan=True)
        perfect_proxy = choose_proxy_perfectly(city, agreement, fallback)
        perfect = choose_perfectly(city, agreement, fallback)
        assert np.array_equal(perfect_proxy.delegate, perfect.delegate)


def test_a_wide_trust_margin_keeps_every_topic(structural: City) -> None:
    wide = dataclasses.replace(structural, margin=np.ones(structural.size))
    assert np.all(choose_proxy_by_record(wide, FALLBACK_REPRESENTATIVE).delegate == KEEP)
    agreement = perfect_agreement(structural.population, per_topic=FEW)
    assert np.all(choose_proxy_perfectly(wide, agreement, FALLBACK_REPRESENTATIVE).delegate == KEEP)


# ---------------------------------------------------------------------------
# The proxy with perfect information
# ---------------------------------------------------------------------------


def test_topic_weights_are_the_scored_questions_shares(city: City) -> None:
    weights = topic_weights(city)
    assert weights.sum() == pytest.approx(1.0)
    assert np.allclose(weights, 1 / city.topics)


@pytest.mark.parametrize("fallback", [FALLBACK_REPRESENTATIVE, FALLBACK_ABSTENTION])
def test_the_perfect_proxy_follows_the_rule(
    city: City, agreement: Agreement, fallback: str
) -> None:
    choice = choose_proxy_perfectly(city, agreement, fallback)
    candidates, rep = expected_delivery(city, agreement, fallback)
    weights = topic_weights(city)
    allowed = candidate_mask(city)
    assert np.all(choice.delegate[city.serves] == KEEP)
    assert np.array_equal(choice.trials, record_lengths(city))
    for v in np.flatnonzero(~city.serves):
        delivered = sum(weights[k] * candidates[k][v] for k in range(city.topics))
        scores = np.where(allowed[v], delivered, -np.inf)
        top = scores.max()
        bar = float(rep[v] @ weights)
        assert choice.candidate_estimate[v] == pytest.approx(np.full(city.topics, top))
        assert choice.representative_estimate[v] == pytest.approx(np.full(city.topics, bar))
        row = choice.delegate[v]
        assert len(set(row.tolist())) == 1
        if top > bar + city.margin[v] + 1e-12:
            assert row[0] != KEEP and allowed[v, row[0]]
            assert delivered[row[0]] == pytest.approx(top)
        elif top < bar + city.margin[v] - 1e-12:
            assert np.all(row == KEEP)


def test_the_perfect_proxy_lets_residents_with_no_record_choose() -> None:
    city = build_city(simulate_belief_city(load_beliefs(), dataclasses.replace(FITTED, turnout_mean=0.1)))
    agreement = perfect_agreement(city.population, per_topic=FEW)
    blank = ((city.record != NOT_CAST).sum(axis=1) == 0) & ~city.serves
    assert blank.any()
    choice = choose_proxy_perfectly(city, agreement, FALLBACK_REPRESENTATIVE)
    assert (choice.delegate[blank] != KEEP).any()


def test_perfect_information_beats_the_record_for_the_proxy(
    city: City, ladder: dict[str, Result]
) -> None:
    """Chosen with perfect knowledge, the proxy delivers at least what the record finds."""
    measured = measure_all(city, ladder)
    record = values(measured[PROXY_REPRESENTATIVE_FALLBACK])["stand_in_fidelity"]
    perfect = values(measured[PERFECT_PROXY_REPRESENTATIVE_FALLBACK])["stand_in_fidelity"]
    assert perfect > record - 0.02


# ---------------------------------------------------------------------------
# The ladder's arrangements
# ---------------------------------------------------------------------------


def test_the_ladder_names_every_result(ladder: dict[str, Result]) -> None:
    assert list(ladder) == [FULL_TURNOUT, *LADDER]
    assert LADDER == (
        REPRESENTATIVE_WITH_DIRECT,
        PROXY_REPRESENTATIVE_FALLBACK,
        REPRESENTATIVE_FALLBACK,
        PERFECT_PROXY_REPRESENTATIVE_FALLBACK,
        PERFECT_REPRESENTATIVE_FALLBACK,
    )
    for name, result in ladder.items():
        assert result.arrangement == name


def test_the_shared_results_are_the_model_runs(
    city: City, agreement: Agreement, ladder: dict[str, Result]
) -> None:
    model = run_model(city, agreement)
    ours, theirs = measure_all(city, ladder), measure_all(city, model)
    for name in (
        FULL_TURNOUT,
        REPRESENTATIVE_WITH_DIRECT,
        REPRESENTATIVE_FALLBACK,
        PERFECT_REPRESENTATIVE_FALLBACK,
    ):
        assert ours[name] == theirs[name]


def test_the_proxies_are_arrangement_four_with_one_delegate(
    city: City, agreement: Agreement, ladder: dict[str, Result]
) -> None:
    for name, choice in (
        (PROXY_REPRESENTATIVE_FALLBACK, choose_proxy_by_record(city, FALLBACK_REPRESENTATIVE)),
        (
            PERFECT_PROXY_REPRESENTATIVE_FALLBACK,
            choose_proxy_perfectly(city, agreement, FALLBACK_REPRESENTATIVE),
        ),
    ):
        result = ladder[name]
        assert result.choice is not None
        assert np.array_equal(result.choice.delegate, choice.delegate)
        # Own vote first, chains followed, the representative fallback
        expected = resolve(city, choice.delegate, exact_routes(city), FALLBACK_REPRESENTATIVE)
        assert np.array_equal(result.resolution.counted, expected.counted)
        assert np.array_equal(result.resolution.decider, expected.decider)
        own = city.casts
        assert np.array_equal(result.resolution.counted[own], city.sincere[own])


def test_a_proxy_bundles_every_topic_on_one_person(
    city: City, ladder: dict[str, Result]
) -> None:
    measured = measure_all(city, ladder)
    for name in (PROXY_REPRESENTATIVE_FALLBACK, PERFECT_PROXY_REPRESENTATIVE_FALLBACK):
        shares = values(measured[name])
        assert shares["bundling_distinct"] == 1.0
        assert shares["bundling_top_share"] == 1.0
        bundling = measured[name].bundling
        assert bundling is not None
        distinct = np.asarray(bundling.distinct)
        # Every delegator hands over every topic
        assert distinct[: city.topics].sum() == 0


def test_the_calibration_reads_the_pooled_estimate_on_every_topic(
    city: City, ladder: dict[str, Result]
) -> None:
    measured = measure_all(city, ladder)
    calibration = measured[PROXY_REPRESENTATIVE_FALLBACK].calibration
    choice = ladder[PROXY_REPRESENTATIVE_FALLBACK].choice
    assert calibration is not None and choice is not None
    held = choice.delegate != KEEP
    assert calibration.delegated == held.sum()
    assert calibration.candidate_estimate == pytest.approx(choice.candidate_estimate[held].sum())

