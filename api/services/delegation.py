"""
Liquid democracy: the scenario, the creation checks, judgments and resolution.

Orchestration only. The delegation package does the routing, loop handling,
resolution and vote copying; voting/ does the counting.

Stateless and reproducible. The synthetic network and the curated ballot
papers are rebuilt from the scenario file and a seed, the viewer's changes
arrive with each request, and resolution reads only recorded judgments. The
same request therefore gives the same response.

Closed ballot papers are history. Each was resolved with the network as it
stood on the day it closed, the viewer's delegations of that day included,
so they do not change when the viewer edits their delegations, and
everyone's profile is read from them. Open ballot papers are resolved with
whatever the request carries and show what would count if voting closed now.

On each question, the first person in the chain who has already cast a
ballot decides for everyone reaching them. An uncast vote can pass on,
and a chain without a ballot falls back to the original voter's district
representative. An absent representative or explicit opt-out leaves no ballot.

Custom categories can use hosted Jev when the server enables it. Checking
open questions, scoring history and judging a draft have separate allowances.
Only explicit history requests can spend that allowance. They add judgments
for recommendations and hypothetical replays without changing closed results.
"""

from __future__ import annotations

import json
import os
from collections import Counter
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from tempfile import gettempdir
from threading import Lock
from time import monotonic
from typing import Literal, Protocol

import numpy as np

from delegation import (
    Category,
    CategoryId,
    GatherReport,
    InvalidCategoryError,
    InvalidNetworkError,
    Judgments,
    JudgmentSource,
    JudgmentStore,
    NestingReport,
    NestingSource,
    NestingStore,
    Network,
    Question,
    QuestionResolution,
    add_delegation,
    chain_length_counts,
    closing_chain,
    create_category,
    delegated_share,
    eligible_voters,
    gather_judgments,
    gather_nesting,
    loop_warnings,
    resolve_question,
    weight_gini,
    winners_differ,
    with_nesting,
)
from delegation.advice import Advice, Candidate, rank_candidates
from delegation.ballots import (
    InvalidChoiceError,
    ballot_for,
    choice_on,
    count,
    sincere_choice_for,
)
from delegation.scenario import (
    SCENARIO_SCHEMA,
    SCENARIO_SIMULATION,
    YES_NO,
    Measure,
    Scenario,
    ScenarioPaper,
    load_scenario,
)
from delegation.comparison.population import BoolArray, VoteArray
from delegation.presets import (
    LOOP_BACK,
    LOOP_CHANGE,
    NEVER_VOTED,
    STOPS_VOTING,
    busiest_delegate,
    first_loop,
)
from delegation.record import NOT_CAST, YES, personal_proxies
from delegation.representation import BallotRecord, FinalVote, decision_weights
from delegation.representatives import (
    OFFICE_RATE,
    DistrictElection,
    office_casts,
)
from delegation.simulate import (
    BY_RECORD,
    CITY,
    DIRECT,
    VIEWER,
    Simulation,
    cast_day,
    casts,
    district_area,
    jurisdictions,
    network_on,
    option_utilities,
    own_past_ballots,
    person_utilities,
    simulate_network,
)
from voting import DEFAULT_TIEBREAK_SEED, ElectionResult, random_tiebreak

from ..schemas.delegation import (
    CityVoteDistrictSchema,
    CityVoteResidentSchema,
    CityVoteResponse,
    CityVoteSiteSchema,
    BacktestQuestionSchema,
    BacktestRequest,
    BacktestResponse,
    BacktestRouteSchema,
    BacktestSummarySchema,
    OpenChangeSchema,
    BallotPaperSchema,
    CategorySchema,
    CategoryScoreSchema,
    ChainLengthSchema,
    ComparisonBallotSchema,
    CityDeciderSchema,
    CityDecisionSchema,
    CityHistorySchema,
    CityPaperSchema,
    CityQuestionSchema,
    CityResponse,
    CityTotalsSchema,
    DelegationChangeSchema,
    DelegationSchema,
    HeldVoteSchema,
    HistoryEntrySchema,
    InboxSchema,
    CategoryHistoryRequest,
    CategoryHistoryResponse,
    HistoryMatchSchema,
    HistoryScope,
    JudgmentCountsSchema,
    JudgmentsRequest,
    JudgmentsResponse,
    JurisdictionSchema,
    LoopWarningSchema,
    MatchSchema,
    MetricsSchema,
    OptionSchema,
    PastVoteSchema,
    PersonSchema,
    PresetLiteral,
    PresetLoopSchema,
    PresetSchema,
    ProfileDelegationSchema,
    ProfileReceivedSchema,
    ProfileResponse,
    ProfileStatsSchema,
    QuestionResultSchema,
    QuestionSchema,
    QuestionScoreSchema,
    ReceiptSchema,
    RecommendationsRequest,
    RecommendationsResponse,
    RecordSchema,
    ResolveRequest,
    ResolveResponse,
    ScenarioResponse,
    ArrangementLiteral,
    ScorecardCandidateSchema,
    ScorecardElectionSchema,
    ScorecardOutcomeSchema,
    ScorecardReplaySchema,
    ScorecardRequest,
    ScorecardResponse,
    ScorecardRowSchema,
    TallySchema,
    TraceCategorySchema,
    TraceFlowSchema,
    TraceKeptSchema,
    TraceOutcomesSchema,
    TraceQuestionSchema,
    TraceRequest,
    TraceResolverSchema,
    TraceResponse,
    TraceRoutingSchema,
    TraceScoreSchema,
    TraceStepSchema,
    TraceSweepSchema,
    TraceTopicSchema,
    TraceViewerSchema,
    ValidateRequest,
    ValidateResponse,
    ViewerChangeSchema,
    ViewerDelegationSchema,
)

REPO_ROOT = Path(__file__).resolve().parents[2]
ENV_FILE = REPO_ROOT / ".env.local"
CACHE_DIR_VARIABLE = "DELEGATION_CACHE_DIR"
LIVE_VARIABLE = "DELEGATION_LIVE_JUDGMENTS"
DAILY_CAP_VARIABLE = "DELEGATION_LIVE_DAILY_CATEGORIES"
MEASURE_CAP_VARIABLE = "DELEGATION_LIVE_DAILY_MEASURES"
HISTORY_CAP_VARIABLE = "DELEGATION_LIVE_DAILY_HISTORY_QUESTIONS"
# Separate UTC daily allowances. A full custom history is 260 + 47 questions.
DEFAULT_DAILY_CAP = 200
DEFAULT_MEASURE_CAP = 100
DEFAULT_HISTORY_CAP = 3070
HISTORY_BATCH_SIZE = 16
HISTORY_BATCH_SECONDS = 12
# Leave time for the last Jev call and the return trip to Next (60s timeout).
REVIEW_SECONDS = 43
_review_lock = Lock()
_usage_lock = Lock()
# The thresholds a traced question is routed at, to show what moving it does
TRACE_SWEEP = tuple(round(0.5 + 0.05 * step, 2) for step in range(10))
TRACE_ROWS = 12
DRAFT_ID = "draft"


class DelegationRequestError(ValueError):
    """Raised when a request cannot be honoured as sent; maps to HTTP 422."""


class LiveSource(JudgmentSource, NestingSource, Protocol):
    """A decision model that can judge both questions and nesting."""


@dataclass(frozen=True)
class RuntimeStores:
    """Where judgments for viewer-written categories are recorded."""

    judgments: JudgmentStore
    nesting: NestingStore
    # Daily spend counters. Tests can use in-memory stores without a usage file.
    usage: Path | None = None
    daily_cap: int = DEFAULT_DAILY_CAP
    daily_measure_cap: int = DEFAULT_MEASURE_CAP
    daily_history_cap: int = DEFAULT_HISTORY_CAP


# ---------------------------------------------------------------------------
# Process-wide defaults (the router's dependencies)
# ---------------------------------------------------------------------------


@lru_cache(maxsize=1)
def _scenario() -> Scenario:
    return load_scenario()


@lru_cache(maxsize=1)
def _simulation() -> Simulation:
    scenario = _scenario()
    return simulate_network(
        scenario.pool,
        SCENARIO_SIMULATION,
        scenario.nesting,
        scenario.wordings,
        scenario.history,
        viewer_position=scenario.viewer.position,
    )


def _cache_directory() -> Path:
    from delegation.jev import read_setting

    configured = read_setting(CACHE_DIR_VARIABLE, ENV_FILE)
    if configured:
        return Path(configured)
    # The deployed code is read-only. This cache and its counters are local
    # to each running instance, so the provider's account cap still matters.
    if os.environ.get("VERCEL") == "1":
        return Path(gettempdir()) / "delegation"
    return REPO_ROOT / ".cache" / "delegation"


@lru_cache(maxsize=1)
def default_stores() -> RuntimeStores:
    """Recorded judgments for viewer-written categories."""
    from delegation.jev import read_setting

    directory = _cache_directory()
    cap = read_setting(DAILY_CAP_VARIABLE, ENV_FILE)
    measures = read_setting(MEASURE_CAP_VARIABLE, ENV_FILE)
    history = read_setting(HISTORY_CAP_VARIABLE, ENV_FILE)
    return RuntimeStores(
        judgments=JudgmentStore(directory / "judgments.jsonl"),
        nesting=NestingStore(directory / "nesting.jsonl"),
        usage=directory / "usage.json",
        daily_cap=int(cap) if cap and cap.isdigit() else DEFAULT_DAILY_CAP,
        daily_measure_cap=(
            int(measures) if measures and measures.isdigit() else DEFAULT_MEASURE_CAP
        ),
        daily_history_cap=(
            int(history) if history and history.isdigit() else DEFAULT_HISTORY_CAP
        ),
    )


@lru_cache(maxsize=1)
def _jev_source(key: str) -> LiveSource:
    from delegation.jev import JevSource

    # A review is interactive. Retry only at the viewer's request.
    return JevSource(key, timeout=8.0, attempts=1)


def default_source() -> LiveSource | None:
    """
    Hosted Jev, when the server is set up to ask it.

    Live judgments cost money, so they need both an API key and an explicit
    switch. With either missing this returns None and nothing is asked.
    """
    from delegation.jev import read_api_key, read_setting

    switch = (read_setting(LIVE_VARIABLE, ENV_FILE) or "").lower()
    if switch not in {"1", "true", "yes", "on"}:
        return None
    key = read_api_key(ENV_FILE)
    return _jev_source(key) if key else None


# ---------------------------------------------------------------------------
# Shared pieces
# ---------------------------------------------------------------------------


def _pool_ids(scenario: Scenario) -> set[CategoryId]:
    return {category.id for category in scenario.categories}


def _category(text: str, stores: RuntimeStores) -> Category:
    """
    The category for some text, in the wording it is already known by.

    A category's identity ignores case and whitespace, but a judgment
    records the exact wording the model was asked about. Reusing the pool's
    wording, or the wording a written category was first judged under, lets
    every spelling of a category share its judgments.
    """
    try:
        category = create_category(text)
    except InvalidCategoryError as error:
        raise DelegationRequestError(str(error)) from error
    known = _scenario().category(category.id)
    if known is not None:
        return known
    wording = stores.judgments.wording(category.id)
    return Category(category.id, wording) if wording is not None else category


@lru_cache(maxsize=2)
def _resident_proxies(no_record: bool) -> dict[str, str]:
    """The same city choosing one person per delegator instead of one per topic."""
    sim = _simulation()
    assert sim.past is not None and sim.choice is not None
    own, _ = _viewer_past(NEVER_VOTED if no_record else None)
    return personal_proxies(
        sim.past, own, VIEWER, sim.config.seed,
        choosing={p for p, behaviour in sim.behaviours.items() if behaviour == BY_RECORD},
        representatives=sim.representatives,
        office_votes=sim.office_votes,
    )


def _proxy_network(
    person: str | None, preset: PresetLiteral | None
) -> dict[str, str] | None:
    """A null choice means topic routing. A proxy needs no category scores."""
    if person is None:
        return None
    if person == VIEWER or person not in _simulation().network.persons:
        raise DelegationRequestError("Choose another person in the city or its directory.")
    return {**_resident_proxies(preset == NEVER_VOTED), VIEWER: person}


def _viewer_network(
    delegations: list[ViewerDelegationSchema], stores: RuntimeStores, *, day: int | None = None
) -> Network:
    """Apply the same viewer choices to today's city or a historical snapshot."""
    network = _simulation().network if day is None else _others_on(day)
    for item in delegations:
        try:
            network = add_delegation(
                network, VIEWER, _category(item.category, stores), item.delegate
            )
        except InvalidNetworkError as error:
            raise DelegationRequestError(str(error)) from error
    return _with_recorded_nesting(network, stores)


def _viewer_categories(network: Network) -> list[Category]:
    return [network.categories[d.category] for d in network.delegations_of(VIEWER)]


def _with_recorded_nesting(network: Network, stores: RuntimeStores) -> Network:
    """Add any recorded nesting that involves a category the viewer wrote."""
    scenario = _scenario()
    pool = _pool_ids(scenario)
    held = _viewer_categories(network)
    pairs = [
        (first, second)
        for first in held
        for second in held
        if first.id != second.id and not (first.id in pool and second.id in pool)
    ]
    if not pairs:
        return network
    found = gather_nesting(
        pairs,
        stores.nesting,
        model=scenario.model,
        threshold=scenario.nesting_threshold,
    ).nesting
    for pair in sorted(found):
        try:
            network = with_nesting(network, network.nesting | {pair})
        except InvalidNetworkError:
            continue  # it would make the nesting loop; leave it out
    return network


def _judgments(
    network: Network, questions: list[Question], stores: RuntimeStores
) -> tuple[Judgments, list[Category]]:
    """
    Every recorded judgment the network can use, and the viewer's categories
    that are missing some.
    """
    scenario = _scenario()
    pool = _pool_ids(scenario)
    written = [
        category for category in _viewer_categories(network) if category.id not in pool
    ]
    judgments = dict(scenario.judgments)
    unjudged: list[Category] = []
    if written:
        report = gather_judgments(
            questions, written, stores.judgments, model=scenario.model
        )
        judgments.update(report.judgments)
        missing = {category_id for _, category_id in report.missing}
        unjudged = [category for category in written if category.id in missing]
    return judgments, unjudged


def _category_schema(
    category: Category, network: Network | None = None
) -> CategorySchema:
    scenario = _scenario()
    nesting = network.nesting if network is not None else scenario.nesting
    return CategorySchema(
        id=category.id,
        text=category.text,
        in_pool=category.id in _pool_ids(scenario),
        inside=sorted(broad for narrow, broad in nesting if narrow == category.id),
        same_as=[
            other for other in scenario.group_of(category.id) if other != category.id
        ],
    )


def _home(network: Network, person: str) -> str | None:
    """The district a person lives in, if they live in the city."""
    return next(
        (r for r in sorted(network.persons[person].residences) if r != CITY), None
    )


def _person_schema(person: str) -> PersonSchema:
    simulation = _simulation()
    network = simulation.network
    return PersonSchema(
        id=person,
        name=simulation.names[person],
        username=simulation.usernames[person],
        home=_home(network, person),
        residences=sorted(network.persons[person].residences),
        behaviour=simulation.behaviours.get(person),
        location=(
            list(simulation.homes[person]) if person in simulation.homes else None
        ),
    )


def _open_questions(scenario: Scenario) -> list[Question]:
    """The questions still open: the only ones a new delegation can affect."""
    return [
        question for entry in scenario.open_papers for question in entry.paper.questions
    ]


def _question_schema(measure: Measure) -> QuestionSchema:
    question = measure.question
    site = measure.site
    return QuestionSchema(
        id=question.id,
        label=measure.label,
        kind=measure.kind,
        title=question.title,
        summary=question.summary,
        ballot_type=measure.ballot_type,
        method="plurality",
        wording=measure.wording,
        fiscal=measure.fiscal,
        placed_by=measure.placed_by,
        argument_for=measure.argument_for,
        argument_against=measure.argument_against,
        site=list(site) if site is not None else None,
        options=[
            OptionSchema(id=o.id, name=o.name)
            for o in question.options
        ],
    )


def _paper_schema(entry: ScenarioPaper, network: Network) -> BallotPaperSchema:
    return BallotPaperSchema(
        id=entry.id,
        title=entry.title,
        jurisdiction=entry.paper.jurisdiction,
        closes_in_days=entry.closes_in_days,
        opens_in_days=entry.opens_in_days,
        status="open" if entry.is_open else "closed",
        eligible_voters=len(eligible_voters(network, entry.paper.jurisdiction)),
        questions=[_question_schema(measure) for measure in entry.measures],
    )


# ---------------------------------------------------------------------------
# The day's allowance of newly judged categories
# ---------------------------------------------------------------------------


def _today() -> str:
    return datetime.now(timezone.utc).date().isoformat()


Counted = Literal["categories", "measures", "history"]


def _usage_today(stores: RuntimeStores) -> dict[str, int]:
    """Today's counts of what the decision model was newly asked about."""
    if stores.usage is None or not stores.usage.exists():
        return {}
    try:
        record = json.loads(stores.usage.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    if not isinstance(record, dict) or record.get("day") != _today():
        return {}
    return {
        key: value
        for key, value in record.items()
        if key != "day" and isinstance(value, int) and not isinstance(value, bool)
    }


def _used_today(stores: RuntimeStores, what: Counted = "categories") -> int:
    return _usage_today(stores).get(what, 0)


def _allowance_left(stores: RuntimeStores, what: Counted = "categories") -> bool:
    cap = {
        "categories": stores.daily_cap,
        "measures": stores.daily_measure_cap,
        "history": stores.daily_history_cap,
    }[what]
    return _used_today(stores, what) < cap


def _reserve(stores: RuntimeStores, what: Counted) -> bool:
    """Count one live attempt before any calls, including failed attempts."""
    with _usage_lock:
        if not _allowance_left(stores, what):
            return False
        if stores.usage is not None:
            used = _usage_today(stores)
            used[what] = used.get(what, 0) + 1
            stores.usage.parent.mkdir(parents=True, exist_ok=True)
            pending = stores.usage.with_suffix(".tmp")
            pending.write_text(
                json.dumps({"day": _today(), **used}, sort_keys=True), encoding="utf-8"
            )
            pending.replace(stores.usage)
        return True


# ---------------------------------------------------------------------------
# GET /scenario
# ---------------------------------------------------------------------------


def scenario_response(live: bool, live_measures: bool) -> ScenarioResponse:
    """The simulated network, the ballot papers, and the viewer's starting account."""
    scenario = _scenario()
    simulation = _simulation()
    network = simulation.network

    return ScenarioResponse(
        scenario=SCENARIO_SCHEMA,
        city=scenario.city,
        provisional=sorted(scenario.provisional),
        model=scenario.model,
        seed=simulation.config.seed,
        threshold=scenario.threshold,
        viewer=VIEWER,
        viewer_representative=_election().elected,
        live_judgments=live,
        live_measures=live_measures,
        jurisdictions=[
            JurisdictionSchema(
                id=jurisdiction,
                name=(
                    scenario.city
                    if jurisdiction == CITY
                    else scenario.districts.get(
                        jurisdiction, f"District {jurisdiction[-1]}"
                    )
                ),
                area=(
                    None
                    if jurisdiction == CITY
                    else list(district_area(simulation.config, jurisdiction))
                ),
            )
            for jurisdiction in jurisdictions(simulation.config)
        ],
        persons=[_person_schema(person) for person in network.persons],
        proxies=_resident_proxies(False),
        proxies_without_record=_resident_proxies(True),
        categories=[_category_schema(category) for category in scenario.categories],
        delegations=[
            DelegationSchema(
                delegator=d.delegator, category=d.category, delegate=d.delegate
            )
            for d in network.delegations
        ],
        viewer_delegations=[
            ViewerDelegationSchema(category=category, delegate=delegate)
            for category, delegate in scenario.viewer.delegations
        ],
        viewer_changes=[
            ViewerChangeSchema(day=day, category=text, before=before, after=after)
            for day, text, before, after in sorted(
                scenario.viewer.changes, key=lambda change: -change[0]
            )
        ],
        ballot_papers=[_paper_schema(entry, network) for entry in scenario.papers],
        history=_city_history_schema(),
        presets=list(_presets()),
    )


@lru_cache(maxsize=1)
def _presets() -> tuple[PresetSchema, ...]:
    """
    The starting states the app offers beside the usual one, each showing
    one break (delegation/presets.py). A preset whose break the city does
    not produce is left out.
    """
    scenario = _scenario()
    start = [
        ViewerDelegationSchema(category=text, delegate=delegate)
        for text, delegate in scenario.viewer.delegations
    ]
    presets: list[PresetSchema] = []

    initial = _network_on(0)
    busiest = busiest_delegate(_open_resolutions(initial, all_voters=True), VIEWER)
    if busiest is not None:
        # A silent delegate may now pass a question on. Count only votes
        # that still end with them after their own ballots are removed.
        silent_votes = [
            voter
            for result in _open_resolutions(
                initial, all_voters=True, silent=frozenset({busiest.delegate})
            )
            for voter, trace in result.traces.items()
            if trace.resolver == busiest.delegate and voter != busiest.delegate
        ]
        yours = silent_votes.count(VIEWER)
        presets.append(
            PresetSchema(
                id=STOPS_VOTING,
                delegations=start,
                record=True,
                silent=busiest.delegate,
                silent_yours=yours,
                silent_others=len(silent_votes) - yours,
            )
        )

    presets.append(
        PresetSchema(
            id=NEVER_VOTED,
            delegations=[],
            record=False,
            silent=None,
            silent_yours=None,
            silent_others=None,
        )
    )

    changed = [*scenario.viewer.delegations, LOOP_CHANGE]
    network: Network | None = _others_on(0)
    by_text = {category.text: category for category in scenario.categories}
    try:
        for category, held in changed:
            assert network is not None
            network = add_delegation(network, VIEWER, by_text[category], held)
    except (KeyError, InvalidNetworkError):
        network = None  # the change no longer fits the city
    found = (
        first_loop(_open_resolutions(network, all_voters=False), VIEWER)
        if network is not None
        else None
    )
    if found is not None and network is not None:
        resolution, trace = found
        assert trace.loop is not None
        start_at = trace.loop.index(VIEWER)
        loop = [*trace.loop[start_at:], *trace.loop[:start_at]]
        paper = next(
            entry
            for entry in scenario.papers
            if any(m.question.id == resolution.question for m in entry.measures)
        )
        categories: list[str] = []
        for person in loop:
            decision = resolution.decisions[person]
            assert decision.category is not None
            categories.append(network.categories[decision.category].text)
        presets.append(
            PresetSchema(
                id=LOOP_BACK,
                delegations=[
                    ViewerDelegationSchema(category=category, delegate=held)
                    for category, held in changed
                ],
                record=True,
                silent=None,
                silent_yours=None,
                silent_others=None,
                loop=PresetLoopSchema(
                    ballot_paper=paper.id,
                    question_id=resolution.question,
                    title=next(
                        m.question.title
                        for m in paper.measures
                        if m.question.id == resolution.question
                    ),
                    loop=loop,
                    categories=categories,
                ),
            )
        )
    return tuple(presets)


def _open_resolutions(
    network: Network, all_voters: bool, silent: frozenset[str] = frozenset()
) -> list[QuestionResolution]:
    """
    Every question on the open papers issued to the viewer, resolved on
    recorded judgments: for everyone it was issued to, or for the viewer
    alone.
    """
    scenario = _scenario()
    resolutions: list[QuestionResolution] = []
    for entry in scenario.papers:
        if not entry.is_open:
            continue
        voters = frozenset(eligible_voters(network, entry.paper.jurisdiction))
        if VIEWER not in voters:
            continue
        for measure in entry.measures:
            direct, _ = _turnout(entry, measure, silent)
            resolutions.append(
                resolve_question(
                    network,
                    measure.question.id,
                    voters if all_voters else frozenset({VIEWER}),
                    scenario.judgments,
                    threshold=scenario.threshold,
                    direct_voters=direct,
                )
            )
    return resolutions


def _silent(preset: PresetLiteral | None) -> frozenset[str]:
    """Who casts nothing on the open papers under a preset."""
    if preset != STOPS_VOTING:
        return frozenset()
    for item in _presets():
        if item.id == preset and item.silent is not None:
            return frozenset({item.silent})
    return frozenset()


def _city_history_schema() -> CityHistorySchema:
    """The direct-voting years and what residents chose from those records."""
    scenario = _scenario()
    simulation = _simulation()
    choice = simulation.choice
    if choice is None:
        raise RuntimeError("The scenario's city was built without its history")
    history = scenario.history
    residents = [
        person for person in simulation.behaviours if person in simulation.homes
    ]
    choosing = [p for p in residents if simulation.behaviours[p] == BY_RECORD]
    per_person = [
        sum(1 for pair in simulation.considered if pair[0] == person)
        for person in choosing
    ]
    config = simulation.config
    return CityHistorySchema(
        switch_day=history.switch_day,
        first_closed_day=min(paper.closes for paper in history.papers),
        questions=len(history.questions),
        papers=len(history.papers),
        kept_everything=sum(1 for p in residents if simulation.behaviours[p] == DIRECT),
        choosing=len(choosing),
        fewest_considered=min(per_person, default=0),
        most_considered=max(per_person, default=0),
        considered=choice.considered,
        delegated=len(choice.chosen),
        reciprocal_pairs=sum(
            link.delegator < link.delegate
            and simulation.network.delegate_for(link.delegate, link.category) == link.delegator
            for link in choice.chosen
        ),
        no_record=choice.no_record,
        no_improvement=choice.no_improvement,
        trusted_by=config.trusted_by,
        delegate_turnout=config.delegate_turnout,
    )


def _viewer_past(preset: PresetLiteral | None = None) -> tuple[VoteArray, BoolArray]:
    """
    The viewer's own ballots in the direct-voting years: every past question
    issued to them, voted sincerely from their authored position. Under the
    never-voted preset the same questions were issued and none was voted.
    """
    votes, issued = _viewer_record()
    if preset == NEVER_VOTED:
        return np.full_like(votes, NOT_CAST), issued
    return votes, issued


@lru_cache(maxsize=1)
def _viewer_record() -> tuple[VoteArray, BoolArray]:
    scenario = _scenario()
    simulation = _simulation()
    return own_past_ballots(
        simulation.config,
        scenario.history,
        VIEWER,
        simulation.network.persons[VIEWER].residences,
        scenario.viewer.position,
        simulation.homes.get(VIEWER),
    )


def _past_for(person: str, preset: PresetLiteral | None = None) -> list[PastVoteSchema]:
    """Someone's own ballots in the direct-voting years, most recent first."""
    past = _simulation().past
    if past is None:
        return []
    if person == VIEWER:
        votes, issued = _viewer_past(preset)
    elif person in past.people:
        row = past.people.index(person)
        votes, issued = past.votes[row], past.issued[row]
    else:
        return []
    history = _scenario().history
    by_id = {entry.question.id: entry for entry in history.questions}
    column = {question: index for index, question in enumerate(past.questions)}
    entries: list[PastVoteSchema] = []
    for paper in sorted(history.papers, key=lambda paper: -paper.closes):
        for question_id in paper.questions:
            if not issued[column[question_id]]:
                continue
            ballot = int(votes[column[question_id]])
            entry = by_id[question_id]
            entries.append(
                PastVoteSchema(
                    paper=paper.id,
                    jurisdiction=paper.jurisdiction,
                    closed_days_ago=-paper.closes,
                    question_id=question_id,
                    kind=entry.kind,
                    title=entry.question.title,
                    summary=entry.question.summary,
                    voted=ballot != NOT_CAST,
                    choice=(
                        None if ballot == NOT_CAST else "yes" if ballot == YES else "no"
                    ),
                )
            )
    return entries


# ---------------------------------------------------------------------------
# POST /delegations/validate
# ---------------------------------------------------------------------------


def validate_response(
    request: ValidateRequest, stores: RuntimeStores
) -> ValidateResponse:
    """
    Run the creation checks on one proposed delegation.

    Raises:
        DelegationRequestError: If the viewer's existing delegations or the
            proposed category text are invalid
    """
    scenario = _scenario()
    network = _viewer_network(request.viewer_delegations, stores)
    category = _category(request.proposed.category, stores)

    try:
        proposed = add_delegation(network, VIEWER, category, request.proposed.delegate)
    except InvalidNetworkError as error:
        return ValidateResponse(
            accepted=False,
            reason=str(error),
            chain=None,
            category=_category_schema(category, network),
            judged=category.id in _pool_ids(scenario),
            warnings=[],
        )

    chain = closing_chain(network, VIEWER, category.id, request.proposed.delegate)
    proposed = _with_recorded_nesting(proposed, stores)
    questions = _open_questions(scenario)
    judgments, unjudged = _judgments(proposed, questions, stores)
    warned = set(
        loop_warnings(
            proposed,
            VIEWER,
            category.id,
            [question.id for question in questions],
            judgments,
            threshold=request.threshold,
        )
    )
    return ValidateResponse(
        accepted=True,
        reason=None,
        chain=list(chain) if chain else None,
        category=_category_schema(category, proposed),
        judged=category not in unjudged,
        warnings=[
            LoopWarningSchema(
                ballot_paper=entry.id, question_id=question.id, title=question.title
            )
            for entry in scenario.open_papers
            for question in entry.paper.questions
            if question.id in warned
        ],
    )


# ---------------------------------------------------------------------------
# POST /judgments
# ---------------------------------------------------------------------------


def judgments_response(
    request: JudgmentsRequest, stores: RuntimeStores, source: LiveSource | None
) -> JudgmentsResponse:
    """
    Make sure a category has judgments for every open question.

    A pool category already has them. For a category the viewer wrote,
    recorded judgments are used first and the rest are asked of the decision
    model when one is available and the day's allowance of new categories
    is not used up. Nesting against the viewer's other categories is judged
    the same way. Historical comparisons have their own opt-in endpoint.

    Raises:
        DelegationRequestError: If a category text is invalid
    """
    scenario = _scenario()
    pool = _pool_ids(scenario)
    questions = _open_questions(scenario)
    deadline = monotonic() + REVIEW_SECONDS

    def wordings() -> tuple[Category, list[Category]]:
        category = _category(request.category, stores)
        held = [
            other
            for other in (_category(text, stores) for text in request.held)
            if other.id != category.id
        ]
        return category, held

    def scores(live: LiveSource | None = None) -> GatherReport:
        return gather_judgments(
            questions,
            [] if category.id in pool else [category],
            stores.judgments,
            model=scenario.model,
            source=live,
            stop_on_failure=True,
            deadline=deadline,
        )

    def comparisons(live: LiveSource | None = None) -> NestingReport:
        pairs = [
            pair
            for other in held
            if not (category.id in pool and other.id in pool)
            for pair in ((category, other), (other, category))
        ]
        return gather_nesting(
            pairs,
            stores.nesting,
            model=scenario.model,
            source=live,
            threshold=scenario.nesting_threshold,
        )

    # Reads stay available during a live review. Only one writer asks Jev at
    # a time in the demo process. Recheck after waiting for a duplicate.
    category, held = wordings()
    report, nested = scores(), comparisons()
    limited = False
    failures: list[str] = []
    if request.allow_live and source is not None and (report.missing or nested.missing):
        with _review_lock:
            # The first writer determines the exact spelling used in cache keys.
            category, held = wordings()
            report, nested = scores(), comparisons()
            if report.missing or nested.missing:
                if monotonic() >= deadline:
                    failures.append("The review timed out.")
                elif not _reserve(stores, "categories"):
                    limited = True
                else:
                    if report.missing:
                        report = scores(source)
                    if nested.missing and not report.missing and monotonic() < deadline:
                        nested = comparisons(source)

    judgments = scenario.judgments if category.id in pool else report.judgments
    counts = JudgmentCountsSchema(
        recorded=len(questions) if category.id in pool else report.recorded,
        fetched=report.fetched,
        missing=len(report.missing),
    )
    failures.extend(report.failures)
    failures.extend(nested.failures)
    nesting = scenario.nesting | nested.nesting

    return JudgmentsResponse(
        category=_category_schema(category),
        model=scenario.model,
        live=request.allow_live and source is not None,
        judgments=counts,
        nesting=JudgmentCountsSchema(
            recorded=nested.recorded,
            fetched=nested.fetched,
            missing=len(nested.missing),
        ),
        inside=[other.text for other in held if (category.id, other.id) in nesting],
        contains=[other.text for other in held if (other.id, category.id) in nesting],
        scores=[
            QuestionScoreSchema(
                ballot_paper=entry.id,
                question_id=question.id,
                title=question.title,
                probability=judgments.get((question.id, category.id)),
            )
            for entry in scenario.open_papers
            for question in entry.paper.questions
        ],
        limited=limited,
        failures=failures,
    )


# ---------------------------------------------------------------------------
# POST /category-history
# ---------------------------------------------------------------------------


def _history_questions(scope: HistoryScope) -> list[Question]:
    """Keep the record used for advice separate from the later replay period."""
    scenario = _scenario()
    if scope == "record":
        return [item.question for item in scenario.history.questions]
    return [q for entry in scenario.closed_papers for q in entry.paper.questions]


def _history_scores(
    questions: list[Question], category: Category, stores: RuntimeStores
) -> GatherReport:
    return gather_judgments(questions, [category], stores.judgments, model=_scenario().model)


def _history_matches(
    questions: list[Question], category: Category, report: GatherReport
) -> list[tuple[Question, float]]:
    threshold = _scenario().threshold
    return [
        (question, score)
        for question in questions
        if (score := report.judgments.get((question.id, category.id))) is not None
        and score >= threshold
    ]


def category_history_response(
    request: CategoryHistoryRequest, stores: RuntimeStores, source: LiveSource | None
) -> CategoryHistoryResponse:
    """Read saved scores or resume one bounded batch at the first missing question."""
    scenario = _scenario()
    category = _category(request.category, stores)
    if category.id in _pool_ids(scenario):
        raise DelegationRequestError("Choose a custom category. Built-in topics already have a record.")
    questions = _history_questions(request.scope)
    report = _history_scores(questions, category, stores)
    live = source is not None and stores.daily_cap > 0 and stores.daily_history_cap > 0
    failures: list[str] = []
    fetched = 0
    if request.allow_live and live and report.missing:
        # Share the open-review lock so concurrent requests agree on the first
        # spelling of a category. Readers never need to wait for the model.
        if not _review_lock.acquire(timeout=HISTORY_BATCH_SECONDS):
            failures.append("Another review is in progress. Try again shortly.")
        else:
            try:
                category = _category(request.category, stores)
                report = _history_scores(questions, category, stores)
                wanted = {qid for qid, _ in report.missing[:HISTORY_BATCH_SIZE]}
                deadline = monotonic() + HISTORY_BATCH_SECONDS
                for question in questions:
                    if question.id not in wanted:
                        continue
                    if monotonic() >= deadline or not _reserve(stores, "history"):
                        break
                    batch = gather_judgments(
                        [question], [category], stores.judgments,
                        model=scenario.model, source=source,
                    )
                    fetched += batch.fetched
                    if batch.missing:
                        failures.extend(batch.failures or ("Jev left a question unanswered.",))
                        break
                report = _history_scores(questions, category, stores)
            finally:
                _review_lock.release()

    return CategoryHistoryResponse(
        category=_category_schema(category),
        scope=request.scope,
        model=scenario.model,
        threshold=scenario.threshold,
        live=live,
        limited=live and bool(report.missing) and not _allowance_left(stores, "history"),
        judgments=JudgmentCountsSchema(
            recorded=report.recorded - fetched,
            fetched=fetched,
            missing=len(report.missing),
        ),
        matches=[
            HistoryMatchSchema(question_id=q.id, title=q.title, probability=score)
            for q, score in _history_matches(questions, category, report)
        ],
        failures=failures,
    )


# ---------------------------------------------------------------------------
# POST /resolve
# ---------------------------------------------------------------------------


def _tally(result: ElectionResult) -> TallySchema:
    return TallySchema(
        method="plurality",
        winners=result.winners,
        counts=result.vote_counts,
        abstentions=result.abstentions,
        total_ballots=result.total_ballots,
        tiebreak_applied=result.tiebreak_applied,
    )


def _metrics(
    resolution: QuestionResolution, votes: Mapping[str, FinalVote] | None = None,
) -> MetricsSchema:
    # Drafts have no ballots, so only the route endpoints are known.
    weights = decision_weights(votes) if votes is not None else resolution.weights()
    total = len(resolution.traces)
    delegated = delegated_share(resolution)
    represented = 0.0
    if votes is not None and total:
        delegated = sum(v.how == "delegated" for v in votes.values()) / total
        represented = sum(v.how == "representative" for v in votes.values()) / total
    heaviest: str | None = None
    if weights:
        top = max(weights.values())
        # Ties go to the smallest id, so the answer never depends on order.
        heaviest = min(person for person, weight in weights.items() if weight == top)
    return MetricsSchema(
        voters=len(resolution.voters),
        delegated_share=round(delegated, 4),
        representative_share=round(represented, 4),
        largest_share=round(max(weights.values(), default=0) / total, 4) if total else 0.0,
        largest_resolver=heaviest,
        gini=round(weight_gini(resolution, weights), 4),
        chain_lengths=[
            ChainLengthSchema(hops=hops, votes=votes)
            for hops, votes in chain_length_counts(resolution).items()
        ],
        loops=[list(loop) for loop in resolution.loops],
    )


@dataclass(frozen=True)
class _RepresentativeBaseline:
    """Closed question with personal ballots held fixed and delegation removed."""

    votes: Mapping[str, FinalVote]
    tally: ElectionResult


@dataclass(frozen=True)
class _Resolved:
    """One question, including the representative comparison after it closes."""

    measure: Measure
    voters: frozenset[str]
    resolution: QuestionResolution
    record: BallotRecord
    votes: Mapping[str, FinalVote]
    # People who have not filled in an open paper yet, and the day they will
    pending: Mapping[str, int]
    delegated: ElectionResult
    direct: ElectionResult
    baseline: _RepresentativeBaseline | None

    @property
    def question(self) -> Question:
        return self.measure.question

    @property
    def cast(self) -> Mapping[str, list[str]]:
        return self.record.cast


def _receipt(network: Network, resolved: _Resolved) -> ReceiptSchema | None:
    resolution = resolved.resolution
    trace = resolution.traces.get(VIEWER)
    if trace is None:
        return None  # the viewer is not issued this ballot paper
    decision = resolution.decisions[VIEWER]
    vote = resolved.votes[VIEWER]
    return ReceiptSchema(
        representative=vote.representative,
        abstained=vote.abstained,
        proxy=decision.delegate if decision.category is None else None,
        outcome=decision.outcome.value,
        threshold=decision.threshold,
        scores=[
            CategoryScoreSchema(
                category=score.category,
                text=network.categories[score.category].text,
                probability=score.probability,
            )
            for score in decision.scores
        ],
        category=(
            network.categories[decision.category].text if decision.category else None
        ),
        set_aside=[
            network.categories[category].text for category in decision.set_aside
        ],
        chain=list(trace.path),
        resolver=trace.resolver,
        kept_because=trace.kept_because.value,
        loop=list(trace.loop) if trace.loop is not None else None,
        choice=vote.choice,
        resolver_votes_in_days=(
            resolved.pending.get(trace.resolver) if trace.resolver != VIEWER and not vote.abstained else None
        ),
    )


def _ballot_record(
    measure: Measure, direct: frozenset[str], viewer_choice: Sequence[str] | None = None,
    abstained: bool = False,
) -> BallotRecord:
    simulation = _simulation()
    question = measure.question
    choices = {
        person: sincere_choice_for(
            measure.ballot_type,
            person_utilities(simulation, person, question, measure.support),
            question,
        )
        for person in direct if person != VIEWER
    }
    if viewer_choice is not None:
        ballot = ballot_for(measure.ballot_type, VIEWER, viewer_choice, question)
        normalized = choice_on(ballot, question)
        assert normalized is not None
        choices[VIEWER] = normalized
    reps = simulation.representatives
    return BallotRecord(
        choices, reps, {rep: _office_choice(measure, rep) for rep in set(reps.values())},
        frozenset({VIEWER}) if abstained else frozenset(),
    )


def _turnout(
    entry: ScenarioPaper, measure: Measure, silent: frozenset[str]
) -> tuple[frozenset[str], dict[str, int]]:
    """Simulated ballots already cast and those still pending, including
    delegates outside the jurisdiction. The viewer votes separately.
    """
    simulation = _simulation()
    direct: set[str] = set()
    pending: dict[str, int] = {}
    for person in simulation.positions:
        if entry.is_open and person in silent:
            continue
        if not casts(simulation, person, measure.question, measure.support.salience):
            continue
        if entry.is_open:
            day = cast_day(
                simulation, person, entry.id, entry.opens_in_days, entry.closes_in_days
            )
            if day > 0:
                pending[person] = day
                continue
        direct.add(person)
    return frozenset(direct), pending


def _resolve_paper(
    entry: ScenarioPaper,
    network: Network,
    judgments: Judgments,
    viewer_votes: Mapping[str, Sequence[str]],
    viewer_direct: frozenset[str],
    threshold: float,
    tiebreak_seed: int,
    silent: frozenset[str] = frozenset(),
    proxies: Mapping[str, str] | None = None,
    abstentions: frozenset[str] = frozenset(),
) -> list[_Resolved]:
    """
    Resolve and count every question on a ballot paper.

    Args:
        viewer_votes: The viewer's own choice per question, where they have one
        viewer_direct: Questions on which the viewer's vote overrides their
            delegations
        silent: People who cast nothing on this paper while it is open

    Raises:
        InvalidChoiceError: If one of the viewer's votes does not fit its question
    """
    voters = frozenset(eligible_voters(network, entry.paper.jurisdiction))
    resolved: list[_Resolved] = []
    for measure in entry.measures:
        question = measure.question
        cast_by, pending = _turnout(entry, measure, silent)

        def route_for(direct: frozenset[str]) -> QuestionResolution:
            return resolve_question(
                network, question.id, voters, judgments, threshold=threshold,
                direct_voters=direct, proxies=proxies,
            )

        choice = viewer_votes.get(question.id)
        if choice is not None and question.id in viewer_direct:
            cast_by = cast_by | {VIEWER}
        resolution = route_for(cast_by)
        if choice is not None and VIEWER not in cast_by:
            # The scenario stores sincere comparisons as well as real votes.
            # Besides explicit overrides, only a question originally kept by
            # this account was voted directly. Freeze that cohort before fallback.
            if VIEWER in voters and resolution.resolver_of(VIEWER) == VIEWER:
                cast_by = cast_by | {VIEWER}
                resolution = route_for(cast_by)
            else:
                choice = None
        record = _ballot_record(measure, cast_by, choice, question.id in abstentions)
        votes = record.decisions(resolution)

        def tally(choices: Mapping[str, list[str] | None]) -> ElectionResult:
            ballots = [
                ballot_for(measure.ballot_type, voter, choices.get(voter), question)
                for voter in resolution.voters
            ]
            return count(
                measure.ballot_type, question.options, ballots, random_tiebreak(tiebreak_seed)
            )

        baseline = None
        if not entry.is_open:
            # An empty proxy map turns off all handoffs, including topics.
            # Reuse the original ballots and office attendance, so the only
            # difference is who speaks for residents who didn't vote.
            without_delegates = resolve_question(
                network, question.id, voters, {}, threshold=threshold,
                direct_voters=cast_by, proxies={},
            )
            represented = record.decisions(without_delegates)
            baseline = _RepresentativeBaseline(
                represented, tally({voter: vote.choice for voter, vote in represented.items()})
            )

        resolved.append(_Resolved(
            measure, voters, resolution, record, votes, pending,
            tally({voter: vote.choice for voter, vote in votes.items()}),
            tally(record.cast),
            baseline,
        ))
    return resolved


@lru_cache(maxsize=64)
def _others_on(day: int) -> Network:
    """Everyone but the viewer: the network as it stood at the end of a day."""
    simulation = _simulation()
    return network_on(simulation.network, simulation.changes, day)


@lru_cache(maxsize=64)
def _network_on(day: int) -> Network:
    """
    The network as it stood at the end of a day, with the delegations the
    viewer's account had then. Day 0 is today, with the account the viewer
    starts the demo with.
    """
    scenario = _scenario()
    network = _others_on(day)
    by_text = {category.text: category for category in scenario.categories}
    for text, delegate in scenario.viewer.delegations_on(day):
        network = add_delegation(network, VIEWER, by_text[text], delegate)
    return network


def _viewer_past_choice(measure: Measure) -> list[str]:
    """What the viewer chose on a closed question, from their authored position."""
    simulation = _simulation()
    utilities = option_utilities(
        simulation.config,
        _scenario().viewer.position,
        simulation.homes.get(VIEWER),
        VIEWER,
        measure.question,
        measure.support,
    )
    return sincere_choice_for(measure.ballot_type, utilities, measure.question)


@lru_cache(maxsize=1)
def _history() -> dict[str, list[_Resolved]]:
    """
    Every closed ballot paper, resolved once, with the network of its day.

    The viewer's past votes come from the scenario: a choice from their
    authored position on every closed question except the ones they missed,
    and an override of their delegations where the scenario says they voted
    themself.
    """
    scenario = _scenario()
    viewer = scenario.viewer
    history: dict[str, list[_Resolved]] = {}
    for entry in scenario.closed_papers:
        votes = {
            measure.question.id: _viewer_past_choice(measure)
            for measure in entry.measures
            if measure.question.id not in viewer.missed
        }
        history[entry.id] = _resolve_paper(
            entry,
            _network_on(entry.closes_in_days),
            scenario.judgments,
            votes,
            viewer.voted_directly,
            scenario.threshold,
            DEFAULT_TIEBREAK_SEED,
        )
    return history


def _held_by(resolved: _Resolved, person: str) -> list[str]:
    """The other voters whose vote this person decided."""
    return [
        voter
        for voter, vote in resolved.votes.items()
        if vote.person == person and vote.choice is not None and voter != person
    ]


def _question_result(network: Network, resolved: _Resolved, is_open: bool) -> QuestionResultSchema:
    # A pending handoff still belongs in the open inbox. It only counts
    # towards a person's history once they have supplied a ballot.
    held = [
        voter for voter, trace in resolved.resolution.traces.items()
        if voter != VIEWER and (
            trace.resolver == VIEWER or (trace.loop is not None and VIEWER in trace.loop)
        )
    ] if is_open else _held_by(resolved, VIEWER)
    return QuestionResultSchema(
        question_id=resolved.question.id,
        title=resolved.question.title,
        ballot_type=resolved.measure.ballot_type,
        cast_so_far=len(resolved.cast),
        delegated=_tally(resolved.delegated),
        direct=_tally(resolved.direct),
        representative_tally=_tally(resolved.baseline.tally) if resolved.baseline else None,
        winner_changed=winners_differ(resolved.direct, resolved.delegated),
        metrics=_metrics(resolved.resolution, resolved.votes),
        receipt=_receipt(network, resolved),
        inbox=InboxSchema(
            votes_for_others=len(held),
            held=[
                HeldVoteSchema(voter=voter, home=_home(network, voter))
                for voter in held
            ],
            answered=VIEWER in resolved.cast,
        ),
    )


def resolve_response(request: ResolveRequest, stores: RuntimeStores) -> ResolveResponse:
    """
    Process one ballot paper.

    An open paper is resolved for the network with the viewer's changes,
    counting the ballots cast so far. A closed paper is history: it is
    returned as it was resolved, with the network of the day it closed, and
    the request's delegations, votes, threshold and tiebreak seed are not
    used.

    Raises:
        DelegationRequestError: If the ballot paper is unknown, a delegation
            is invalid, or a vote names an unknown question or option
    """
    scenario = _scenario()
    try:
        entry = scenario.paper(request.ballot_paper)
    except KeyError:
        raise DelegationRequestError(
            f"Unknown ballot paper {request.ballot_paper!r}"
        ) from None
    paper = entry.paper

    unjudged: list[Category] = []
    if entry.is_open:
        on_paper = {question.id for question in paper.questions}
        abstentions = frozenset(request.viewer_abstentions)
        if abstentions.intersection(request.viewer_votes):
            raise DelegationRequestError("You cannot both vote and abstain on the same question.")
        if abstentions and VIEWER not in eligible_voters(_simulation().network, paper.jurisdiction):
            raise DelegationRequestError("You can only abstain on questions issued to you.")
        for question_id in request.viewer_votes.keys() | abstentions:
            if question_id not in on_paper:
                raise DelegationRequestError(
                    f"Question {question_id!r} is not on this ballot paper"
                )
        proxies = _proxy_network(request.viewer_proxy, request.preset)
        if proxies is None:
            network = _viewer_network(request.viewer_delegations, stores)
            judgments, unjudged = _judgments(network, list(paper.questions), stores)
        else:
            network, judgments = _simulation().network, {}
        threshold, tiebreak_seed = request.threshold, request.tiebreak_seed
        try:
            resolved = _resolve_paper(
                entry,
                network,
                judgments,
                request.viewer_votes,
                frozenset(request.viewer_votes),
                threshold,
                tiebreak_seed,
                _silent(request.preset),
                proxies=proxies,
                abstentions=abstentions,
            )
        except InvalidChoiceError as error:
            raise DelegationRequestError(str(error)) from error
    else:
        network = _network_on(entry.closes_in_days)
        threshold, tiebreak_seed = scenario.threshold, DEFAULT_TIEBREAK_SEED
        resolved = _history()[entry.id]

    return ResolveResponse(
        scenario=SCENARIO_SCHEMA,
        model=scenario.model,
        ballot_paper=entry.id,
        jurisdiction=paper.jurisdiction,
        status="open" if entry.is_open else "closed",
        closes_in_days=entry.closes_in_days,
        viewer_eligible=VIEWER in eligible_voters(network, paper.jurisdiction),
        threshold=threshold,
        tiebreak_seed=tiebreak_seed,
        unjudged_categories=[category.text for category in unjudged],
        questions=[_question_result(network, item, entry.is_open) for item in resolved],
    )


# ---------------------------------------------------------------------------
# GET /people/{person_id}
# ---------------------------------------------------------------------------


def profile_response(person: str, preset: PresetLiteral | None = None) -> ProfileResponse:
    """
    One person's profile: who they are, what they have handed over and been
    handed, and how each closed question went for them.

    Read from the closed ballot papers only, so it is the same on every
    request. The delegations listed are today's; for the viewer, the ones
    their account starts the demo with.

    Raises:
        DelegationRequestError: If there is no such person
    """
    scenario = _scenario()
    network = _network_on(0)
    if person not in network.persons:
        raise DelegationRequestError(f"Unknown person {person!r}")

    entries: list[HistoryEntrySchema] = []
    most_held = 0
    largest = 0.0
    for paper in reversed(scenario.closed_papers):
        for resolved in _history()[paper.id]:
            resolution = resolved.resolution
            trace = resolution.traces.get(person)
            held = _held_by(resolved, person)
            if trace is None and not held:
                continue  # neither issued to them nor decided by them

            most_held = max(most_held, len(held))
            share = decision_weights(resolved.votes)[person] / len(resolved.voters)
            largest = max(largest, share)

            final = resolved.votes.get(person)
            # Someone outside the electorate can still cast for other voters.
            resolver = final.person if final else person
            how = final.how if final else "voted"
            decision = resolution.decisions.get(person)
            then = _network_on(paper.closes_in_days)
            sent_under = (
                then.categories[decision.category].text
                if how == "delegated" and decision is not None and decision.category
                else None
            )
            entries.append(
                HistoryEntrySchema(
                    ballot_paper=paper.id,
                    paper_title=paper.title,
                    jurisdiction=paper.paper.jurisdiction,
                    closed_days_ago=-paper.closes_in_days,
                    question_id=resolved.question.id,
                    label=resolved.measure.label,
                    title=resolved.question.title,
                    summary=resolved.question.summary,
                    ballot_type=resolved.measure.ballot_type,
                    issued=trace is not None,
                    how=how,
                    category=sent_under,
                    chain=list(trace.path) if trace is not None else [person],
                    resolver=resolver,
                    choice=final.choice if final else resolved.cast.get(person),
                    votes_for_others=len(held),
                    votes_for_district=sum(
                        resolved.votes[voter].how == "representative" for voter in held
                    ),
                    office_choice=resolved.record.office.get(person) if trace else None,
                    share=round(share, 4),
                    winners=resolved.delegated.winners,
                )
            )

    issued = [entry for entry in entries if entry.issued]
    delegated = sum(1 for entry in issued if entry.how == "delegated")
    received = [d for d in network.delegations if d.delegate == person]
    return ProfileResponse(
        representative_for=next(
            (district for district, election in _simulation().elections.items()
             if person == election.elected), None,
        ),
        person=_person_schema(person),
        stats=ProfileStatsSchema(
            votes_issued=len(issued),
            voted_personally=sum(1 for entry in issued if entry.how == "voted"),
            delegated=delegated,
            representative=sum(1 for entry in issued if entry.how == "representative"),
            abstained=sum(1 for entry in issued if entry.how == "abstained"),
            delegation_rate=round(delegated / len(issued), 4) if issued else None,
            categories_handed_over=len(network.delegations_of(person)),
            delegators=len({d.delegator for d in received}),
            categories_received=len(received),
            votes_decided_for_others=sum(entry.votes_for_others for entry in entries),
            most_votes_held=most_held,
            largest_share=round(largest, 4),
        ),
        delegations=[
            ProfileDelegationSchema(
                category=network.categories[d.category].text, delegate=d.delegate
            )
            for d in network.delegations_of(person)
        ],
        received=[
            ProfileReceivedSchema(
                delegator=d.delegator, category=network.categories[d.category].text
            )
            for d in received
        ],
        history=entries,
        past=_past_for(person, preset),
        changes=_changes_for(person),
    )


def _changes_for(person: str) -> list[DelegationChangeSchema]:
    """
    The dated delegation changes a person made or was party to, most recent
    first: their own, and those that handed them a category or took one away.
    """
    scenario = _scenario()
    simulation = _simulation()
    categories = _network_on(0).categories
    everything = [*simulation.changes, *scenario.viewer_changes(VIEWER)]
    involved = [
        change
        for change in everything
        if person in (change.delegator, change.before, change.after)
    ]
    involved.sort(key=lambda change: (-change.day, change.delegator, change.category))
    return [
        DelegationChangeSchema(
            day=change.day,
            delegator=change.delegator,
            category=categories[change.category].text,
            before=change.before,
            after=change.after,
        )
        for change in involved
    ]


# ---------------------------------------------------------------------------
# GET /city
# ---------------------------------------------------------------------------

CITY_DECIDERS = 12


def _city_question(paper: ScenarioPaper, resolved: _Resolved) -> CityQuestionSchema:
    """Use the same resident ballots for the three tallies, the map and the rankings."""
    voters = len(resolved.voters)
    delegated, direct = resolved.delegated, resolved.direct
    baseline = resolved.baseline
    assert baseline is not None
    representative = baseline.tally
    cast = delegated.total_ballots - delegated.abstentions
    cast_direct = direct.total_ballots - direct.abstentions
    cast_representative = representative.total_ballots - representative.abstentions
    routes: Counter[str] = Counter()
    supplied: dict[str, Counter[str]] = {}
    flipped = newly_cast = delegated_yes = 0
    for voter, vote in resolved.votes.items():
        if vote.choice is None:
            continue
        routes[vote.how] += 1
        # An officeholder can also have a vote of their own supplied
        # by their office. Only count votes for *others* in rankings.
        if voter != vote.person:
            supplied.setdefault(vote.person, Counter())[vote.how] += 1
        if vote.how == "delegated" and vote.choice == ["yes"]:
            delegated_yes += 1
        previous = baseline.votes[voter].choice
        if previous is None:
            newly_cast += 1
        elif previous != vote.choice:
            flipped += 1

    representative_peak = max(decision_weights(baseline.votes).values(), default=0)
    metrics = _metrics(resolved.resolution, resolved.votes)
    liquid_yes = delegated.vote_counts.get("yes", 0)
    return CityQuestionSchema(
        ballot_paper=paper.id,
        paper_title=paper.title,
        jurisdiction=paper.paper.jurisdiction,
        closed_days_ago=-paper.closes_in_days,
        question_id=resolved.question.id,
        label=resolved.measure.label,
        kind=resolved.measure.kind,
        title=resolved.question.title,
        ballot_type=resolved.measure.ballot_type,
        has_site=any(
            drawn.site is not None
            for drawn in resolved.measure.support.options.values()
        ),
        voters=voters,
        cast_delegated=cast,
        cast_direct=cast_direct,
        cast_representative=cast_representative,
        direct_yes=direct.vote_counts.get("yes", 0),
        representative_yes=representative.vote_counts.get("yes", 0),
        liquid_yes=liquid_yes,
        delegated_count=routes["delegated"],
        delegated_yes=delegated_yes,
        representative_count=routes["representative"],
        flipped_votes=flipped,
        newly_cast=newly_cast,
        direct_largest_share=round(1 / voters, 4) if cast_direct else 0.0,
        representative_largest_share=round(representative_peak / voters, 4),
        decisions=[
            CityDecisionSchema(
                person=person,
                delegated=counts["delegated"],
                representative=counts["representative"],
            )
            for person, counts in sorted(supplied.items())
        ],
        delegated_share=metrics.delegated_share,
        representative_share=metrics.representative_share,
        largest_share=metrics.largest_share,
        largest_resolver=metrics.largest_resolver,
        gini=metrics.gini,
        winners=delegated.winners,
        direct_winners=direct.winners,
        representative_winners=representative.winners,
        winner_changed=winners_differ(direct, delegated),
        support=round(liquid_yes / cast, 4) if cast else None,
    )


@lru_cache(maxsize=1)
def city_response() -> CityResponse:
    """
    Compare personal ballots alone, district fallback and liquid democracy.
    All three use the same voters and personal ballots from each closed paper.
    """
    scenario = _scenario()
    # Aggregate counts before rounding shares. Small changes in turnout
    # around a loop can otherwise shift the reported city total.
    questions: list[CityQuestionSchema] = []
    papers: list[CityPaperSchema] = []
    decided: Counter[str] = Counter()
    held_on: Counter[str] = Counter()
    share_of: dict[str, float] = {}

    for paper in scenario.closed_papers:
        rows: list[CityQuestionSchema] = []
        for resolved in _history()[paper.id]:
            row = _city_question(paper, resolved)
            rows.append(row)
            weights = decision_weights(resolved.votes)
            for decision in row.decisions:
                person = decision.person
                decided[person] += decision.delegated + decision.representative
                held_on[person] += 1
                share_of[person] = max(share_of.get(person, 0.0), weights[person] / row.voters)

        issued = sum(row.voters for row in rows)
        papers.append(
            CityPaperSchema(
                id=paper.id,
                title=paper.title,
                jurisdiction=paper.paper.jurisdiction,
                closed_days_ago=-paper.closes_in_days,
                questions=len(rows),
                turnout_delegated=round(sum(r.cast_delegated for r in rows) / issued, 4),
                turnout_direct=round(sum(r.cast_direct for r in rows) / issued, 4),
                delegated_share=round(sum(r.delegated_count for r in rows) / issued, 4),
                representative_share=round(
                    sum(r.representative_count for r in rows) / issued, 4
                ),
                largest_share=max(row.largest_share for row in rows),
                changed=sum(row.winner_changed for row in rows),
            )
        )
        questions = rows + questions  # most recent paper first

    issued = sum(row.voters for row in questions)
    heaviest = max(questions, key=lambda row: (row.largest_share, row.question_id))
    ranked = sorted(decided, key=lambda person: (-decided[person], person))
    return CityResponse(
        scenario=SCENARIO_SCHEMA,
        totals=CityTotalsSchema(
            questions=len(questions),
            changed=sum(row.winner_changed for row in questions),
            turnout_delegated=round(
                sum(row.cast_delegated for row in questions) / issued, 4
            ),
            turnout_direct=round(sum(row.cast_direct for row in questions) / issued, 4),
            delegated_share=round(sum(r.delegated_count for r in questions) / issued, 4),
            representative_share=round(
                sum(r.representative_count for r in questions) / issued, 4
            ),
            largest_share=heaviest.largest_share,
            largest_resolver=heaviest.largest_resolver,
        ),
        papers=papers,
        questions=questions,
        deciders=[
            CityDeciderSchema(
                person=person,
                votes_decided=decided[person],
                questions=held_on[person],
                largest_share=round(share_of[person], 4),
            )
            for person in ranked[:CITY_DECIDERS]
        ],
    )


# ---------------------------------------------------------------------------
# POST /trace
# ---------------------------------------------------------------------------


def _viewer_trace(
    network: Network, resolution: QuestionResolution, record: BallotRecord | None = None
) -> TraceViewerSchema:
    decision, trace = resolution.decisions[VIEWER], resolution.traces[VIEWER]
    vote = record.decide(trace) if record else None
    return TraceViewerSchema(
        loop=list(trace.loop) if trace.loop else None,
        representative=vote.representative if vote else None,
        office_voted=vote.choice is not None if vote and vote.representative else None,
        abstained=vote.abstained if vote else False,
        choice=vote.choice if vote else None,
        proxy=decision.delegate if decision.category is None else None,
        outcome=decision.outcome.value,
        category=network.categories[decision.category].text if decision.category else None,
        set_aside=[network.categories[c].text for c in decision.set_aside],
        chain=list(trace.path),
        resolver=trace.resolver,
        kept_because=trace.kept_because.value,
    )


def _trace_steps(
    network: Network,
    resolution: QuestionResolution,
    scores: Mapping[CategoryId, float] | None,
) -> list[TraceStepSchema]:
    """Explain each distinct decision, even when the path closes a loop."""
    trace = resolution.traces.get(VIEWER)
    if trace is None:
        return []
    steps = []
    for person in dict.fromkeys(trace.path):
        decision = resolution.decisions[person]
        # Direct voters bypass matching. Use the recorded scores for all
        # their topics too, so one can see what their ballot overrode.
        topics = [] if scores is None else [
            TraceTopicSchema(category=link.category, probability=scores.get(link.category))
            for link in network.delegations_of(person)
        ]
        steps.append(TraceStepSchema(
            person=person,
            category=network.categories[decision.category].text if decision.category else None,
            set_aside=[network.categories[c].text for c in decision.set_aside],
            topics=topics,
        ))
    return steps


def _trace_routing(
    network: Network,
    resolution: QuestionResolution,
    record: BallotRecord | None,
    scores: Mapping[CategoryId, float] | None,
) -> TraceRoutingSchema:
    """Apply the live count and compare the two alternatives on the same votes."""
    voters = len(resolution.voters)
    votes = record.decisions(resolution) if record else None
    outcomes = None
    if votes is not None:
        direct = sum(v.how == "voted" for v in votes.values())
        delegate = sum(v.how == "delegated" for v in votes.values())
        covered = sum(v.how == "representative" for v in votes.values())
        # The essay's abstention alternative still covers voters who did
        # not hand off. An unvoted loop is a failed handoff, even at home.
        no_route = sum(
            vote.how == "representative" and resolution.decisions[voter].delegate is None
            for voter, vote in votes.items()
        )
        outcomes = TraceOutcomesSchema(
            direct=direct, delegate=delegate, representative=covered,
            uncast=voters - direct - delegate - covered,
            without_chain_fallback=direct + delegate + no_route,
        )
    by_category: dict[str, int] = {}
    flows: dict[tuple[str, str], int] = {}
    kept: dict[str, int] = {}
    for voter, trace in resolution.traces.items():
        decision = resolution.decisions[voter]
        final = votes[voter] if votes is not None else None
        if final and final.abstained:
            continue
        if decision.delegate is None:
            # A handoff that loops back still left under the original topic.
            reason = trace.kept_because.value
            kept[reason] = kept.get(reason, 0) + 1
            continue
        if decision.category is None:
            continue  # personal proxies carry votes without a topic
        text = network.categories[decision.category].text
        by_category[text] = by_category.get(text, 0) + 1
        if final is None or final.choice is not None:
            decider = final.person if final else trace.resolver
            flows[(text, decider)] = flows.get((text, decider), 0) + 1

    weights = decision_weights(votes) if votes is not None else resolution.weights()
    heaviest = sorted(weights, key=lambda person: (-weights[person], person))
    return TraceRoutingSchema(
        outcomes=outcomes,
        threshold=resolution.threshold,
        metrics=_metrics(resolution, votes),
        by_category=[
            TraceCategorySchema(category=text, votes=votes)
            for text, votes in sorted(by_category.items(), key=lambda item: (-item[1], item[0]))
        ],
        flows=[
            TraceFlowSchema(category=text, resolver=resolver, votes=votes)
            for (text, resolver), votes in sorted(
                flows.items(), key=lambda item: (-item[1], item[0])
            )[:TRACE_ROWS]
        ],
        resolvers=[
            TraceResolverSchema(
                person=person,
                votes=weights[person],
                share=round(weights[person] / voters, 4) if voters else 0.0,
            )
            for person in heaviest[:TRACE_ROWS]
            if weights[person] > 1
        ],
        kept=[
            TraceKeptSchema(reason=reason, votes=votes)  # type: ignore[arg-type]
            for reason, votes in sorted(kept.items(), key=lambda item: (-item[1], item[0]))
        ],
        viewer=_viewer_trace(network, resolution, record) if VIEWER in resolution.traces else None,
        steps=_trace_steps(network, resolution, scores),
    )


def trace_response(
    request: TraceRequest, stores: RuntimeStores, source: LiveSource | None
) -> TraceResponse:
    """
    Route one question through today's network and show the working.

    A curated question is traced from its recorded judgments, whether its
    ballot paper is open or closed: this asks how it would route now, not
    how it did. A draft is a yes/no measure the caller wrote. Recorded
    judgments for its exact wording are used first; the rest are asked of
    the decision model when one is available and the day's allowance of
    drafted measures is not used up. Without judgments nobody delegates.

    Raises:
        DelegationRequestError: If the question or jurisdiction is unknown,
            or a delegation is invalid
    """
    scenario = _scenario()
    simulation = _simulation()
    proxies = _proxy_network(request.viewer_proxy, request.preset)
    network = (
        simulation.network if proxies is not None
        else _viewer_network(request.viewer_delegations, stores)
    )
    pool = _pool_ids(scenario)
    failures: list[str] = []
    origin: Literal["recorded", "fetched", "unavailable", "limited", "proxy"] = "recorded"
    direct: frozenset[str] = frozenset()
    record = None

    if request.question_id is not None:
        try:
            measure = scenario.measure(request.question_id)
        except KeyError:
            raise DelegationRequestError(
                f"Unknown question {request.question_id!r}"
            ) from None
        question = measure.question
        paper = next(entry for entry in scenario.papers if measure in entry.measures)
        jurisdiction = paper.paper.jurisdiction
        direct, _ = _turnout(paper, measure, _silent(request.preset))
        viewer_choice = request.viewer_vote if paper.is_open else None
        abstained = paper.is_open and request.viewer_abstained
        if abstained and viewer_choice is not None:
            raise DelegationRequestError("You cannot both vote and abstain on the same question.")
        if abstained and VIEWER not in eligible_voters(network, jurisdiction):
            raise DelegationRequestError("You can only abstain on questions issued to you.")
        if viewer_choice is not None:
            direct = direct | {VIEWER}
        try:
            record = _ballot_record(measure, direct, viewer_choice, abstained)
        except InvalidChoiceError as error:
            raise DelegationRequestError(str(error)) from error
    else:
        assert request.title and request.summary and request.jurisdiction
        jurisdiction = request.jurisdiction
        if jurisdiction not in jurisdictions(simulation.config):
            raise DelegationRequestError(f"Unknown jurisdiction {jurisdiction!r}")
        question = Question(DRAFT_ID, request.title, request.summary, YES_NO)

    judgments: Judgments
    if proxies is not None:
        origin, judgments = "proxy", {}
    elif request.question_id is not None:
        judgments, _ = _judgments(network, [question], stores)
    else:
        categories = list(scenario.categories) + [
            category
            for category in _viewer_categories(network)
            if category.id not in pool
        ]
        on_record = gather_judgments(
            [question], categories, stores.judgments, model=scenario.model
        )
        limited = (
            bool(on_record.missing)
            and source is not None
            and not _reserve(stores, "measures")
        )
        report = gather_judgments(
            [question],
            categories,
            stores.judgments,
            model=scenario.model,
            source=None if limited else source,
            stop_on_failure=True,
        )
        if report.fetched:
            origin = "fetched"
        elif report.missing:
            origin = "limited" if limited else "unavailable"
        judgments = report.judgments
        failures += report.failures

    scored = {
        category_id: probability
        for (question_id, category_id), probability in judgments.items()
        if question_id == question.id
    }
    voters = frozenset(eligible_voters(network, jurisdiction))

    def resolve_at(threshold: float) -> QuestionResolution:
        return resolve_question(
            network, question.id, voters, judgments, threshold=threshold,
            direct_voters=direct, proxies=proxies,
        )

    holders: dict[str, int] = {}
    for delegation in network.delegations:
        holders[delegation.category] = holders.get(delegation.category, 0) + 1
    held = {category.id for category in _viewer_categories(network)}
    in_use = [
        category
        for category in network.categories.values()
        if proxies is None and (category.id in pool or holders.get(category.id))
    ]
    in_use.sort(
        key=lambda category: (-scored.get(category.id, -1.0), category.text)
    )

    # Reuse the same answers for every threshold. Changing the slider can
    # replay the entire trace locally, including for newly scored drafts.
    topic_scores = scored if proxies is None else None
    current = resolve_at(request.threshold)
    routing = _trace_routing(network, current, record, topic_scores)
    sweep: list[TraceSweepSchema] = []
    for threshold in TRACE_SWEEP:
        if threshold == request.threshold:
            trial, replay = current, routing
        elif proxies is not None:
            # Changing the threshold has no effect on a proxy chain.
            trial = current
            replay = routing.model_copy(update={"threshold": threshold})
        else:
            trial = resolve_at(threshold)
            replay = _trace_routing(network, trial, record, topic_scores)
        metrics = replay.metrics
        handed = sum(
            trial.decisions[voter].delegate is not None
            and (not record or voter not in record.abstentions)
            for voter in trial.traces
        )
        sweep.append(
            TraceSweepSchema(
                routing=replay,
                threshold=threshold,
                reached_share=metrics.delegated_share if record else 0.0,
                delegated_share=round(handed / len(voters), 4) if voters else 0.0,
                largest_share=metrics.largest_share,
                largest_resolver=metrics.largest_resolver,
            )
        )

    return TraceResponse(
        viewer_proxy=request.viewer_proxy,
        model=scenario.model,
        question=TraceQuestionSchema(
            open=paper.is_open if request.question_id else None,
            id=request.question_id,
            title=question.title,
            summary=question.summary,
            jurisdiction=jurisdiction,
        ),
        source=origin,
        judged=all(category_id in scored for category_id in pool),
        voters=len(voters),
        scores=[
            TraceScoreSchema(
                category=category.id,
                text=category.text,
                probability=scored.get(category.id),
                holders=holders.get(category.id, 0),
                held_by_viewer=category.id in held,
                inside=sorted(
                    broad for narrow, broad in network.nesting if narrow == category.id
                ),
            )
            for category in in_use
        ],
        routing=routing,
        sweep=sweep,
        failures=failures,
    )


# ---------------------------------------------------------------------------
# POST /backtest
# ---------------------------------------------------------------------------


def _agrees(own: Sequence[str], other: Sequence[str] | None) -> bool | None:
    """Compare the two yes/no choices, keeping an uncast ballot distinct."""
    return None if other is None else own[0] == other[0]


def _preview_sides(
    request: BacktestRequest, stores: RuntimeStores, questions: list[Question],
    unjudged: dict[str, None], day: int | None = None,
) -> list[tuple[Network, Judgments, Mapping[str, str] | None]]:
    """Build both alternatives from the same electorate and voting record."""
    sides: list[tuple[Network, Judgments, Mapping[str, str] | None]] = []
    for delegations, proxy in (
        (request.before, request.before_proxy), (request.after, request.after_proxy)
    ):
        proxies = _proxy_network(proxy, request.preset)
        if proxies is not None:
            sides.append((_simulation().network, {}, proxies))
            continue
        network = _viewer_network(delegations, stores, day=day)
        judgments, missing = _judgments(network, questions, stores)
        unjudged.update((category.text, None) for category in missing)
        sides.append((network, judgments, None))
    return sides


def _route_changed(
    before: TraceViewerSchema | BacktestRouteSchema,
    after: TraceViewerSchema | BacktestRouteSchema,
) -> bool:
    # Changing why a vote stayed home does not change its route. The full
    # walk distinguishes different cycles even when the same person repeats.
    return (before.category, before.proxy, before.chain) != (
        after.category, after.proxy, after.chain
    )


def _open_changes(request: BacktestRequest, stores: RuntimeStores) -> list[OpenChangeSchema]:
    """Preview only the viewer's routes, without tallying whole elections."""
    scenario = _scenario()
    sides = _preview_sides(request, stores, _open_questions(scenario), {})

    silent = _silent(request.preset)
    changes: list[OpenChangeSchema] = []
    for paper in sorted(scenario.open_papers, key=lambda entry: entry.closes_in_days):
        if VIEWER not in eligible_voters(_simulation().network, paper.paper.jurisdiction):
            continue
        for measure in paper.measures:
            question = measure.question.id
            if question in request.viewer_direct:
                continue  # a direct ballot always stays put
            direct, _ = _turnout(paper, measure, silent)
            record = _ballot_record(measure, direct)
            routes = []
            for network, judgments, proxies in sides:
                resolution = resolve_question(
                    network, question, {VIEWER}, judgments,
                    threshold=request.threshold, direct_voters=direct, proxies=proxies,
                )
                routes.append(_viewer_trace(network, resolution, record))
            before, after = routes
            if _route_changed(before, after):
                changes.append(OpenChangeSchema(question_id=question, before=before, after=after))
    return changes


def backtest_response(
    request: BacktestRequest, stores: RuntimeStores
) -> BacktestResponse:
    """
    Preview open votes and replay closed questions under two sets of delegations.

    Replay just the skipped questions on the scorecard, with the same
    original-voter fallback and the same network and ballots of that day.
    Reads recorded judgments only.

    Raises:
        DelegationRequestError: If a delegation is invalid
    """
    scenario = _scenario()
    summaries = [
        {"delegated": 0, "representative": 0, "agreed": 0, "disagreed": 0, "not_voted": 0}
        for _ in range(2)
    ]
    unjudged: dict[str, None] = {}
    changed: list[BacktestQuestionSchema] = []
    issued = 0

    for entry in reversed(scenario.closed_papers):
        day = entry.closes_in_days
        if VIEWER not in eligible_voters(_others_on(day), entry.paper.jurisdiction):
            continue
        sides = _preview_sides(request, stores, list(entry.paper.questions), unjudged, day)

        for resolved in _history()[entry.id]:
            if _voted_in_history(resolved):
                continue
            measure = resolved.measure
            own = _viewer_past_choice(measure)
            issued += 1
            routes: list[BacktestRouteSchema] = []
            for index, (network, judgments, proxies) in enumerate(sides):
                resolution = resolve_question(
                    network,
                    measure.question.id,
                    frozenset({VIEWER}),
                    judgments,
                    threshold=request.threshold,
                    direct_voters=resolved.cast.keys() - {VIEWER},
                    proxies=proxies,
                )
                trace = resolution.traces[VIEWER]
                vote = resolved.record.decide(trace)
                decision = resolution.decisions[VIEWER]
                proxy = decision.delegate if proxies is not None else None
                agrees = _agrees(own, vote.choice)
                summary = summaries[index]
                if vote.how in ("delegated", "representative"):
                    summary[vote.how] += 1
                summary[
                    "not_voted"
                    if agrees is None
                    else "agreed" if agrees else "disagreed"
                ] += 1
                routes.append(
                    BacktestRouteSchema(
                        chain=list(trace.path),
                        kept_because=trace.kept_because.value,
                        resolver=trace.resolver,
                        representative=vote.representative,
                        proxy=proxy,
                        category=(
                            network.categories[decision.category].text
                            if decision.category
                            else None
                        ),
                        choice=vote.choice,
                        agrees=agrees,
                    )
                )
            before, after = routes
            if _route_changed(before, after):
                changed.append(
                    BacktestQuestionSchema(
                        ballot_paper=entry.id,
                        paper_title=entry.title,
                        closed_days_ago=-day,
                        question_id=measure.question.id,
                        label=measure.label,
                        title=measure.question.title,
                        ballot_type=measure.ballot_type,
                        own_choice=own,
                        before=before,
                        after=after,
                    )
                )

    return BacktestResponse(
        open_changes=_open_changes(request, stores),
        questions=issued,
        threshold=request.threshold,
        unjudged_categories=list(unjudged),
        before=BacktestSummarySchema(**summaries[0]),
        after=BacktestSummarySchema(**summaries[1]),
        changed=changed,
    )


# ---------------------------------------------------------------------------
# POST /recommendations
# ---------------------------------------------------------------------------


def _election() -> DistrictElection:
    simulation = _simulation()
    home = _home(simulation.network, VIEWER)
    assert home is not None
    return simulation.elections[home]


@lru_cache(maxsize=64)
def _advice(questions: tuple[str, ...], no_record: bool) -> Advice:
    """Share bounded results across categories with the same matching questions."""
    simulation = _simulation()
    past = simulation.past
    assert past is not None
    own, _ = _viewer_past(NEVER_VOTED if no_record else None)
    return rank_candidates(
        past, own, questions, simulation.config.seed,
        simulation.representatives, _election().elected, simulation.office_votes,
    )


def _match_schema(match: Candidate, representative: Candidate) -> MatchSchema:
    return MatchSchema(
        person=match.person,
        agreed=match.agreed,
        cast=match.cast,
        votes=match.votes,
        delivered=match.delivered,
        estimate=match.estimate,
        clears=match.estimate > representative.estimate,
        rank=match.rank,
        tied=match.tied,
    )


def _comparison_ballots(
    questions: Sequence[str],
    representative: Candidate,
    chosen: Candidate | None,
    comparison: Candidate | None,
) -> list[ComparisonBallotSchema]:
    """Expose only the direct ballots behind a scored record, before fallback."""
    simulation = _simulation()
    past = simulation.past
    assert past is not None
    # The never-voted preset has no scored record and never reaches this step.
    own, _ = _viewer_record()
    columns = {q: i for i, q in enumerate(past.questions)}
    history = {entry.question.id: entry.question for entry in _scenario().history.questions}

    def record(match: Candidate | None) -> VoteArray | None:
        if match is None:
            return None
        # As in score_record, an officeholder's official ballots take precedence.
        if match.person in simulation.office_votes:
            return simulation.office_votes[match.person]
        return past.votes[past.people.index(match.person)]

    def choice(votes: VoteArray | None, index: int) -> Literal["yes", "no"] | None:
        if votes is None or votes[index] == NOT_CAST:
            return None
        return "yes" if votes[index] == YES else "no"

    rep_votes = record(representative)
    chosen_votes = record(chosen)
    comparison_votes = record(comparison)
    ballots = []
    for question in questions:
        index = columns[question]
        viewer = choice(own, index)
        if viewer is None:
            continue
        ballots.append(
            ComparisonBallotSchema(
                question_id=question,
                title=history[question].title,
                summary=history[question].summary,
                viewer=viewer,
                representative=choice(rep_votes, index),
                chosen=choice(chosen_votes, index),
                comparison=choice(comparison_votes, index),
            )
        )
    return ballots


def recommendations_response(
    request: RecommendationsRequest, stores: RuntimeStores
) -> RecommendationsResponse:
    """Compare candidates on the topic alone, or on all past ballots for a proxy."""
    simulation = _simulation()
    choice, past = simulation.choice, simulation.past
    assert choice is not None and past is not None
    category = _category(request.category, stores) if request.category is not None else None
    record = choice.records.get(category.id) if category else None
    # Topic records stand alone, even for one question.
    topic: str | None
    if category is None:
        topic, questions = "All topics", past.questions
    elif record is not None:
        topic, questions = simulation.network.categories[record.topic].text, record.own
    else:
        # A partial sample would favor the earliest questions. A complete
        # record with zero matches is different from an unfinished review.
        earlier = _history_questions("record")
        scores = _history_scores(earlier, category, stores)
        topic = None if scores.missing else category.text
        questions = () if scores.missing else tuple(
            q.id for q, _ in _history_matches(earlier, category, scores)
        )
    advice = _advice(questions, request.preset == NEVER_VOTED)
    rep = advice.representative
    elected = _election().elected

    def selected(person: str | None) -> Candidate | None:
        if person is None:
            return None
        if person == elected:
            return rep
        return next((match for match in advice.ranked if match.person == person), None)

    chosen = selected(request.person)
    comparison = selected(request.compare_with)
    matches = [
        _match_schema(match, rep) for match in advice.ranked[:request.limit]
    ] if rep else []
    return RecommendationsResponse(
        category=category.text if category else None,
        record=RecordSchema(
            topic=topic,
            questions=len(questions),
            your_votes=rep.votes if rep else 0,
        ) if topic is not None else None,
        elected=elected,
        representative=_match_schema(rep, rep) if rep else None,
        recommended=matches[0].person if matches and matches[0].clears else None,
        matches=matches,
        chosen=_match_schema(chosen, rep) if chosen and rep else None,
        chosen_rank=chosen.rank if chosen else None,
        comparison=_match_schema(comparison, rep) if comparison and rep else None,
        ballots=(
            _comparison_ballots(questions, rep, chosen, comparison)
            if request.include_ballots and rep else []
        ),
    )


# ---------------------------------------------------------------------------
# POST /scorecard
# ---------------------------------------------------------------------------


def _office_choice(measure: Measure, representative: str) -> list[str] | None:
    simulation = _simulation()
    if not office_casts(simulation, representative, measure.question):
        return None
    return sincere_choice_for(
        measure.ballot_type,
        person_utilities(simulation, representative, measure.question, measure.support),
        measure.question,
    )


def _voted_in_history(resolved: _Resolved) -> bool:
    return VIEWER in resolved.cast


def scorecard_response(
    request: ScorecardRequest, stores: RuntimeStores
) -> ScorecardResponse:
    """Replay the same skipped questions three ways, leaving closed votes untouched.

    Every chain stops at the first ballot. Otherwise the original viewer's
    representative covers the skip. An absent representative is still a miss.
    Count incoming votes separately, across all questions issued to the viewer.
    """
    scenario = _scenario()
    election = _election()
    options = recommendations_response(
        RecommendationsRequest(
            category=None, person=request.viewer_proxy, preset=request.preset, limit=1
        ),
        stores,
    )
    selected = request.viewer_proxy or options.recommended
    proxy = options.chosen if request.viewer_proxy else (
        options.matches[0] if options.recommended else None
    )
    proxies = (
        _proxy_network(selected, request.preset) if selected
        else _resident_proxies(request.preset == NEVER_VOTED)
    )
    reached = {"own": 0, "representative": 0, "proxy": 0}
    replay: list[ScorecardReplaySchema] = []
    unjudged: dict[str, None] = {}
    issued = 0
    for entry in reversed(scenario.closed_papers):
        day = entry.closes_in_days
        others = _others_on(day)
        if VIEWER not in eligible_voters(others, entry.paper.jurisdiction):
            continue
        network = _viewer_network(request.delegations, stores, day=day)
        judgments, missing = _judgments(network, list(entry.paper.questions), stores)
        unjudged.update((category.text, None) for category in missing)
        for resolved in _history()[entry.id]:
            measure = resolved.measure
            issued += 1
            voted = _voted_in_history(resolved)
            cast = set(resolved.cast)
            outcomes: dict[ArrangementLiteral, ScorecardOutcomeSchema] = {}
            if not voted:
                cast.discard(VIEWER)
                own = _viewer_past_choice(measure)
                office = resolved.record.office[election.elected]
                outcomes["representative"] = ScorecardOutcomeSchema(
                    person=election.elected,
                    chain=[VIEWER],
                    choice=office,
                    agrees=_agrees(own, office),
                    via_representative=True,
                    category=None,
                )

            for name, links, scores, proxy_map in (
                ("own", network, judgments, None),
                ("proxy", others, {}, proxies),
            ):
                resolution = resolve_question(
                    links, measure.question.id, resolved.voters, scores,
                    threshold=request.threshold, direct_voters=cast, proxies=proxy_map,
                )
                # An incoming edge counts even if the viewer passes the vote
                # on, or if this is a loop that comes back to the viewer.
                reached[name] += int(any(
                    decision.delegate == VIEWER for decision in resolution.decisions.values()
                ))
                if voted:
                    continue
                trace = resolution.traces[VIEWER]
                vote = resolved.record.decide(trace)
                category = resolution.decisions[VIEWER].category
                outcomes[name] = ScorecardOutcomeSchema(
                    person=vote.person,
                    chain=list(trace.path),
                    choice=vote.choice,
                    agrees=_agrees(own, vote.choice),
                    via_representative=vote.representative is not None,
                    category=links.categories[category].text if category else None,
                )
            if not voted:
                replay.append(ScorecardReplaySchema(
                    question_id=measure.question.id, own_choice=own, outcomes=outcomes,
                ))

    # Derive each total from the very ballots returned for inspection.
    skipped = len(replay)

    def row(name: ArrangementLiteral) -> ScorecardRowSchema:
        ballots = [question.outcomes[name] for question in replay]
        matched = sum(ballot.agrees is True for ballot in ballots)
        return ScorecardRowSchema(
            arrangement=name,
            matched=matched,
            contrary=sum(ballot.agrees is False for ballot in ballots),
            not_cast=sum(ballot.agrees is None for ballot in ballots),
            via_representative=sum(ballot.via_representative for ballot in ballots),
            reached=reached[name],
            fidelity=matched / skipped if skipped else None,
            overhead=reached[name] / issued if issued else 0.0,
        )

    return ScorecardResponse(
        questions=issued,
        direct=issued - skipped,
        skipped=skipped,
        threshold=request.threshold,
        unjudged_categories=list(unjudged),
        rows=[row("own"), row("representative"), row("proxy")],
        replay=replay,
        representative_record=options.representative,
        election=ScorecardElectionSchema(
            district=election.district,
            candidates=[
                ScorecardCandidateSchema(person=person, votes=election.votes[person])
                for person in election.candidates
            ],
            eligible=election.eligible,
            turnout=election.turnout,
            elected=election.elected,
            viewer_voted_for=election.chose[VIEWER],
            office_rate=OFFICE_RATE,
        ),
        proxy=proxy,
    )


# ---------------------------------------------------------------------------
# GET /city/votes/{question_id}
# ---------------------------------------------------------------------------


@lru_cache(maxsize=128)
def city_vote_response(question_id: str) -> CityVoteResponse:
    """
    One closed question, resident by resident: whose ballot counted for each
    person and what it said, with the measure's sites, for a map. Votes are
    public in this world. Read from the closed ballot papers only.

    Raises:
        DelegationRequestError: If there is no such closed question
    """
    scenario = _scenario()
    simulation = _simulation()
    found = next(
        (
            (paper, resolved)
            for paper in scenario.closed_papers
            for resolved in _history()[paper.id]
            if resolved.question.id == question_id
        ),
        None,
    )
    if found is None:
        raise DelegationRequestError(f"No closed question {question_id!r}")
    paper, resolved = found
    measure, question = resolved.measure, resolved.question
    network = _network_on(paper.closes_in_days)

    residents: list[CityVoteResidentSchema] = []
    districts: dict[str, CityVoteDistrictSchema] = {}
    assert resolved.baseline is not None
    for person in sorted(resolved.voters):
        vote = resolved.votes[person]
        choice = vote.choice
        # The shared voting engine returns option IDs. Enforce this demo's
        # narrower Yes/No schema on both the historical and fallback ballots.
        residents.append(
            CityVoteResidentSchema.model_validate({
                "person": person,
                "how": vote.how,
                "resolver": vote.person,
                "choice": choice,
                "representative_choice": resolved.baseline.votes[person].choice,
            })
        )
        home = _home(network, person)
        if home is None:
            continue
        district = districts.setdefault(
            home,
            CityVoteDistrictSchema(
                jurisdiction=home,
                voters=0,
                counted=0,
                by_option={option.id: 0 for option in question.options},
            ),
        )
        district.voters += 1
        if choice is None:
            continue
        district.counted += 1
        district.by_option[choice[0]] += 1

    sites = (
        [CityVoteSiteSchema(option="yes", name=question.title, location=list(measure.site))]
        if measure.site is not None else []
    )
    return CityVoteResponse(
        question_id=question.id,
        label=measure.label,
        title=question.title,
        ballot_type=measure.ballot_type,
        jurisdiction=paper.paper.jurisdiction,
        closed_days_ago=-paper.closes_in_days,
        options=[
            OptionSchema(id=o.id, name=o.name)
            for o in question.options
        ],
        winners=resolved.delegated.winners,
        sites=sites,
        reach=simulation.config.site_reach,
        residents=residents,
        districts=[districts[key] for key in sorted(districts)],
    )
