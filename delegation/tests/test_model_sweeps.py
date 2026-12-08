"""Tests for the model's sweeps: router error, two-level judging and the declared points."""

from __future__ import annotations

import dataclasses
from collections import Counter
from typing import Any

import numpy as np
import pytest

from delegation.comparison import sweeps as v1_sweeps
from delegation.comparison.beliefs import (
    BeliefCityConfig,
    BeliefModel,
    load_beliefs,
    simulate_belief_city,
)
from delegation.comparison.choice import KEEP
from delegation.comparison.population import stream
from delegation.comparison.protocol import PRIMARY_SEED_BASE, TURNOUT_GRID
from delegation.model import (
    FALLBACK_ABSTENTION,
    FALLBACK_REPRESENTATIVE,
    REPRESENTATIVE_FALLBACK,
    DeliveredCounts,
    build_city,
    choose,
    choose_by_record,
    corrected,
    delivered_counts,
    exact_routes,
    liquid,
)
from delegation.model.city import ROUTER_QUESTIONS_STREAM, City
from delegation.model.estimates import (
    JUDGED_BY_ALL_TOPICS,
    corrected_two_level,
    fit_prior,
    fit_strength,
)
from delegation.model.resolve import resolve
from delegation.model.routing import (
    CONFUSING,
    KEEP_ROUTE,
    RANDOM,
    RELATED,
    RouterError,
    router,
    topic_relatedness,
)
from delegation.model.scenarios import (
    DIAL,
    EVERYONE,
    MAIN,
    MAIN_POINT,
    POINTS,
    SWEEPS,
    baseline_of,
    point,
)

FITTED = BeliefCityConfig(
    seed=3_000_101,
    districts=3,
    residents_per_district=40,
    history_questions_per_topic=12,
    evaluation_questions_per_topic=5,
    turnout_mean=0.45,
)
DEVELOPMENT = 3_000_001


@pytest.fixture(scope="module")
def model() -> BeliefModel:
    return load_beliefs()


@pytest.fixture(scope="module")
def fitted(model: BeliefModel) -> City:
    return build_city(simulate_belief_city(model, FITTED))


def _random_delegations(city: City, seed: int, share: float = 0.6) -> np.ndarray:
    rng = np.random.default_rng(seed)
    people = city.size
    delegate = np.where(
        rng.random((people, city.topics)) < share,
        rng.integers(people, size=(people, city.topics)),
        KEEP,
    )
    # Nobody delegates to themself
    own = delegate == np.arange(people)[:, None]
    delegate[own] = KEEP
    return np.asarray(delegate, dtype=np.int64)


# ---------------------------------------------------------------------------
# Router error
# ---------------------------------------------------------------------------


def test_router_rates_keep_the_measured_averages() -> None:
    measured = RouterError(RELATED)
    assert measured.false_keep * float(CONFUSING) == pytest.approx(21 / 309)
    assert measured.false_delegation * float(CONFUSING) == pytest.approx(4 / 235)
    assert measured.false_keep == pytest.approx(0.308, abs=0.001)
    assert measured.false_delegation == pytest.approx(0.077, abs=0.001)
    tripled = RouterError(RELATED, 3.0)
    assert tripled.false_keep == pytest.approx(0.924, abs=0.001)
    assert tripled.false_delegation == pytest.approx(0.231, abs=0.001)
    with pytest.raises(ValueError):
        RouterError(RELATED, 4.0)
    with pytest.raises(ValueError):
        RouterError("sideways")


def test_confusing_questions_follow_the_router_test_share() -> None:
    draws = np.concatenate(
        [stream(seed, ROUTER_QUESTIONS_STREAM).random(160) for seed in range(3_000_001, 3_000_051)]
    )
    assert (draws < float(CONFUSING)).mean() == pytest.approx(15 / 68, abs=0.015)


def test_no_confusing_question_is_exact_routing(fitted: City, model: BeliefModel) -> None:
    errors = router(fitted, RouterError(RELATED, 3.0), topic_relatedness(model))
    calm = dataclasses.replace(errors, confusing=np.zeros_like(errors.confusing))
    delegate = _random_delegations(fitted, 0)
    assert np.array_equal(calm.routes(fitted, delegate), exact_routes(fitted))


def test_nobody_delegating_has_no_routing_errors(fitted: City, model: BeliefModel) -> None:
    errors = router(fitted, RouterError(RELATED, 3.0), topic_relatedness(model))
    keep_all = np.full((fitted.size, fitted.topics), KEEP, dtype=np.int64)
    assert np.array_equal(errors.routes(fitted, keep_all), exact_routes(fitted))


@pytest.mark.parametrize("destination", [RELATED, RANDOM])
def test_errors_fall_where_they_were_measured(
    fitted: City, model: BeliefModel, destination: str
) -> None:
    errors = router(fitted, RouterError(destination, 3.0), topic_relatedness(model))
    delegate = _random_delegations(fitted, 1)
    routes = errors.routes(fitted, delegate)
    topic = fitted.topic_of
    held = delegate != KEEP
    changed = routes != exact_routes(fitted)
    # Only on confusing questions
    assert not changed[:, ~errors.confusing].any()
    person, question = np.nonzero(changed)
    for p, q in zip(person, question, strict=True):
        own = topic[q]
        if routes[p, q] == KEEP_ROUTE:
            # A false keep: on a topic the person delegated
            assert held[p, own]
            assert errors.draw[p, q] < errors.error.false_keep
        else:
            # A false delegation: on a topic they kept, to another they delegated
            assert not held[p, own]
            assert held[p, routes[p, q]]
            assert errors.draw[p, q] < errors.error.false_delegation
    assert changed.any()


def test_error_rates_match_their_targets(model: BeliefModel) -> None:
    city = build_city(simulate_belief_city(model, BeliefCityConfig(seed=DEVELOPMENT)))
    errors = router(city, RouterError(RANDOM), topic_relatedness(model))
    delegate = _random_delegations(city, 2, share=0.5)
    routes = errors.routes(city, delegate)
    held_here = (delegate != KEEP)[:, city.topic_of]
    confusing = np.broadcast_to(errors.confusing[None, :], routes.shape)
    keeps = confusing & held_here
    assert (routes[keeps] == KEEP_ROUTE).mean() == pytest.approx(
        errors.error.false_keep, abs=0.02
    )
    kept = confusing & ~held_here & (delegate != KEEP).any(axis=1)[:, None]
    assert (routes[kept] != city.topic_of[None, :].repeat(city.size, 0)[kept]).mean() == (
        pytest.approx(errors.error.false_delegation, abs=0.01)
    )


def test_related_destinations_follow_relatedness(model: BeliefModel) -> None:
    relatedness = topic_relatedness(model)
    assert np.allclose(relatedness, relatedness.T)
    assert np.allclose(np.diag(relatedness), 1.0)
    assert ((relatedness >= 0) & (relatedness <= 1)).all()
    city = build_city(simulate_belief_city(model, BeliefCityConfig(seed=DEVELOPMENT)))
    errors = router(city, RouterError(RELATED, 3.0), relatedness)
    errors = dataclasses.replace(errors, confusing=np.ones_like(errors.confusing))
    # Everyone keeps topic 0 and delegates topics 1 and 2 only
    delegate = np.full((city.size, city.topics), KEEP, dtype=np.int64)
    delegate[:, 1] = (np.arange(city.size) + 1) % city.size
    delegate[:, 2] = (np.arange(city.size) + 2) % city.size
    routes = errors.routes(city, delegate)
    on_zero = city.topic_of == 0
    sent = routes[:, on_zero]
    sent = sent[sent != 0]
    counts = Counter(sent.tolist())
    assert set(counts) == {1, 2}
    expected = relatedness[0, 1] / (relatedness[0, 1] + relatedness[0, 2])
    assert counts[1] / len(sent) == pytest.approx(expected, abs=0.04)


def test_router_draws_are_the_same_for_every_arrangement(fitted: City, model: BeliefModel) -> None:
    first = router(fitted, RouterError(RELATED), topic_relatedness(model))
    second = router(fitted, RouterError(RELATED), topic_relatedness(model))
    assert np.array_equal(first.draw, second.draw)
    assert np.array_equal(first.confusing, second.confusing)
    assert np.array_equal(first.destination, second.destination)


def test_a_false_keep_goes_to_the_representative(fitted: City, model: BeliefModel) -> None:
    errors = router(fitted, RouterError(RELATED, 3.0), topic_relatedness(model))
    for fallback in (FALLBACK_REPRESENTATIVE, FALLBACK_ABSTENTION):
        result = liquid(fitted, fallback, router=errors)
        choice = result.choice
        assert choice is not None
        routes = errors.routes(fitted, choice.delegate)
        expected = resolve(fitted, choice.delegate, routes, fallback)
        assert np.array_equal(result.resolution.counted, expected.counted)
        kept = (routes == KEEP_ROUTE) & ~fitted.casts
        assert kept.any()
        assert result.resolution.with_representative[kept].all()


# ---------------------------------------------------------------------------
# Judging by every topic, in two levels
# ---------------------------------------------------------------------------


def test_fit_strength_matches_fit_prior_with_one_mean() -> None:
    rng = np.random.default_rng(3)
    p = rng.beta(0.62 * 18, 0.38 * 18, size=4000)
    n = rng.integers(5, 40, size=4000)
    m = rng.binomial(n, p)
    prior = fit_prior(m, n)
    assert fit_strength(m, n, prior.mean) == pytest.approx(prior.strength, rel=1e-3)
    with pytest.raises(ValueError):
        fit_strength(m, n, 1.0)


def test_with_no_other_topic_evidence_two_levels_are_one(fitted: City) -> None:
    counts = delivered_counts(fitted, FALLBACK_REPRESENTATIVE)
    keep = 0
    alone = DeliveredCounts(
        fallback=counts.fallback,
        matches=tuple(m if k == keep else np.zeros_like(m) for k, m in enumerate(counts.matches)),
        trials=np.where(np.arange(fitted.topics)[None, :] == keep, counts.trials, 0),
        representative=np.where(
            np.arange(fitted.topics)[None, :] == keep, counts.representative, 0
        ),
    )
    one = corrected(alone, fitted)[keep]
    two = corrected_two_level(alone, fitted)[keep]
    finite = np.isfinite(one.candidates)
    assert np.allclose(one.candidates[finite], two.candidates[finite], rtol=1e-4)
    assert np.array_equal(np.isfinite(two.candidates), finite)
    assert np.allclose(one.representative, two.representative, rtol=1e-4)
    first = choose(fitted, alone, corrected(alone, fitted))
    second = choose(fitted, alone, corrected_two_level(alone, fitted))
    assert np.array_equal(first.delegate[:, keep], second.delegate[:, keep])


def test_two_level_judging_follows_the_rule(fitted: City) -> None:
    for fallback in (FALLBACK_REPRESENTATIVE, FALLBACK_ABSTENTION):
        counts = delivered_counts(fitted, fallback)
        estimates = corrected_two_level(counts, fitted)
        choice = choose_by_record(fitted, fallback, JUDGED_BY_ALL_TOPICS)
        assert np.array_equal(choice.delegate, choose(fitted, counts, estimates).delegate)
        for estimate in estimates:
            assert estimate.candidate_other is not None
            assert estimate.representative_other is not None
            finite = estimate.candidates[np.isfinite(estimate.candidates)]
            assert ((finite > 0) & (finite < 1)).all()
        assert np.all(choice.delegate[fitted.serves] == KEEP)
        assert np.all(choice.delegate[counts.trials == 0] == KEEP)


# ---------------------------------------------------------------------------
# The declared points
# ---------------------------------------------------------------------------


def test_twenty_points_in_nine_families() -> None:
    assert len(SWEEPS) == 20
    families = Counter(p.family for p in SWEEPS)
    assert families == {
        "record_length": 3,
        "turnout_spread": 2,
        "belief_structure": 3,
        "city_size": 2,
        "interest": 2,
        "router_error": 3,
        "trust_margin": 3,
        "judging": 1,
        "willing": 1,
    }
    names = [p.name for p in POINTS]
    assert len(set(names)) == len(names)
    for p in POINTS:
        assert point(p.name) is p


def test_carried_over_families_are_v1_points_exactly() -> None:
    carried = {"record_length", "turnout_spread", "belief_structure", "city_size"}
    for sweep in SWEEPS:
        if sweep.family in carried:
            assert sweep.city in v1_sweeps.SWEEPS
        else:
            assert sweep.city is v1_sweeps.PRIMARY_POINT
    assert MAIN_POINT.city is v1_sweeps.PRIMARY_POINT
    labels = {p.label: p.city for p in SWEEPS}
    assert labels["10 per topic"].history_per_topic == 10
    assert labels["100 per topic"].history_per_topic == 100
    assert labels["logit SD 1.0"].turnout_logit_sd == 1.0
    assert labels["logit SD 3.5"].turnout_logit_sd == 3.5
    assert labels["200 residents"].districts == 2
    assert labels["1,000 residents"].districts == 10
    assert labels["one strong factor (0.95)"].correlation == 0.95


def test_new_families_change_only_the_model_settings() -> None:
    changed: dict[str, dict[str, Any]] = {
        "interest.moderate_spread_1_0": {"interest_strength": 1.0},
        "interest.strong_spread_2_0": {"interest_strength": 2.0},
        "trust_margin.5_points": {"margin": 0.05},
        "trust_margin.10_points": {"margin": 0.10},
        "trust_margin.each_resident_s_own_0_to_10_points": {"margin_range": (0.0, 0.10)},
        "judging.also_by_other_topics": {"judging": JUDGED_BY_ALL_TOPICS},
        "willing.a_fifth_of_residents": {"willing_share": 0.2},
    }
    for name, settings in changed.items():
        sweep = point(name)
        expected = dataclasses.replace(
            MAIN_POINT, family=sweep.family, label=sweep.label, **settings
        )
        assert expected == sweep
    routers = {p.label: p.router for p in SWEEPS if p.family == "router_error"}
    assert routers == {
        "measured rates, related topic": RouterError(RELATED),
        "measured rates, random topic": RouterError(RANDOM),
        "three times the rates, related topic": RouterError(RELATED, 3.0),
    }


def test_baselines() -> None:
    for sweep in SWEEPS:
        base = baseline_of(sweep)
        if sweep.family == "belief_structure" and "0.87" not in sweep.label:
            assert base.label == "one factor matched to CES (0.87)"
        else:
            assert base is MAIN_POINT


def test_the_dial_and_positions() -> None:
    assert DIAL == (*TURNOUT_GRID, EVERYONE)
    assert 0.45 in DIAL
    assert MAIN_POINT.positions == 200
    assert all(p.positions == 48 for p in SWEEPS)
    with pytest.raises(ValueError):
        SWEEPS[0].config(49, 0.5)
    with pytest.raises(ValueError):
        MAIN_POINT.config(1, 0.55)
    assert MAIN_POINT.config(7, 0.5).seed == PRIMARY_SEED_BASE + 7
    assert MAIN_POINT.config(7, 0.5, seed=DEVELOPMENT).seed == DEVELOPMENT
    # A model-only point's city is the main run's
    assert point("interest.moderate_spread_1_0").config(3, 0.3) == MAIN_POINT.config(3, 0.3)


def test_everyone_voting(model: BeliefModel) -> None:
    population = MAIN_POINT.population(1, EVERYONE, model, seed=DEVELOPMENT)
    assert (population.turnout == 1.0).all()
    city = MAIN_POINT.build(population, EVERYONE)
    assert city.office_rate == 1.0
    assert city.casts.all() and city.direct_casts.all()
    # Only turnout changes: residents and questions are the city's own
    other = MAIN_POINT.population(1, 0.45, model, seed=DEVELOPMENT)
    assert np.array_equal(population.positions, other.positions)
    assert np.array_equal(population.evaluation.sincere, other.evaluation.sincere)


def test_willing_and_margins_hold_across_the_dial(model: BeliefModel) -> None:
    willing = point("willing.a_fifth_of_residents")
    own = point("trust_margin.each_resident_s_own_0_to_10_points")
    cities = [
        p.build(p.population(1, level, model, seed=DEVELOPMENT), level)
        for p in (willing, own)
        for level in (0.1, 0.9)
    ]
    assert np.array_equal(cities[0].willing, cities[1].willing)
    assert cities[0].willing.sum() == 100
    assert np.array_equal(cities[2].margin, cities[3].margin)
    assert ((cities[2].margin >= 0) & (cities[2].margin <= 0.10)).all()


def test_everyone_willing_gives_the_main_choices(model: BeliefModel) -> None:
    willing = point("willing.a_fifth_of_residents")
    everyone = dataclasses.replace(willing, willing_share=1.0)
    population = MAIN_POINT.population(1, 0.45, model, seed=DEVELOPMENT)
    main = MAIN_POINT.build(population, 0.45)
    same = everyone.build(population, 0.45)
    fifth = willing.build(population, 0.45)
    for fallback in (FALLBACK_REPRESENTATIVE, FALLBACK_ABSTENTION):
        assert np.array_equal(
            choose_by_record(main, fallback).delegate, choose_by_record(same, fallback).delegate
        )
        chosen = choose_by_record(fifth, fallback).delegate
        assert fifth.willing[chosen[chosen != KEEP]].all()


def test_a_point_runs_every_result(model: BeliefModel) -> None:
    sweep = point("router_error.measured_rates_related_topic")
    city, results = sweep.run(1, 0.45, model=model, seed=DEVELOPMENT)
    assert city.population.config.seed == DEVELOPMENT
    four = results[REPRESENTATIVE_FALLBACK]
    assert four.choice is not None
    errors = sweep.router_for(city, model)
    assert errors is not None
    expected = resolve(
        city,
        four.choice.delegate,
        errors.routes(city, four.choice.delegate),
        FALLBACK_REPRESENTATIVE,
    )
    assert np.array_equal(four.resolution.counted, expected.counted)
    assert MAIN not in {p.family for p in SWEEPS}


def test_the_judging_point_chooses_in_two_levels(fitted: City) -> None:
    judging = point("judging.also_by_other_topics")
    choices = judging.choices(fitted)
    assert choices is not None
    for fallback in (FALLBACK_REPRESENTATIVE, FALLBACK_ABSTENTION):
        assert np.array_equal(
            choices[fallback].delegate,
            choose_by_record(fitted, fallback, JUDGED_BY_ALL_TOPICS).delegate,
        )
    assert MAIN_POINT.choices(fitted) is None
