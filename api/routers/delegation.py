"""
HTTP router for liquid democracy.

HTTP only: request and response validation, dependencies, error mapping.
The work is in api.services.delegation and the delegation package.
"""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException

from ..schemas.delegation import (
    CityVoteResponse,
    BacktestRequest,
    BacktestResponse,
    CityResponse,
    ErrorResponse,
    CategoryHistoryRequest,
    CategoryHistoryResponse,
    JudgmentsRequest,
    JudgmentsResponse,
    PresetLiteral,
    ProfileResponse,
    RecommendationsRequest,
    RecommendationsResponse,
    ResolveRequest,
    ResolveResponse,
    ScenarioResponse,
    ScorecardRequest,
    ScorecardResponse,
    TraceRequest,
    TraceResponse,
    ValidateRequest,
    ValidateResponse,
)
from ..services.delegation import (
    city_vote_response,
    backtest_response,
    DelegationRequestError,
    LiveSource,
    RuntimeStores,
    city_response,
    default_source,
    default_stores,
    category_history_response,
    judgments_response,
    profile_response,
    recommendations_response,
    resolve_response,
    scenario_response,
    scorecard_response,
    trace_response,
    validate_response,
)

router = APIRouter(prefix="/api/delegation", tags=["delegation"])

Stores = Annotated[RuntimeStores, Depends(default_stores)]
Source = Annotated[LiveSource | None, Depends(default_source)]

_INVALID: dict[int | str, dict[str, Any]] = {
    422: {
        "model": ErrorResponse,
        "description": "The request cannot be honoured as sent",
    }
}


@router.get(
    "/scenario",
    response_model=ScenarioResponse,
    summary="The simulated network, the ballot papers and the viewer's account",
    description=(
        "A seeded synthetic city: residents of three districts, some people "
        "who live outside it, each with a made-up name and a unique username, "
        "and the categories they have handed to one another. The ballot "
        "papers form a timeline, issued to the whole city or to one district: "
        "closed papers are everyone's history and open ones are still to be "
        "voted on. The viewer is a District 1 resident whose account starts "
        "with eight delegations. Deterministic: the same seed always gives "
        "the same network."
    ),
)
def scenario(source: Source, stores: Stores) -> ScenarioResponse:
    return scenario_response(
        live=source is not None and stores.daily_cap > 0,
        live_measures=source is not None and stores.daily_measure_cap > 0,
    )


@router.post(
    "/delegations/validate",
    response_model=ValidateResponse,
    summary="Check one delegation before the viewer adds it",
    description=(
        "Checks a proposed delegation and reports same-category cycles and open "
        "questions that could loop if nobody votes. Cycles are allowed. "
        "Reads recorded judgments only."
    ),
    responses=_INVALID,
)
def validate(request: ValidateRequest, stores: Stores) -> ValidateResponse:
    try:
        return validate_response(request, stores)
    except DelegationRequestError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.post(
    "/judgments",
    response_model=JudgmentsResponse,
    summary="Get a category judged against the open questions",
    description=(
        "Returns the decision model's probability that each open question "
        "is primarily about the category, and whether the category sits "
        "inside, or contains, the viewer's other categories. Pool categories "
        "are already on record. For a category the viewer wrote, recorded "
        "answers are used first; the rest are asked of the decision model and "
        "recorded only when the server has live judgments switched on and the "
        "day's allowance of new categories is not used up. Otherwise they are "
        "reported as missing. Incomplete routing scores prevent a topic "
        "handoff, so the representative fallback applies to skipped questions."
    ),
    responses=_INVALID,
)
def judgments(
    request: JudgmentsRequest, stores: Stores, source: Source
) -> JudgmentsResponse:
    try:
        return judgments_response(request, stores, source)
    except DelegationRequestError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.post(
    "/category-history",
    response_model=CategoryHistoryResponse,
    summary="Check a custom category against earlier questions",
    description=(
        "Read saved judgments for delegate recommendations or for replay. "
        "Explicitly set allow_live to check a bounded batch of remaining questions. "
        "Each answer is saved immediately. Closed results stay as they were."
    ),
    responses=_INVALID,
)
def category_history(
    request: CategoryHistoryRequest, stores: Stores, source: Source
) -> CategoryHistoryResponse:
    try:
        return category_history_response(request, stores, source)
    except DelegationRequestError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.post(
    "/resolve",
    response_model=ResolveResponse,
    summary="Process a ballot paper through the delegation network",
    description=(
        "The first direct ballot along each chain counts. With no match or "
        "no ballot, use the original voter's district representative. Only an "
        "absent representative or an explicit abstention leaves a vote uncast. "
        "Open results project what would count if voting closed now. Returns "
        "each tally beside the direct-only comparison, concentration "
        "measures, the viewer's receipt, and the votes the viewer answers for. "
        "A closed paper is history: it is returned as it was resolved, with "
        "the account the viewer started with, whatever the request carries. "
        "Reads recorded judgments only, so the same request always gives the "
        "same response."
    ),
    responses=_INVALID,
)
def resolve(request: ResolveRequest, stores: Stores) -> ResolveResponse:
    try:
        return resolve_response(request, stores)
    except DelegationRequestError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.get(
    "/people/{person_id}",
    response_model=ProfileResponse,
    summary="One person's profile and voting history",
    description=(
        "Who the person is, what they have handed over and been handed, a few "
        "counts, and every closed question that was issued to them or that "
        "reached them through someone else's delegation: whether they voted "
        "themself, a delegate or representative decided, or no ballot counted, "
        "and what was cast. Votes are public in this demo's world. Also their "
        "own ballots from the city's direct-voting years, the viewer's "
        "included. Read from the closed ballot papers and the history only, "
        "so it changes only with `preset` (never-voted empties the viewer's "
        "past ballots)."
    ),
    responses=_INVALID,
)
def profile(person_id: str, preset: PresetLiteral | None = None) -> ProfileResponse:
    try:
        return profile_response(person_id, preset)
    except DelegationRequestError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.get(
    "/city",
    response_model=CityResponse,
    summary="Every closed question across the city",
    description=(
        "Compare the recorded result with direct votes alone and with direct "
        "voting plus district fallback. Each comparison keeps personal ballots "
        "fixed. Includes vote changes, the largest share held by one person, "
        "votes decided for others by role, ballot summaries and city totals. "
        "Only closed ballot papers are included."
    ),
)
def city() -> CityResponse:
    return city_response()


@router.post(
    "/trace",
    response_model=TraceResponse,
    summary="Route one question through the network and show the working",
    description=(
        "Takes a curated question, or a yes/no measure the caller drafts, and "
        "routes it through today's network. Returns the decision model's "
        "probability for every category in use, the categories votes left "
        "under, who holds them, how many reached a delegate's ballot, and the "
        "essay's representative fallback on curated questions. Each threshold "
        "from 0.50 to 0.95 includes the full routing, the topics considered along "
        "the viewer's path and measures of voting power. All share one set of "
        "scores. A curated question reads recorded judgments only. A draft "
        "uses recorded judgments for its exact wording first. The decision model "
        "scores the remaining topics only when the server "
        "has live judgments switched on and the day's allowance of drafted "
        "measures is not used up. Without judgments nobody's vote is "
        "delegated, and the response says why."
    ),
    responses=_INVALID,
)
def trace(request: TraceRequest, stores: Stores, source: Source) -> TraceResponse:
    try:
        return trace_response(request, stores, source)
    except DelegationRequestError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.post(
    "/backtest",
    response_model=BacktestResponse,
    summary="Replay the closed questions under a change to the viewer's delegations",
    description=(
        "Compare the current and proposed delegations on the same skipped "
        "questions as the scorecard. Each uses the network and ballots of the "
        "day it closed, including the original voter's representative fallback. "
        "Open changes show what would count if voting closed now. Categories "
        "missing historical scores are identified so the client can withhold "
        "an incomplete comparison."
    ),
    responses=_INVALID,
)
def backtest(request: BacktestRequest, stores: Stores) -> BacktestResponse:
    try:
        return backtest_response(request, stores)
    except DelegationRequestError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.get(
    "/city/votes/{question_id}",
    response_model=CityVoteResponse,
    summary="One closed question, resident by resident, for a map",
    description=(
        "For everyone a closed question was issued to: whether they voted "
        "themself, someone else decided their vote or they cast nothing, who "
        "decided it, and which ballot counted with and without delegation, "
        "keeping district fallback in both cases. Also the measure's "
        "sites in the unit square, how far a site's pull reaches, and the "
        "counted ballots per option in each district. Votes are public in "
        "this simulated city. Read from the closed ballot papers only, so it "
        "never changes."
    ),
    responses=_INVALID,
)
def city_vote(question_id: str) -> CityVoteResponse:
    try:
        return city_vote_response(question_id)
    except DelegationRequestError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.post(
    "/recommendations",
    response_model=RecommendationsResponse,
    summary="Who agrees with the viewer most in a category, by vote history",
    description=(
        "Ranks candidates on the viewer's direct votes on that topic alone, or on "
        "the full record for a proxy. Candidate absences use the viewer's district "
        "representative. The essay's empirical Bayes estimates are compared before "
        "rounding. Tied candidates share a rank and appear in descending order "
        "of shared ballots. Only estimates above the representative qualify. "
        "Set include_ballots to compare the two requested people vote by vote. "
        "A custom category needs a complete pre-delegation record "
        "from /category-history. The viewer can choose anyone manually."
    ),
    responses=_INVALID,
)
def recommendations(
    request: RecommendationsRequest, stores: Stores
) -> RecommendationsResponse:
    try:
        return recommendations_response(request, stores)
    except DelegationRequestError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.post(
    "/scorecard",
    response_model=ScorecardResponse,
    summary="The viewer's fidelity and overhead three ways on the closed questions",
    description=(
        "Replays the same skipped questions under three arrangements. The first "
        "ballot on the chain decides, with the original voter's representative "
        "covering unanswered questions. Fidelity divides matches by skips, "
        "including abstentions as misses. Overhead counts questions where "
        "another vote reached the viewer or their own looped back, divided by "
        "all issued questions. The replay leaves the actual results unchanged."
    ),
    responses=_INVALID,
)
def scorecard(request: ScorecardRequest, stores: Stores) -> ScorecardResponse:
    try:
        return scorecard_response(request, stores)
    except DelegationRequestError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
