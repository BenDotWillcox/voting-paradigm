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
whatever the request carries, and count only the ballots cast so far: some
people have yet to fill theirs in.

Not everyone votes. A simulated person casts their own ballot on a question
with their own seeded chance, so a vote that ends with someone who did not
vote is an abstention, and the direct count is of the people who turned out.

There is one exception to "recorded only", and it is opt-in. A category the
viewer writes has no recorded judgments. POST /judgments will ask hosted Jev
about it, for the questions that are still open, and record the answers, but
only when the server has an API key and DELEGATION_LIVE_JUDGMENTS is
switched on, and only until the day's allowance of new categories is used
up. Otherwise nothing is asked, the category stays unjudged, and the routing
rule keeps the viewer's votes.
"""

from __future__ import annotations

import json
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from typing import Literal, Protocol

import numpy as np

from delegation import (
    Category,
    CategoryId,
    DelegationLoopError,
    InvalidCategoryError,
    InvalidNetworkError,
    Judgments,
    JudgmentSource,
    JudgmentStore,
    NestingSource,
    NestingStore,
    Network,
    Question,
    QuestionResolution,
    add_delegation,
    chain_length_counts,
    create_category,
    delegated_ballots,
    delegated_share,
    direct_ballots,
    eligible_voters,
    gather_judgments,
    gather_nesting,
    largest_share,
    loop_warnings,
    resolve_question,
    weight_gini,
    winners_differ,
    with_nesting,
)
from delegation.ballots import (
    METHODS,
    BallotType,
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
from delegation.record import MIN_OWN_RECORD, NOT_CAST, YES, Match, recommend
from delegation.representatives import (
    OFFICE_RATE,
    DistrictElection,
    elect_representative,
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
from voting import DEFAULT_TIEBREAK_SEED, ElectionResult, IRVResult, random_tiebreak
from voting.types import Ballot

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
    BallotPaperSchema,
    CategorySchema,
    CategoryScoreSchema,
    ChainLengthSchema,
    CityDeciderSchema,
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
    RoundSchema,
    ScenarioResponse,
    ScorecardCandidateSchema,
    ScorecardElectionSchema,
    ScorecardRequest,
    ScorecardResponse,
    ScorecardRowSchema,
    TallySchema,
    TraceCategorySchema,
    TraceFlowSchema,
    TraceKeptSchema,
    TraceQuestionSchema,
    TraceRequest,
    TraceResolverSchema,
    TraceResponse,
    TraceRoutingSchema,
    TraceScoreSchema,
    TraceSweepSchema,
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
# New categories, and drafted measures, the decision model may be asked about
# in one day (UTC)
DEFAULT_DAILY_CAP = 200
DEFAULT_MEASURE_CAP = 100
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
    # Where the day's count of newly judged categories is kept; None keeps
    # no count and applies no limit
    usage: Path | None = None
    daily_cap: int = DEFAULT_DAILY_CAP
    daily_measure_cap: int = DEFAULT_MEASURE_CAP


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
    )


@lru_cache(maxsize=1)
def default_stores() -> RuntimeStores:
    """Recorded judgments for viewer-written categories, under the git-ignored cache."""
    from delegation.jev import read_setting

    configured = read_setting(CACHE_DIR_VARIABLE, ENV_FILE)
    directory = Path(configured) if configured else REPO_ROOT / ".cache" / "delegation"
    cap = read_setting(DAILY_CAP_VARIABLE, ENV_FILE)
    measures = read_setting(MEASURE_CAP_VARIABLE, ENV_FILE)
    return RuntimeStores(
        judgments=JudgmentStore(directory / "judgments.jsonl"),
        nesting=NestingStore(directory / "nesting.jsonl"),
        usage=directory / "usage.json",
        daily_cap=int(cap) if cap and cap.isdigit() else DEFAULT_DAILY_CAP,
        daily_measure_cap=(
            int(measures) if measures and measures.isdigit() else DEFAULT_MEASURE_CAP
        ),
    )


@lru_cache(maxsize=1)
def default_source() -> LiveSource | None:
    """
    Hosted Jev, when the server is set up to ask it.

    Live judgments cost money, so they need both an API key and an explicit
    switch. With either missing this returns None and nothing is asked.
    """
    from delegation.jev import JevSource, read_api_key, read_setting

    switch = (read_setting(LIVE_VARIABLE, ENV_FILE) or "").lower()
    if switch not in {"1", "true", "yes", "on"}:
        return None
    key = read_api_key(ENV_FILE)
    return JevSource(key) if key else None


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


def _viewer_network(
    delegations: list[ViewerDelegationSchema], stores: RuntimeStores
) -> Network:
    """
    The simulated network with the viewer's delegations applied.

    Raises:
        DelegationRequestError: If a delegation is invalid or would close a
            loop within one category
    """
    network = _simulation().network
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
        method=_method(measure.ballot_type),
        wording=measure.wording,
        fiscal=measure.fiscal,
        placed_by=measure.placed_by,
        argument_for=measure.argument_for,
        argument_against=measure.argument_against,
        site=list(site) if site is not None else None,
        options=[
            OptionSchema(id=o.id, name=o.name, note=measure.option_notes.get(o.id))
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


Counted = Literal["categories", "measures"]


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
    cap = stores.daily_cap if what == "categories" else stores.daily_measure_cap
    return stores.usage is None or _used_today(stores, what) < cap


def _count_new(stores: RuntimeStores, what: Counted) -> None:
    if stores.usage is None:
        return
    used = _usage_today(stores)
    used[what] = used.get(what, 0) + 1
    stores.usage.parent.mkdir(parents=True, exist_ok=True)
    stores.usage.write_text(
        json.dumps({"day": _today(), **used}, sort_keys=True), encoding="utf-8"
    )


def _count_new_category(stores: RuntimeStores) -> None:
    _count_new(stores, "categories")


# ---------------------------------------------------------------------------
# GET /scenario
# ---------------------------------------------------------------------------


def scenario_response(live: bool) -> ScenarioResponse:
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
        live_judgments=live,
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

    busiest = busiest_delegate(_open_resolutions(_network_on(0), all_voters=True), VIEWER)
    if busiest is not None:
        presets.append(
            PresetSchema(
                id=STOPS_VOTING,
                delegations=start,
                record=True,
                silent=busiest.delegate,
                silent_yours=busiest.yours,
                silent_others=busiest.others,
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

    text, delegate = LOOP_CHANGE
    changed = [
        (category, delegate if category == text else held)
        for category, held in scenario.viewer.delegations
    ]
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
        if network is not None and text in dict(scenario.viewer.delegations)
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


def _open_resolutions(network: Network, all_voters: bool) -> list[QuestionResolution]:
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
            resolutions.append(
                resolve_question(
                    network,
                    measure.question.id,
                    voters if all_voters else frozenset({VIEWER}),
                    scenario.judgments,
                    threshold=scenario.threshold,
                )
            )
    return resolutions


def _silent(preset: PresetLiteral | None) -> frozenset[str]:
    """Who casts nothing on the open papers under a preset."""
    for item in _presets():
        if item.id == preset and item.silent is not None:
            return frozenset({item.silent})
    return frozenset()


def _city_history_schema() -> CityHistorySchema:
    """The direct-voting years, and the calibrated choice of delegates from them."""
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
        refused=len(choice.refused),
        acceptance=round(choice.acceptance, 4),
        overhead=round(choice.overhead, 4),
        overhead_cap=config.overhead_cap,
        feasible=choice.feasible,
        own_record=MIN_OWN_RECORD,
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

    def rejected(reason: str, chain: list[str] | None = None) -> ValidateResponse:
        return ValidateResponse(
            accepted=False,
            reason=reason,
            chain=chain,
            category=_category_schema(category, network),
            judged=category.id in _pool_ids(scenario),
            warnings=[],
        )

    try:
        proposed = add_delegation(network, VIEWER, category, request.proposed.delegate)
    except DelegationLoopError as error:
        return rejected(
            "This would close a loop: the same category comes back to you.",
            list(error.chain),
        )
    except InvalidNetworkError as error:
        return rejected(str(error))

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
        chain=None,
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
    the same way. Closed questions are never asked about: they were resolved
    before the category existed.

    Raises:
        DelegationRequestError: If a category text is invalid
    """
    scenario = _scenario()
    pool = _pool_ids(scenario)
    category = _category(request.category, stores)
    held = [
        other
        for other in (_category(text, stores) for text in request.held)
        if other.id != category.id
    ]
    questions = _open_questions(scenario)

    judgments = dict(scenario.judgments)
    counts = JudgmentCountsSchema(recorded=len(questions), fetched=0, missing=0)
    failures: list[str] = []
    limited = False
    if category.id not in pool:
        on_record = gather_judgments(
            questions, [category], stores.judgments, model=scenario.model
        )
        if on_record.missing and source is not None and not _allowance_left(stores):
            # Over the day's allowance: ask nothing, for this category or its nesting.
            limited = True
            source = None
        report = gather_judgments(
            questions, [category], stores.judgments, model=scenario.model, source=source
        )
        if report.fetched:
            _count_new_category(stores)
        judgments.update(report.judgments)
        counts = JudgmentCountsSchema(
            recorded=report.recorded,
            fetched=report.fetched,
            missing=len(report.missing),
        )
        failures += report.failures

    pairs = [
        pair
        for other in held
        if not (category.id in pool and other.id in pool)
        for pair in ((category, other), (other, category))
    ]
    nested = gather_nesting(
        pairs,
        stores.nesting,
        model=scenario.model,
        source=source,
        threshold=scenario.nesting_threshold,
    )
    failures += nested.failures
    nesting = scenario.nesting | nested.nesting

    return JudgmentsResponse(
        category=_category_schema(category),
        model=scenario.model,
        live=source is not None or limited,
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
# POST /resolve
# ---------------------------------------------------------------------------


def _method(ballot_type: BallotType) -> Literal["plurality", "irv", "approval"]:
    method = METHODS[ballot_type]
    assert method in ("plurality", "irv", "approval")
    return method  # type: ignore[return-value]


def _tally(result: ElectionResult, ballot_type: BallotType) -> TallySchema:
    rounds = (
        [
            RoundSchema(
                round=entry.round_number,
                counts=entry.vote_counts,
                eliminated=entry.eliminated,
                exhausted=entry.exhausted_ballots,
            )
            for entry in result.rounds
        ]
        if isinstance(result, IRVResult)
        else []
    )
    return TallySchema(
        method=_method(ballot_type),
        winners=result.winners,
        counts=rounds[0].counts if rounds else result.vote_counts,
        rounds=rounds,
        abstentions=result.abstentions,
        total_ballots=result.total_ballots,
        tiebreak_applied=result.tiebreak_applied,
    )


def _metrics(resolution: QuestionResolution) -> MetricsSchema:
    weights = resolution.weights()
    heaviest: str | None = None
    if weights:
        top = max(weights.values())
        # Ties go to the smallest id, so the answer never depends on order.
        heaviest = min(person for person, weight in weights.items() if weight == top)
    return MetricsSchema(
        voters=len(resolution.voters),
        delegated_share=round(delegated_share(resolution), 4),
        largest_share=round(largest_share(resolution), 4),
        largest_resolver=heaviest,
        gini=round(weight_gini(resolution), 4),
        chain_lengths=[
            ChainLengthSchema(hops=hops, votes=votes)
            for hops, votes in chain_length_counts(resolution).items()
        ],
        loops=[list(loop) for loop in resolution.loops],
    )


@dataclass(frozen=True)
class _Resolved:
    """One question, resolved and counted both ways."""

    measure: Measure
    voters: frozenset[str]
    resolution: QuestionResolution
    # The ballots cast so far: everyone's own, the viewer's only if they voted
    cast: Mapping[str, Ballot]
    # People who have not filled in an open paper yet, and the day they will
    pending: Mapping[str, int]
    delegated: ElectionResult
    direct: ElectionResult

    @property
    def question(self) -> Question:
        return self.measure.question

    def choice_of(self, person: str) -> list[str] | None:
        """What a person's own ballot says; None when they cast nothing."""
        ballot = self.cast.get(person)
        return choice_on(ballot, self.question) if ballot is not None else None


def _receipt(network: Network, resolved: _Resolved) -> ReceiptSchema | None:
    resolution = resolved.resolution
    trace = resolution.traces.get(VIEWER)
    if trace is None:
        return None  # the viewer is not issued this ballot paper
    decision = resolution.decisions[VIEWER]
    return ReceiptSchema(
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
        chain=list(trace.chain),
        resolver=trace.resolver,
        kept_because=trace.kept_because.value,
        loop=list(trace.loop) if trace.loop is not None else None,
        choice=resolved.choice_of(trace.resolver),
        resolver_votes_in_days=(
            resolved.pending.get(trace.resolver) if trace.resolver != VIEWER else None
        ),
    )


def _abstention(measure: Measure) -> Callable[[str], Ballot]:
    return lambda voter: ballot_for(measure.ballot_type, voter, None, measure.question)


def _resolve_paper(
    entry: ScenarioPaper,
    network: Network,
    judgments: Judgments,
    viewer_votes: Mapping[str, Sequence[str]],
    viewer_direct: frozenset[str],
    threshold: float,
    tiebreak_seed: int,
    silent: frozenset[str] = frozenset(),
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
    simulation = _simulation()
    voters = frozenset(eligible_voters(network, entry.paper.jurisdiction))

    resolved: list[_Resolved] = []
    for measure in entry.measures:
        question = measure.question
        resolution = resolve_question(
            network,
            question.id,
            voters,
            judgments,
            threshold=threshold,
            direct_voters={VIEWER} if question.id in viewer_direct else frozenset(),
        )

        cast: dict[str, Ballot] = {}
        pending: dict[str, int] = {}
        for person in simulation.positions:
            if entry.is_open and person in silent:
                continue  # a preset has stopped this person voting
            if not casts(simulation, person, question, measure.support.salience):
                continue  # this person sits the question out
            if entry.is_open:
                day = cast_day(
                    simulation,
                    person,
                    entry.id,
                    entry.opens_in_days,
                    entry.closes_in_days,
                )
                if day > 0:
                    pending[person] = day
                    continue
            utilities = person_utilities(simulation, person, question, measure.support)
            cast[person] = ballot_for(
                measure.ballot_type,
                person,
                sincere_choice_for(measure.ballot_type, utilities, question),
                question,
            )
        if question.id in viewer_votes:
            cast[VIEWER] = ballot_for(
                measure.ballot_type, VIEWER, viewer_votes[question.id], question
            )

        abstain = _abstention(measure)
        # A fresh tiebreak for each count, so neither depends on the other.
        delegated = count(
            measure.ballot_type,
            question.options,
            delegated_ballots(resolution, cast, abstain),
            random_tiebreak(tiebreak_seed),
        )
        direct = count(
            measure.ballot_type,
            question.options,
            direct_ballots(voters, cast, abstain),
            random_tiebreak(tiebreak_seed),
        )
        resolved.append(
            _Resolved(measure, voters, resolution, cast, pending, delegated, direct)
        )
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
        for voter, trace in resolved.resolution.traces.items()
        if trace.resolver == person and voter != person
    ]


def _question_result(network: Network, resolved: _Resolved) -> QuestionResultSchema:
    held = _held_by(resolved, VIEWER)
    return QuestionResultSchema(
        question_id=resolved.question.id,
        title=resolved.question.title,
        ballot_type=resolved.measure.ballot_type,
        cast_so_far=len(resolved.cast),
        delegated=_tally(resolved.delegated, resolved.measure.ballot_type),
        direct=_tally(resolved.direct, resolved.measure.ballot_type),
        winner_changed=winners_differ(resolved.direct, resolved.delegated),
        metrics=_metrics(resolved.resolution),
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
        for question_id in request.viewer_votes:
            if question_id not in on_paper:
                raise DelegationRequestError(
                    f"Question {question_id!r} is not on this ballot paper"
                )
        network = _viewer_network(request.viewer_delegations, stores)
        judgments, unjudged = _judgments(network, list(paper.questions), stores)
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
        questions=[_question_result(network, item) for item in resolved],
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
            held = len(_held_by(resolved, person))
            if trace is None and held == 0:
                continue  # neither issued to them nor decided by them

            most_held = max(most_held, held)
            share = resolution.weights().get(person, 0) / len(resolved.voters)
            largest = max(largest, share)

            resolver = trace.resolver if trace is not None else person
            how: Literal["voted", "delegated", "abstained"]
            if resolver != person:
                how = "delegated"
            elif resolved.choice_of(person) is not None:
                how = "voted"
            else:
                how = "abstained"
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
                    chain=list(trace.chain) if trace is not None else [person],
                    resolver=resolver,
                    choice=resolved.choice_of(resolver),
                    votes_for_others=held,
                    share=round(share, 4),
                    winners=resolved.delegated.winners,
                )
            )

    issued = [entry for entry in entries if entry.issued]
    delegated = sum(1 for entry in issued if entry.how == "delegated")
    received = [d for d in network.delegations if d.delegate == person]
    return ProfileResponse(
        person=_person_schema(person),
        stats=ProfileStatsSchema(
            votes_issued=len(issued),
            voted_personally=sum(1 for entry in issued if entry.how == "voted"),
            delegated=delegated,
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


@lru_cache(maxsize=1)
def city_response() -> CityResponse:
    """
    Every closed question at a glance: turnout with and without delegation,
    how much of the vote was delegated and to how few, and whether the
    result changed. Read from the closed ballot papers only, so it never
    changes.
    """
    scenario = _scenario()
    questions: list[CityQuestionSchema] = []
    papers: list[CityPaperSchema] = []
    decided: dict[str, int] = {}
    held_on: dict[str, int] = {}
    share_of: dict[str, float] = {}

    for paper in scenario.closed_papers:
        rows: list[CityQuestionSchema] = []
        for resolved in _history()[paper.id]:
            resolution = resolved.resolution
            voters = len(resolved.voters)
            delegated, direct = resolved.delegated, resolved.direct
            cast = delegated.total_ballots - delegated.abstentions
            weights = resolution.weights()
            for person, weight in weights.items():
                others = weight - (1 if person in resolved.voters else 0)
                if others > 0:
                    decided[person] = decided.get(person, 0) + others
                    held_on[person] = held_on.get(person, 0) + 1
                    share_of[person] = max(share_of.get(person, 0.0), weight / voters)
            metrics = _metrics(resolution)
            yes = (
                delegated.vote_counts.get("yes", 0) / cast
                if resolved.measure.ballot_type == "single_choice" and cast
                else None
            )
            rows.append(
                CityQuestionSchema(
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
                    cast_direct=direct.total_ballots - direct.abstentions,
                    delegated_share=metrics.delegated_share,
                    largest_share=metrics.largest_share,
                    largest_resolver=metrics.largest_resolver,
                    gini=metrics.gini,
                    winners=delegated.winners,
                    direct_winners=direct.winners,
                    winner_changed=winners_differ(direct, delegated),
                    support=round(yes, 4) if yes is not None else None,
                )
            )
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
                delegated_share=round(
                    sum(r.delegated_share * r.voters for r in rows) / issued, 4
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
            delegated_share=round(
                sum(row.delegated_share * row.voters for row in questions) / issued, 4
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


def _trace_routing(
    network: Network, resolution: QuestionResolution, voters: int
) -> TraceRoutingSchema:
    """One resolution, summarised: where votes left, where they ended, and why some stayed."""
    by_category: dict[str, int] = {}
    flows: dict[tuple[str, str], int] = {}
    kept: dict[str, int] = {}
    for voter, trace in resolution.traces.items():
        decision = resolution.decisions[voter]
        if trace.resolver == voter or decision.category is None:
            # Kept outright, or sent out and returned by a loop.
            reason = trace.kept_because.value
            kept[reason] = kept.get(reason, 0) + 1
            continue
        text = network.categories[decision.category].text
        by_category[text] = by_category.get(text, 0) + 1
        flows[(text, trace.resolver)] = flows.get((text, trace.resolver), 0) + 1

    weights = resolution.weights()
    heaviest = sorted(weights, key=lambda person: (-weights[person], person))
    viewer: TraceViewerSchema | None = None
    if VIEWER in resolution.traces:
        decision, trace = resolution.decisions[VIEWER], resolution.traces[VIEWER]
        viewer = TraceViewerSchema(
            outcome=decision.outcome.value,
            category=(
                network.categories[decision.category].text
                if decision.category
                else None
            ),
            set_aside=[network.categories[c].text for c in decision.set_aside],
            chain=list(trace.chain),
            resolver=trace.resolver,
        )
    return TraceRoutingSchema(
        threshold=resolution.threshold,
        metrics=_metrics(resolution),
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
        viewer=viewer,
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
    network = _viewer_network(request.viewer_delegations, stores)
    pool = _pool_ids(scenario)
    failures: list[str] = []
    origin: Literal["recorded", "fetched", "unavailable", "limited"] = "recorded"

    if request.question_id is not None:
        try:
            measure = scenario.measure(request.question_id)
        except KeyError:
            raise DelegationRequestError(
                f"Unknown question {request.question_id!r}"
            ) from None
        question = measure.question
        jurisdiction = next(
            entry.paper.jurisdiction
            for entry in scenario.papers
            if measure in entry.measures
        )
        judgments, _ = _judgments(network, [question], stores)
    else:
        assert request.title and request.summary and request.jurisdiction
        jurisdiction = request.jurisdiction
        if jurisdiction not in jurisdictions(simulation.config):
            raise DelegationRequestError(f"Unknown jurisdiction {jurisdiction!r}")
        question = Question(DRAFT_ID, request.title, request.summary, YES_NO)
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
            and not _allowance_left(stores, "measures")
        )
        report = gather_judgments(
            [question],
            categories,
            stores.judgments,
            model=scenario.model,
            source=None if limited else source,
        )
        if report.fetched:
            _count_new(stores, "measures")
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
            network, question.id, voters, judgments, threshold=threshold
        )

    holders: dict[str, int] = {}
    for delegation in network.delegations:
        holders[delegation.category] = holders.get(delegation.category, 0) + 1
    held = {category.id for category in _viewer_categories(network)}
    in_use = [
        category
        for category in network.categories.values()
        if category.id in pool or holders.get(category.id)
    ]
    in_use.sort(
        key=lambda category: (-scored.get(category.id, -1.0), category.text)
    )

    sweep: list[TraceSweepSchema] = []
    for threshold in TRACE_SWEEP:
        metrics = _metrics(resolve_at(threshold))
        sweep.append(
            TraceSweepSchema(
                threshold=threshold,
                delegated_share=metrics.delegated_share,
                largest_share=metrics.largest_share,
                largest_resolver=metrics.largest_resolver,
            )
        )

    return TraceResponse(
        model=scenario.model,
        question=TraceQuestionSchema(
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
        routing=_trace_routing(network, resolve_at(request.threshold), len(voters)),
        sweep=sweep,
        failures=failures,
    )


# ---------------------------------------------------------------------------
# POST /backtest
# ---------------------------------------------------------------------------


def _viewer_network_on(
    day: int, delegations: list[ViewerDelegationSchema], stores: RuntimeStores
) -> Network:
    """
    Everyone else's network as it stood on a day, with these delegations as
    the viewer's. One that would have closed a loop that day is left out, as
    it could not have been made then.

    Raises:
        DelegationRequestError: If a delegation is invalid
    """
    network = _others_on(day)
    for item in delegations:
        try:
            network = add_delegation(
                network, VIEWER, _category(item.category, stores), item.delegate
            )
        except DelegationLoopError:
            continue
        except InvalidNetworkError as error:
            raise DelegationRequestError(str(error)) from error
    return _with_recorded_nesting(network, stores)


def _agrees(
    ballot_type: BallotType, own: Sequence[str], other: Sequence[str] | None
) -> bool | None:
    """Whether a delegate's choice matches the account's own: the same first
    choice, or for approvals the same set."""
    if other is None:
        return None
    if ballot_type == "approval":
        return set(own) == set(other)
    return list(own[:1]) == list(other[:1])


def backtest_response(
    request: BacktestRequest, stores: RuntimeStores
) -> BacktestResponse:
    """
    Replay the closed questions under two sets of the viewer's delegations.

    For every closed question that was issued to the viewer, the viewer's
    vote is routed twice through the network of the day the paper closed:
    once with the delegations they have now and once with the change they are
    considering. Whoever it ends with is looked up in the record, so the
    answer says what that person actually chose. The votes the viewer cast
    themself in the past are set aside: this asks what the delegations alone
    would have done. Reads recorded judgments only.

    Raises:
        DelegationRequestError: If a delegation is invalid
    """
    scenario = _scenario()
    summaries = [
        {"delegated": 0, "agreed": 0, "disagreed": 0, "not_voted": 0} for _ in range(2)
    ]
    unjudged: dict[str, None] = {}
    changed: list[BacktestQuestionSchema] = []
    issued = 0

    for entry in reversed(scenario.closed_papers):
        day = entry.closes_in_days
        if VIEWER not in eligible_voters(_others_on(day), entry.paper.jurisdiction):
            continue
        sides: list[tuple[Network, Judgments]] = []
        for delegations in (request.before, request.after):
            network = _viewer_network_on(day, delegations, stores)
            judgments, missing = _judgments(
                network, list(entry.paper.questions), stores
            )
            unjudged.update((category.text, None) for category in missing)
            sides.append((network, judgments))

        for resolved in _history()[entry.id]:
            measure = resolved.measure
            own = _viewer_past_choice(measure)
            issued += 1
            routes: list[BacktestRouteSchema] = []
            for index, (network, judgments) in enumerate(sides):
                resolution = resolve_question(
                    network,
                    measure.question.id,
                    frozenset({VIEWER}),
                    judgments,
                    threshold=request.threshold,
                )
                resolver = resolution.traces[VIEWER].resolver
                decision = resolution.decisions[VIEWER]
                if resolver == VIEWER:
                    routes.append(
                        BacktestRouteSchema(
                            resolver=VIEWER, category=None, choice=own, agrees=None
                        )
                    )
                    continue
                choice = resolved.choice_of(resolver)
                agrees = _agrees(measure.ballot_type, own, choice)
                summary = summaries[index]
                summary["delegated"] += 1
                summary[
                    "not_voted"
                    if agrees is None
                    else "agreed" if agrees else "disagreed"
                ] += 1
                routes.append(
                    BacktestRouteSchema(
                        resolver=resolver,
                        category=(
                            network.categories[decision.category].text
                            if decision.category
                            else None
                        ),
                        choice=choice,
                        agrees=agrees,
                    )
                )
            before, after = routes
            if (before.resolver, before.category) != (after.resolver, after.category):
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


def _match_schema(match: Match, acceptance: float) -> MatchSchema:
    return MatchSchema(
        person=match.person,
        agreed=match.agreed,
        votes=match.votes,
        lower=round(match.lower, 4),
        clears=match.lower >= acceptance,
    )


def recommendations_response(
    request: RecommendationsRequest, stores: RuntimeStores
) -> RecommendationsResponse:
    """
    The residents whose past votes in a category agree most with the
    viewer's, ranked as the city's residents ranked their delegates.

    A category's record is the past questions the router put under its
    topic, or the broad category it sits inside when its own record is
    short (delegation/record.py). A wording the viewer wrote that was never
    judged against the past questions has no record.

    Raises:
        DelegationRequestError: If the category text is invalid
    """
    simulation = _simulation()
    category = _category(request.category, stores)
    choice, past = simulation.choice, simulation.past
    assert choice is not None and past is not None, "the scenario has a history"
    record = choice.records.get(category.id)
    if record is None:
        return RecommendationsResponse(
            category=category.text,
            record=None,
            acceptance=choice.acceptance,
            matches=[],
            chosen=None,
            chosen_rank=None,
        )
    own, _ = _viewer_past(request.preset)
    column = {question: index for index, question in enumerate(past.questions)}
    categories = simulation.network.categories
    ranked = recommend(past, own, record.questions, simulation.config.seed)
    rank = next(
        (place for place, match in enumerate(ranked, 1) if match.person == request.person),
        None,
    )
    return RecommendationsResponse(
        category=category.text,
        record=RecordSchema(
            topic=categories[record.topic].text,
            source=categories[record.source].text,
            own_questions=len(record.own),
            questions=len(record.questions),
            your_votes=sum(1 for q in record.questions if own[column[q]] != NOT_CAST),
        ),
        acceptance=choice.acceptance,
        matches=[_match_schema(match, choice.acceptance) for match in ranked[: request.limit]],
        chosen=_match_schema(ranked[rank - 1], choice.acceptance) if rank else None,
        chosen_rank=rank,
    )


# ---------------------------------------------------------------------------
# POST /scorecard
# ---------------------------------------------------------------------------


@lru_cache(maxsize=1)
def _election() -> DistrictElection:
    """The viewer's district representative, elected by the study's rule."""
    scenario = _scenario()
    simulation = _simulation()
    district = next(
        place for place in simulation.network.persons[VIEWER].residences if place != CITY
    )
    residents = [
        person
        for person, about in simulation.network.persons.items()
        if district in about.residences and person in simulation.positions
    ]
    return elect_representative(
        simulation, district, residents, {VIEWER: scenario.viewer.position}
    )


def _personal_proxy(preset: PresetLiteral | None) -> Match | None:
    """The resident who agrees with the viewer most across the whole history."""
    simulation = _simulation()
    past = simulation.past
    assert past is not None, "the scenario has a history"
    own, _ = _viewer_past(preset)
    best = recommend(past, own, past.questions, simulation.config.seed, 1)
    return best[0] if best else None


def scorecard_response(
    request: ScorecardRequest, stores: RuntimeStores
) -> ScorecardResponse:
    """
    The viewer's fidelity and overhead on the closed questions issued to
    them, three ways, with the rest of the city as it stood when each paper
    closed. Only who decides the viewer's own vote changes:

      - own: the delegations the viewer has now, routed as the backtest
        does. A question they keep counts their own past vote, or nothing
        where they missed it.
      - representative: the district's elected representative decides every
        question, voting at the office-holder rate, sincerely.
      - proxy: the resident who agrees with the viewer most across the whole
        history decides every question, and the vote goes where the proxy's
        own went: their ballot, or on to their delegate. A chain that comes
        back to the viewer returns the decision to them, as the loop rule
        does. Without a record there is no proxy and the viewer keeps
        everything.

    Fidelity is the share of questions on which the ballot counted for the
    viewer chose what their position chooses (the same first choice, or the
    same approvals); nothing cast is a miss. Overhead is the share they
    decide themself; the votes others hand the viewer are the same in every
    row and are left out. Reads recorded judgments only.

    Raises:
        DelegationRequestError: If a delegation is invalid
    """
    scenario = _scenario()
    simulation = _simulation()
    election = _election()
    proxy = _personal_proxy(request.preset)
    rows = {
        name: {"matched": 0, "contrary": 0, "not_cast": 0, "decided": 0}
        for name in ("own", "representative", "proxy")
    }

    def tally(
        name: str, ballot_type: BallotType, own: Sequence[str],
        counted: Sequence[str] | None, decided: bool,
    ) -> None:
        agrees = _agrees(ballot_type, own, counted)
        row = rows[name]
        row["not_cast" if agrees is None else "matched" if agrees else "contrary"] += 1
        row["decided"] += int(decided)

    unjudged: dict[str, None] = {}
    issued = 0
    for entry in reversed(scenario.closed_papers):
        day = entry.closes_in_days
        others = _others_on(day)
        if VIEWER not in eligible_voters(others, entry.paper.jurisdiction):
            continue
        network = _viewer_network_on(day, request.delegations, stores)
        judgments, missing = _judgments(network, list(entry.paper.questions), stores)
        unjudged.update((category.text, None) for category in missing)
        for resolved in _history()[entry.id]:
            measure = resolved.measure
            question = measure.question
            own = _viewer_past_choice(measure)
            issued += 1

            mine = resolve_question(
                network, question.id, frozenset({VIEWER}), judgments,
                threshold=request.threshold,
            ).traces[VIEWER].resolver
            tally("own", measure.ballot_type, own, resolved.choice_of(mine), mine == VIEWER)

            rep = election.elected
            counted = (
                sincere_choice_for(
                    measure.ballot_type,
                    person_utilities(simulation, rep, question, measure.support),
                    question,
                )
                if office_casts(simulation, rep, question)
                else None
            )
            tally("representative", measure.ballot_type, own, counted, False)

            if proxy is None:
                theirs = VIEWER
            else:
                theirs = resolve_question(
                    others, question.id, frozenset({proxy.person}), scenario.judgments,
                    threshold=request.threshold,
                ).traces[proxy.person].resolver
            tally("proxy", measure.ballot_type, own, resolved.choice_of(theirs), theirs == VIEWER)

    def row(name: Literal["own", "representative", "proxy"]) -> ScorecardRowSchema:
        counts = rows[name]
        return ScorecardRowSchema(
            arrangement=name,
            **counts,
            fidelity=round(counts["matched"] / issued, 4) if issued else 0.0,
            overhead=round(counts["decided"] / issued, 4) if issued else 0.0,
        )

    return ScorecardResponse(
        questions=issued,
        threshold=request.threshold,
        unjudged_categories=list(unjudged),
        rows=[row("own"), row("representative"), row("proxy")],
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
        proxy=(
            _match_schema(proxy, simulation.choice.acceptance)
            if proxy is not None and simulation.choice is not None
            else None
        ),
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
    for person in sorted(resolved.voters):
        resolver = resolved.resolution.traces[person].resolver
        choice = resolved.choice_of(resolver)
        how: Literal["voted", "delegated", "abstained"] = (
            "delegated"
            if resolver != person
            else "voted" if choice is not None else "abstained"
        )
        residents.append(
            CityVoteResidentSchema(
                person=person, how=how, resolver=resolver, choice=choice
            )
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
        for option in choice if measure.ballot_type == "approval" else choice[:1]:
            district.by_option[option] += 1

    names = {option.id: option.name for option in question.options}
    sites = [
        CityVoteSiteSchema(
            option=option_id,
            name=names[option_id] if len(question.options) > 2 else question.title,
            location=list(drawn.site),
        )
        for option_id, drawn in measure.support.options.items()
        if drawn.site is not None and option_id in names
    ]
    return CityVoteResponse(
        question_id=question.id,
        label=measure.label,
        title=question.title,
        ballot_type=measure.ballot_type,
        jurisdiction=paper.paper.jurisdiction,
        closed_days_ago=-paper.closes_in_days,
        options=[
            OptionSchema(id=o.id, name=o.name, note=measure.option_notes.get(o.id))
            for o in question.options
        ],
        winners=resolved.delegated.winners,
        sites=sites,
        reach=simulation.config.site_reach,
        residents=residents,
        districts=[districts[key] for key in sorted(districts)],
    )
