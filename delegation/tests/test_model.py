"""Tests for the model's city, choice rule, resolution and arrangements (delegation.model)."""

from __future__ import annotations

import numpy as np
import pytest

from delegation.comparison.arrangements import (
    delegation_network,
    elect_representatives,
    population_categories,
)
from delegation.comparison.beliefs import BeliefCityConfig, load_beliefs, simulate_belief_city
from delegation.comparison.choice import KEEP
from delegation.comparison.choice import Choice as V1Choice
from delegation.comparison.population import (
    NOT_CAST,
    PopulationConfig,
    simulate_population,
)
from delegation.graph import resolve_question
from delegation.model import (
    ABSTENTION_FALLBACK,
    DIRECT,
    FALLBACK_ABSTENTION,
    FALLBACK_REPRESENTATIVE,
    FULL_TURNOUT,
    NOBODY,
    REPRESENTATIVE,
    REPRESENTATIVE_FALLBACK,
    REPRESENTATIVE_WITH_DIRECT,
    Choice,
    build_city,
    candidate_mask,
    choose,
    choose_by_record,
    corrected,
    delivered_counts,
    exact_routes,
    fit_prior,
    liquid,
    representative_with_direct,
    resolve,
    run_arrangements,
    topic_rates,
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

FITTED = BeliefCityConfig(
    seed=3_000_101,
    districts=3,
    residents_per_district=40,
    history_questions_per_topic=12,
    evaluation_questions_per_topic=5,
    turnout_mean=0.45,
)


@pytest.fixture(scope="module")
def structural() -> City:
    return build_city(simulate_population(STRUCTURAL))


@pytest.fixture(scope="module")
def fitted() -> City:
    return build_city(simulate_belief_city(load_beliefs(), FITTED))


# ---------------------------------------------------------------------------
# The city and the start
# ---------------------------------------------------------------------------


def test_the_city_is_v1s(fitted: City) -> None:
    population = fitted.population
    again = simulate_belief_city(load_beliefs(), FITTED)
    assert np.array_equal(population.positions, again.positions)
    assert np.array_equal(population.evaluation.sincere, again.evaluation.sincere)
    v1 = elect_representatives(population)
    assert np.array_equal(fitted.election.elected, v1.elected)
    residents = ~fitted.serves
    # Ordinary residents vote exactly as in v1, in the start and when scored
    assert np.array_equal(fitted.casts[residents], population.evaluation.casts[residents])
    assert np.array_equal(fitted.record[residents], population.history.own_votes[residents])
    assert np.array_equal(fitted.direct_casts, population.evaluation.casts)


def test_representatives_take_part_at_the_office_rate(fitted: City) -> None:
    serves = fitted.serves
    assert serves.sum() == fitted.population.config.districts
    history = fitted.population.history
    expected = np.where(
        history.turnout_draw[serves] < fitted.office_rate, history.sincere[serves], NOT_CAST
    )
    assert np.array_equal(fitted.record[serves], expected)
    assert np.array_equal(
        fitted.casts[serves], fitted.population.evaluation.turnout_draw[serves] < fitted.office_rate
    )
    assert np.array_equal(fitted.representative[serves], np.flatnonzero(serves))


def test_build_city_is_deterministic() -> None:
    first = build_city(simulate_population(STRUCTURAL), willing_share=0.2, margin_range=(0, 0.1))
    second = build_city(simulate_population(STRUCTURAL), willing_share=0.2, margin_range=(0, 0.1))
    for name in ("record", "casts", "willing", "margin", "rates"):
        assert np.array_equal(getattr(first, name), getattr(second, name))


def test_topic_rates_keep_each_residents_overall_rate() -> None:
    rng = np.random.default_rng(3)
    turnout = np.concatenate([rng.uniform(0.001, 0.999, 200), [0.0, 1.0]])
    interest = rng.standard_normal((202, 8))
    for strength in (0.5, 1.0, 2.0):
        rates = topic_rates(turnout, interest, strength)
        assert np.allclose(rates.mean(axis=1), turnout, atol=1e-12)
        assert ((rates >= 0) & (rates <= 1)).all()
        # A resident votes more on the topics they care about
        middle = rates[:200]
        assert all(
            np.array_equal(np.argsort(middle[v], kind="stable"), np.argsort(interest[v], kind="stable"))
            for v in range(200)
        )
    assert np.array_equal(topic_rates(turnout, interest, 0.0), np.repeat(turnout[:, None], 8, axis=1))


def test_interest_moves_only_which_questions_a_resident_votes_on() -> None:
    population = simulate_belief_city(load_beliefs(), FITTED)
    plain = build_city(population)
    keen = build_city(population, interest_strength=2.0)
    assert np.array_equal(plain.election.elected, keen.election.elected)
    assert not np.array_equal(plain.casts, keen.casts)
    # Representatives attend at the office rate either way
    assert np.array_equal(plain.casts[plain.serves], keen.casts[keen.serves])


def test_willing_share_draws_exactly_that_share(structural: City) -> None:
    population = structural.population
    city = build_city(population, willing_share=0.2)
    assert city.willing.sum() == round(0.2 * population.size)
    assert build_city(population).willing.all()
    with pytest.raises(ValueError):
        build_city(population, willing_share=0.0)


# ---------------------------------------------------------------------------
# Evidence and the correction for luck
# ---------------------------------------------------------------------------


def _brute_counts(city: City, fallback: str, k: int, v: int, c: int) -> tuple[int, int, int]:
    columns = np.flatnonzero(city.population.history.dimension == k)
    record = city.record
    rep = city.representative[v]
    matches = trials = represented = 0
    for q in columns:
        if record[v, q] == NOT_CAST:
            continue
        trials += 1
        represented += int(record[rep, q] == record[v, q])
        if record[c, q] != NOT_CAST:
            matches += int(record[c, q] == record[v, q])
        elif fallback == FALLBACK_REPRESENTATIVE:
            matches += int(record[rep, q] == record[v, q])
    return matches, trials, represented


@pytest.mark.parametrize("fallback", [FALLBACK_REPRESENTATIVE, FALLBACK_ABSTENTION])
def test_delivered_counts_follow_the_card(structural: City, fallback: str) -> None:
    counts = delivered_counts(structural, fallback)
    rng = np.random.default_rng(1)
    for _ in range(200):
        k = int(rng.integers(structural.topics))
        v, c = (int(x) for x in rng.integers(structural.size, size=2))
        m, n, r = _brute_counts(structural, fallback, k, v, c)
        assert counts.matches[k][v, c] == m
        assert counts.trials[v, k] == n
        assert counts.representative[v, k] == r


def test_a_silent_candidate_delivers_what_the_representative_does(fitted: City) -> None:
    # Under the representative fallback a candidate who never voted delivers
    # exactly the representative's agreement; under abstention, nothing
    counts_4 = delivered_counts(fitted, FALLBACK_REPRESENTATIVE)
    counts_5 = delivered_counts(fitted, FALLBACK_ABSTENTION)
    silent = np.flatnonzero((fitted.record == NOT_CAST).all(axis=1))
    assert silent.size > 0, "the fixture should contain a resident without a past vote"
    for k in range(fitted.topics):
        assert np.array_equal(counts_4.matches[k][:, silent[0]], counts_4.representative[:, k])
        assert (counts_5.matches[k][:, silent[0]] == 0).all()


def test_fit_prior_recovers_a_known_pull() -> None:
    rng = np.random.default_rng(11)
    mean, strength = 0.62, 18.0
    p = rng.beta(mean * strength, (1 - mean) * strength, size=40_000)
    n = rng.integers(5, 40, size=p.size)
    m = rng.binomial(n, p)
    prior = fit_prior(m, n)
    assert prior.mean == pytest.approx(mean, abs=0.005)
    assert prior.strength == pytest.approx(strength, rel=0.08)
    assert prior.posterior_mean(np.array(3), np.array(3)) == pytest.approx(
        (3 + prior.strength * prior.mean) / (3 + prior.strength)
    )


def test_fit_prior_edge_cases() -> None:
    assert fit_prior(np.zeros(4, dtype=int), np.zeros(4, dtype=int)).pairs == 0
    certain = fit_prior(np.array([5, 7]), np.array([5, 7]))
    assert certain.mean == 1.0
    assert certain.posterior_mean(np.array(0), np.array(2)) == pytest.approx(1.0, abs=1e-3)
    with pytest.raises(ValueError):
        fit_prior(np.array([3]), np.array([2]))


def test_the_correction_removes_the_best_candidates_head_start() -> None:
    # Many candidates, short records: the raw best share overstates what the
    # chosen candidate delivers; the corrected estimate does not, on average
    rng = np.random.default_rng(5)
    voters, candidates, mean, strength = 400, 300, 0.6, 12.0
    truth = rng.beta(mean * strength, (1 - mean) * strength, size=(voters, candidates))
    n = rng.integers(4, 15, size=voters)
    m = rng.binomial(n[:, None], truth)
    prior = fit_prior(m, np.broadcast_to(n[:, None], m.shape))
    best = m.argmax(axis=1)
    rows = np.arange(voters)
    raw = m[rows, best] / n
    shrunk = prior.posterior_mean(m[rows, best], n)
    delivered = truth[rows, best]
    assert raw.mean() - delivered.mean() > 0.1
    assert abs(shrunk.mean() - delivered.mean()) < 0.02


# ---------------------------------------------------------------------------
# Choosing
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("fallback", [FALLBACK_REPRESENTATIVE, FALLBACK_ABSTENTION])
def test_choices_follow_the_rule(fitted: City, fallback: str) -> None:
    choice = choose_by_record(fitted, fallback)
    allowed = candidate_mask(fitted)
    held = choice.held
    assert not held[fitted.serves].any(), "a representative never delegates"
    assert not held[choice.trials == 0].any(), "no record on a topic keeps it"
    voters, topics = np.nonzero(held)
    delegates = choice.delegate[voters, topics]
    assert allowed[voters, delegates].all()
    assert (delegates != voters).all()
    assert (delegates != fitted.representative[voters]).all()
    beat = choice.candidate_estimate > choice.representative_estimate + fitted.margin[:, None]
    assert np.array_equal(held, beat & ~fitted.serves[:, None] & (choice.trials > 0))
    assert held.any() and (~held[~fitted.serves]).any()


def test_the_best_candidate_has_the_highest_corrected_estimate(fitted: City) -> None:
    counts = delivered_counts(fitted, FALLBACK_REPRESENTATIVE)
    estimates = corrected(counts, fitted)
    choice = choose(fitted, counts, estimates)
    for v, k in zip(*np.nonzero(choice.held), strict=True):
        scores = estimates[k].candidates[v]
        assert scores[choice.delegate[v, k]] == scores.max()


def test_a_trust_margin_only_removes_delegations() -> None:
    population = simulate_belief_city(load_beliefs(), FITTED)
    base = choose_by_record(build_city(population), FALLBACK_REPRESENTATIVE)
    strict = choose_by_record(build_city(population, margin=0.05), FALLBACK_REPRESENTATIVE)
    assert not (strict.held & ~base.held).any()
    assert strict.held.sum() < base.held.sum()
    kept_both = strict.held
    assert np.array_equal(strict.delegate[kept_both], base.delegate[kept_both])


def test_only_the_willing_are_chosen() -> None:
    population = simulate_belief_city(load_beliefs(), FITTED)
    city = build_city(population, willing_share=0.2)
    choice = choose_by_record(city, FALLBACK_REPRESENTATIVE)
    assert choice.held.any()
    assert city.willing[choice.delegate[choice.held]].all()


# ---------------------------------------------------------------------------
# Resolution
# ---------------------------------------------------------------------------


def _random_choice(city: City, seed: int, share: float) -> np.ndarray:
    rng = np.random.default_rng(seed)
    delegate = rng.integers(city.size, size=(city.size, city.topics))
    keep = (rng.random((city.size, city.topics)) > share) | (
        delegate == np.arange(city.size)[:, None]
    )
    delegate[keep] = KEEP
    delegate[city.serves] = KEEP
    return np.asarray(delegate, dtype=np.int64)


@pytest.mark.parametrize("seed", [0, 1, 2])
def test_resolution_matches_the_account_app(structural: City, seed: int) -> None:
    # Dense random delegations make chains and loops common
    delegate = _random_choice(structural, seed, share=0.8)
    population = structural.population
    # Low turnout, so that loops of people who did not vote are common
    casts = np.random.default_rng(seed + 100).random(structural.sincere.shape) < 0.3
    resolution = resolve(
        structural, delegate, exact_routes(structural), FALLBACK_ABSTENTION, casts=casts
    )
    categories = population_categories(population)
    network = delegation_network(
        population, V1Choice(delegate, np.full(delegate.shape, np.nan)), categories
    )
    questions = population.evaluation
    judgments = {
        (question, category.id): 1.0 if questions.dimension[q] == d else 0.0
        for q, question in enumerate(questions.ids)
        for d, category in enumerate(categories)
    }
    for q, question in enumerate(questions.ids):
        voting = {population.ids[v] for v in np.flatnonzero(casts[:, q])}
        app = resolve_question(network, question, population.ids, judgments, direct_voters=voting)
        for v, voter in enumerate(population.ids):
            end = population.index_of(app.resolver_of(voter))
            if resolution.own[v, q]:
                assert end == v
            elif resolution.found[v, q]:
                assert resolution.decider[v, q] == end and casts[end, q]
            elif resolution.failed[v, q]:
                assert not casts[end, q]
                assert resolution.loop_end[v, q] == (app.traces[voter].loop is not None)
            else:
                assert resolution.with_representative[v, q] and end == v
    assert resolution.loops.sum() > 0, "the fixture should contain loops"


def test_your_own_ballot_counts_when_you_vote(fitted: City) -> None:
    results = run_arrangements(fitted)
    for name in (REPRESENTATIVE_WITH_DIRECT, REPRESENTATIVE_FALLBACK, ABSTENTION_FALLBACK):
        r = results[name].resolution
        assert np.array_equal(r.counted[fitted.casts], fitted.sincere[fitted.casts])
    own = fitted.direct_casts
    assert np.array_equal(results[DIRECT].resolution.counted[own], fitted.sincere[own])
    assert (results[DIRECT].resolution.counted[~own] == NOT_CAST).all()


def test_the_representative_counts_always_under_arrangement_2(fitted: City) -> None:
    r = run_arrangements(fitted)[REPRESENTATIVE].resolution
    rep = fitted.representative
    expected = np.where(fitted.casts[rep], fitted.sincere[rep], NOT_CAST)
    assert np.array_equal(r.counted, expected)


def _nobody(city: City) -> Choice:
    plain = choose_by_record(city, FALLBACK_REPRESENTATIVE)
    return Choice(
        plain.fallback,
        np.full(plain.delegate.shape, KEEP, dtype=np.int64),
        plain.candidate_estimate,
        plain.representative_estimate,
        plain.trials,
        plain.estimates,
    )


def test_with_nobody_delegating_3_4_and_5_agree(fitted: City) -> None:
    base = representative_with_direct(fitted).resolution
    for fallback in (FALLBACK_REPRESENTATIVE, FALLBACK_ABSTENTION):
        r = liquid(fitted, fallback, choice=_nobody(fitted)).resolution
        assert np.array_equal(r.counted, base.counted)
        assert np.array_equal(r.decider, base.decider)


def test_the_fallback_matters_only_where_a_delegated_vote_found_nobody(fitted: City) -> None:
    choice = choose_by_record(fitted, FALLBACK_REPRESENTATIVE)
    four = liquid(fitted, FALLBACK_REPRESENTATIVE, choice=choice).resolution
    mixed = liquid(fitted, FALLBACK_ABSTENTION, choice=choice).resolution
    differ = four.counted != mixed.counted
    assert not (differ & ~four.failed).any()
    assert (mixed.counted[four.failed] == NOT_CAST).all()
    rep = fitted.representative[:, None]
    columns = np.arange(fitted.sincere.shape[1])[None, :]
    expected = np.where(fitted.casts[rep, columns], fitted.sincere[rep, columns], NOT_CAST)
    assert np.array_equal(four.counted[four.failed], np.broadcast_to(expected, four.counted.shape)[four.failed])


def test_deciders_and_counted_ballots_agree(fitted: City) -> None:
    for result in run_arrangements(fitted).values():
        r = result.resolution
        columns = np.broadcast_to(np.arange(r.counted.shape[1])[None, :], r.counted.shape)
        has = r.decider != NOBODY
        assert (r.counted[~has] == NOT_CAST).all()
        assert np.array_equal(r.counted[has], fitted.sincere[r.decider[has], columns[has]])
        if result.arrangement in (DIRECT, FULL_TURNOUT):
            # Nobody holds office, or everyone votes
            continue
        assert fitted.casts[r.decider[has], columns[has]].all()


def test_overhead_parts(structural: City) -> None:
    delegate = _random_choice(structural, 4, share=0.8)
    casts = np.random.default_rng(104).random(structural.sincere.shape) < 0.3
    r = resolve(
        structural, delegate, exact_routes(structural), FALLBACK_REPRESENTATIVE, casts=casts
    )
    people = structural.size
    for q in range(r.counted.shape[1]):
        hop = delegate[np.arange(people), structural.topic_of[q]]
        # Looped: the vote, passed on through people who did not vote,
        # comes back to its owner (whether or not the owner voted)
        for v in range(people):
            expected = False
            p, seen = int(hop[v]), {v}
            while p != KEEP:
                if p == v:
                    expected = True
                    break
                if casts[p, q] or p in seen:
                    break
                seen.add(p)
                p = int(hop[p])
            assert r.looped[v, q] == expected
        # Reached: some non-voter's next hop, or a representative a vote
        # fell back to
        passing = ~casts[:, q] & (hop != KEEP)
        targets = set(hop[passing].tolist())
        falling = (r.with_representative[:, q] | r.failed[:, q]) & (
            structural.representative != np.arange(people)
        )
        targets |= set(structural.representative[falling].tolist())
        assert set(np.flatnonzero(r.reached[:, q]).tolist()) == targets
    assert r.reached.any() and r.looped.any()
