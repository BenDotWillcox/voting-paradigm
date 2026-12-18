"""
Pydantic request/response models for the liquid democracy routes.

The API is stateless. The synthetic network and the curated ballot papers
are rebuilt from a seed on the server, so a request carries only what the
viewer changed: the categories they have handed to someone, in their list
order, and any votes they have cast themself.
"""

from typing import Annotated, Any, Literal

from pydantic import BaseModel, Field, StringConstraints, model_validator

from delegation import DEFAULT_THRESHOLD, MAX_CATEGORY_LENGTH
from voting.types import DEFAULT_TIEBREAK_SEED

MAX_VIEWER_DELEGATIONS = 12

CategoryText = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=1, max_length=MAX_CATEGORY_LENGTH
    ),
]
PersonRef = Annotated[str, StringConstraints(min_length=1, max_length=40)]

OutcomeLiteral = Literal[
    "direct_vote", "no_delegations", "router_unavailable", "none_available", "delegated"
]
KeptLiteral = Literal[
    "direct_vote", "no_delegations", "router_unavailable", "none_available", "loop"
]


class ErrorResponse(BaseModel):
    detail: str


# ---------------------------------------------------------------------------
# What the viewer sends
# ---------------------------------------------------------------------------


class ViewerDelegationSchema(BaseModel):
    category: CategoryText = Field(
        description="The category in the viewer's own words, at any granularity."
    )
    delegate: PersonRef = Field(description="The id of a person in the network.")


ViewerDelegations = Annotated[
    list[ViewerDelegationSchema],
    Field(
        default_factory=list,
        max_length=MAX_VIEWER_DELEGATIONS,
        description="The viewer's delegations, in their category list order.",
    ),
]

_EXAMPLE_DELEGATIONS: list[Any] = [
    {"category": "all things taxes", "delegate": "d2-007"},
    {"category": "the well-being of tree frogs in the Amazon", "delegate": "out-16"},
]


# ---------------------------------------------------------------------------
# GET /scenario
# ---------------------------------------------------------------------------


class JurisdictionSchema(BaseModel):
    id: str
    name: str
    area: list[float] | None = Field(
        default=None,
        description=(
            "A district's part of the unit square, as [x0, y0, x1, y1]; null for "
            "the city as a whole."
        ),
    )


class PersonSchema(BaseModel):
    id: str
    name: str = Field(description="A made-up display name; names can repeat.")
    username: str = Field(description="Unique across the network.")
    home: str | None = Field(
        description="The district the person lives in; null outside the city."
    )
    residences: list[str] = Field(description="Jurisdiction ids; empty for outsiders.")
    behaviour: str | None = Field(
        description="How this simulated person delegates: they keep every decision, "
        "or they chose delegates by record. Null for the viewer."
    )
    location: list[float] | None = Field(
        description="Where the person lives, as x and y in the unit square; "
        "null outside the city."
    )


class CategorySchema(BaseModel):
    id: str
    text: str
    in_pool: bool = Field(
        description="Whether the category has recorded judgments for every curated question."
    )
    inside: list[str] = Field(
        default_factory=list,
        description="Ids of broader categories this one sits inside.",
    )
    same_as: list[str] = Field(
        default_factory=list,
        description=(
            "Ids of other wordings in the network that the decision model judged "
            "to be the same thing as this one. For reading the network only: a "
            "vote moves under the exact category its voter wrote."
        ),
    )


class DelegationSchema(BaseModel):
    delegator: str
    category: str = Field(description="Category id.")
    delegate: str


BallotTypeLiteral = Literal["single_choice"]
MethodLiteral = Literal["plurality"]

# Votes stay list-shaped for compatibility with previously saved accounts.
Choice = Annotated[list[Literal["yes", "no"]], Field(min_length=1, max_length=1)]


class OptionSchema(BaseModel):
    id: str
    name: str
    note: str | None = Field(
        default=None, description="A line about the option, where the measure has one."
    )


class QuestionSchema(BaseModel):
    id: str
    label: str = Field(description="Its name on the ballot paper, such as Measure C.")
    kind: str = Field(description="What sort of measure it is, such as Bond.")
    title: str
    summary: str = Field(
        description="With the title and option names, what the decision model is shown."
    )
    ballot_type: BallotTypeLiteral
    method: MethodLiteral = Field(description="How the ballots are counted.")
    wording: str = Field(description="The official wording put to voters.")
    fiscal: str
    placed_by: str
    argument_for: str
    argument_against: str
    site: list[float] | None = Field(
        description="Where it would be built, when it has one place."
    )
    options: list[OptionSchema]


StatusLiteral = Literal["open", "closed"]


class BallotPaperSchema(BaseModel):
    id: str
    title: str
    jurisdiction: str
    closes_in_days: int = Field(
        description="Days from today until the paper closes; negative once it has."
    )
    opens_in_days: int = Field(
        description="Days from today until the paper opened; negative once it has."
    )
    status: StatusLiteral
    eligible_voters: int
    questions: list[QuestionSchema]


class ViewerChangeSchema(BaseModel):
    day: int = Field(description="Days from today; negative, as it is in the past.")
    category: str = Field(description="Category text.")
    before: str | None = Field(description="Who held it before; null when newly made.")
    after: str | None = Field(description="Who holds it after; null when withdrawn.")


class CityHistorySchema(BaseModel):
    """The city's direct-voting years, and how residents chose delegates from them."""

    switch_day: int = Field(
        description="Days from today the city switched from voting directly to liquid "
        "delegation; negative."
    )
    first_closed_day: int = Field(
        description="Days from today the earliest past paper closed; negative."
    )
    questions: int = Field(description="Past questions the city voted on directly.")
    papers: int = Field(description="Past papers, city-wide or one district's.")
    kept_everything: int = Field(
        description="Residents who considered no topics, including the elected representatives."
    )
    choosing: int = Field(description="Residents who considered delegating at least one topic.")
    fewest_considered: int = Field(
        description="The fewest categories one of those residents considered handing over."
    )
    most_considered: int = Field(
        description="The most categories one of those residents considered handing over."
    )
    considered: int = Field(
        description="Resident and topic pairs considered, excluding example links to the viewer."
    )
    delegated: int = Field(
        description="Topics handed to the top candidate after beating the resident's representative."
    )
    reciprocal_pairs: int = Field(
        description="Pairs of residents who chose each other on the same topic, counted once per topic."
    )
    no_record: int = Field(
        description="Topics on which the resident had no prior direct votes to compare."
    )
    no_improvement: int = Field(
        description="Topics with a record where nobody beat the representative's adjusted estimate."
    )
    trusted_by: int = Field(
        description="Anyone handed a category by at least this many people votes at "
        "`delegate_turnout` on the current papers."
    )
    delegate_turnout: float


PresetLiteral = Literal["delegate-stops-voting", "never-voted", "loop-back"]


class PresetLoopSchema(BaseModel):
    ballot_paper: str
    question_id: str
    title: str
    loop: list[str] = Field(description="The people on the loop, starting with the viewer.")
    categories: list[str] = Field(
        description="The category each person on the loop passes the vote on under, in loop order."
    )


class PresetSchema(BaseModel):
    """A seeded starting state that shows one break without fixing it."""

    id: PresetLiteral
    delegations: list[ViewerDelegationSchema] = Field(
        description="The viewer's delegations at the start of this preset, in list order."
    )
    record: bool = Field(
        description="Whether the viewer has ballots from the direct-voting years."
    )
    silent: str | None = Field(
        description="Someone who casts nothing on the open ballot papers in this preset."
    )
    silent_yours: int | None = Field(
        description="Open questions on which the silent person decides the viewer's vote."
    )
    silent_others: int | None = Field(
        description="Other people's votes the silent person decides on the open papers, "
        "counted per question."
    )
    loop: PresetLoopSchema | None = None


class ScenarioResponse(BaseModel):
    scenario: str
    city: str = Field(description="The invented city's name.")
    provisional: list[str] = Field(
        description="Ids of questions routed on judgments recorded for earlier wording, "
        "until their own are collected."
    )
    model: str = Field(
        description="The pinned decision model the recorded judgments came from."
    )
    seed: int = Field(description="Seed of the synthetic network.")
    threshold: float = Field(description="Default routing threshold.")
    viewer: str
    viewer_representative: str = Field(
        description="Person elected to represent the viewer's home district."
    )
    live_judgments: bool = Field(
        description="Whether the server will ask the decision model about a category it has no record of."
    )
    live_measures: bool = Field(
        description="Whether the server can ask the decision model about drafted measures."
    )
    jurisdictions: list[JurisdictionSchema]
    persons: list[PersonSchema]
    categories: list[CategorySchema]
    delegations: list[DelegationSchema] = Field(
        description="The simulated network's delegations."
    )
    proxies: dict[str, str] = Field(description="Residents’ whole-record personal proxies.")
    proxies_without_record: dict[str, str] = Field(
        description="The same choices when the viewer has never voted."
    )
    viewer_delegations: list[ViewerDelegationSchema] = Field(
        description="The delegations the viewer's account starts with, in list order. "
        "Closed ballot papers were resolved with these."
    )
    viewer_changes: list[ViewerChangeSchema] = Field(
        description="The dated changes that led to the viewer's starting delegations, "
        "most recent first."
    )
    ballot_papers: list[BallotPaperSchema] = Field(description="Oldest first.")
    history: CityHistorySchema
    presets: list[PresetSchema] = Field(
        description="Starting states the app offers beside the usual one."
    )


# ---------------------------------------------------------------------------
# POST /delegations/validate
# ---------------------------------------------------------------------------


class ValidateRequest(BaseModel):
    viewer_delegations: ViewerDelegations
    proposed: ViewerDelegationSchema
    threshold: float = Field(default=DEFAULT_THRESHOLD, ge=0, le=1)

    model_config = {
        "json_schema_extra": {
            "examples": [
                {
                    "viewer_delegations": _EXAMPLE_DELEGATIONS[:1],
                    "proposed": {
                        "category": "bike lanes and cycling safety",
                        "delegate": "d2-061",
                    },
                }
            ]
        }
    }


class LoopWarningSchema(BaseModel):
    ballot_paper: str
    question_id: str
    title: str


class ValidateResponse(BaseModel):
    accepted: bool
    reason: str | None = Field(description="Why the delegation was rejected.")
    chain: list[str] | None = Field(
        description="If the accepted choice completes a same-category cycle, its path back to the viewer."
    )
    category: CategorySchema
    judged: bool = Field(
        description="Whether every curated question has a recorded judgment for this category. "
        "Without them the routing rule keeps the viewer's votes."
    )
    warnings: list[LoopWarningSchema] = Field(
        description="Open questions where this choice would lead back to the viewer "
        "if nobody along the way cast a ballot."
    )


# ---------------------------------------------------------------------------
# POST /judgments
# ---------------------------------------------------------------------------


class JudgmentsRequest(BaseModel):
    category: CategoryText
    allow_live: bool = Field(
        default=True, description="False requests a read-only review of recorded scores."
    )
    held: list[CategoryText] = Field(
        default_factory=list,
        max_length=MAX_VIEWER_DELEGATIONS,
        description="The viewer's other categories, so nesting between them can be judged.",
    )

    model_config = {
        "json_schema_extra": {
            "examples": [
                {
                    "category": "protecting urban wildlife",
                    "held": ["the environment and conservation"],
                }
            ]
        }
    }


class JudgmentCountsSchema(BaseModel):
    recorded: int = Field(description="Already on record.")
    fetched: int = Field(
        description="Asked of the decision model just now, and recorded."
    )
    missing: int = Field(description="Still without a judgment.")


class QuestionScoreSchema(BaseModel):
    ballot_paper: str
    question_id: str
    title: str
    probability: float | None = Field(description="Null when there is no judgment.")


class JudgmentsResponse(BaseModel):
    category: CategorySchema
    model: str
    live: bool = Field(
        description="Whether the decision model was available for this request."
    )
    judgments: JudgmentCountsSchema
    nesting: JudgmentCountsSchema
    inside: list[str] = Field(
        description="Held categories this one sits inside, by text."
    )
    contains: list[str] = Field(
        description="Held categories that sit inside this one, by text."
    )
    scores: list[QuestionScoreSchema] = Field(
        description="One per question on an open ballot paper."
    )
    limited: bool = Field(
        description="Whether the day's allowance of newly judged categories was used up, "
        "so the decision model was not asked."
    )
    failures: list[str] = Field(
        description="One message per failed request to the decision model."
    )


# ---------------------------------------------------------------------------
# POST /category-history
# ---------------------------------------------------------------------------


HistoryScope = Literal["record", "replay"]


class CategoryHistoryRequest(BaseModel):
    category: CategoryText
    scope: HistoryScope = Field(
        description="Use pre-delegation questions for advice or later closed questions for replay."
    )
    allow_live: bool = Field(
        default=False, description="Opt in to one batch of missing judgments."
    )


class HistoryMatchSchema(BaseModel):
    question_id: str
    title: str
    probability: float


class CategoryHistoryResponse(BaseModel):
    category: CategorySchema
    scope: HistoryScope
    model: str
    threshold: float
    live: bool = Field(description="Whether this server can check more history.")
    limited: bool
    judgments: JudgmentCountsSchema
    matches: list[HistoryMatchSchema]
    failures: list[str]


# ---------------------------------------------------------------------------
# POST /resolve
# ---------------------------------------------------------------------------


class ResolveRequest(BaseModel):
    viewer_proxy: PersonRef | None = Field(
        default=None, description="A chosen personal proxy for every question the viewer skips."
    )
    ballot_paper: str = Field(description="Id of a curated ballot paper.")
    viewer_delegations: ViewerDelegations = Field(default_factory=list)
    viewer_abstentions: list[Annotated[str, StringConstraints(max_length=80)]] = Field(
        default_factory=list, max_length=100,
        description="Explicitly decline representation on these issued questions. "
        "Omitting a question instead allows delegation and representative fallback.",
    )
    viewer_votes: dict[str, Choice] = Field(
        default_factory=dict,
        description="Each question id maps to one yes or no vote. A vote the viewer casts "
        "themself overrides their delegations for that question, and is the ballot used "
        "for anyone they answer for.",
    )
    threshold: float = Field(default=DEFAULT_THRESHOLD, ge=0, le=1)
    tiebreak_seed: int = Field(default=DEFAULT_TIEBREAK_SEED, ge=0, le=2**31 - 1)
    preset: PresetLiteral | None = Field(
        default=None,
        description="The starting state in use; a preset can stop someone voting on open papers.",
    )

    model_config = {
        "json_schema_extra": {
            "examples": [
                {
                    "ballot_paper": "city-advisory-2",
                    "viewer_delegations": _EXAMPLE_DELEGATIONS,
                    "viewer_votes": {"q68": ["yes"]},
                    "threshold": 0.7,
                    "tiebreak_seed": 0,
                }
            ]
        }
    }


class TallySchema(BaseModel):
    method: MethodLiteral
    winners: list[str]
    counts: dict[str, int] = Field(description="Totals for Yes and No.")
    # Preserve the empty rounds array expected by older clients.
    rounds: tuple[()] = ()
    abstentions: int
    total_ballots: int
    tiebreak_applied: bool


class ChainLengthSchema(BaseModel):
    hops: int
    votes: int


class MetricsSchema(BaseModel):
    voters: int
    representative_share: float
    delegated_share: float = Field(
        description="Share decided through a delegation chain, excluding representative fallback."
    )
    largest_share: float = Field(
        description="Share of all votes held by the heaviest resolver."
    )
    largest_resolver: str | None
    gini: float = Field(description="Gini coefficient of effective voting weight.")
    chain_lengths: list[ChainLengthSchema]
    loops: list[list[str]] = Field(
        description="Cycles reached without a direct ballot, before representative fallback."
    )


class CategoryScoreSchema(BaseModel):
    category: str = Field(description="Category id.")
    text: str
    probability: float


class ReceiptSchema(BaseModel):
    representative: str | None = Field(
        description="Original voter's district representative when fallback was attempted. "
        "The resolver and chain describe the route before fallback."
    )
    abstained: bool = Field(description="The voter explicitly declined representation.")
    proxy: str | None = Field(description="First proxy in the chain, if sent by proxy.")
    outcome: OutcomeLiteral = Field(
        description="What the routing rule decided for the viewer."
    )
    threshold: float
    scores: list[CategoryScoreSchema] = Field(
        description="The viewer's categories, in list order."
    )
    category: str | None = Field(
        description="Text of the winning category, when delegated."
    )
    set_aside: list[str] = Field(
        description="Texts of categories that cleared the threshold but gave way to a narrower one."
    )
    chain: list[str] = Field(description="Full route from the viewer, including any step back to a person already visited.")
    resolver: str
    kept_because: KeptLiteral = Field(
        description="Why the walk stopped before any fallback."
    )
    loop: list[str] | None
    choice: list[str] | None = Field(
        description="The choice cast for the viewer; null when nothing has been cast."
    )
    resolver_votes_in_days: int | None = Field(
        description="On an open paper, when someone else holds the decision and has not "
        "voted yet: days from today until they are due to. Null otherwise."
    )


class HeldVoteSchema(BaseModel):
    voter: str
    home: str | None = Field(description="The voter's district.")


class InboxSchema(BaseModel):
    votes_for_others: int = Field(
        description="Other votes awaiting or using the viewer’s ballot, including open loops through the viewer."
    )
    held: list[HeldVoteSchema]
    answered: bool = Field(
        description="Whether the viewer voted. Unanswered incoming votes fall back "
        "to each original voter's representative."
    )


class QuestionResultSchema(BaseModel):
    question_id: str
    title: str
    ballot_type: BallotTypeLiteral
    cast_so_far: int = Field(
        description="People who have cast their own ballot on the question, in or out "
        "of the jurisdiction."
    )
    delegated: TallySchema
    direct: TallySchema = Field(
        description="The same question counting only personal ballots."
    )
    representative_tally: TallySchema | None = Field(
        default=None,
        description="Closed questions only. Personal ballots plus district fallback for skips."
    )
    winner_changed: bool
    metrics: MetricsSchema
    receipt: ReceiptSchema | None = Field(
        description="Null when the viewer is not issued this ballot paper."
    )
    inbox: InboxSchema


class ResolveResponse(BaseModel):
    scenario: str
    model: str
    ballot_paper: str
    jurisdiction: str
    status: StatusLiteral = Field(
        description="A closed paper is resolved with the delegations and votes the viewer "
        "had when it closed; the request's are not used."
    )
    closes_in_days: int
    viewer_eligible: bool
    threshold: float
    tiebreak_seed: int
    unjudged_categories: list[str] = Field(
        description="Texts of the viewer's categories with no recorded judgment for some question. "
        "The viewer keeps those questions."
    )
    questions: list[QuestionResultSchema]


# ---------------------------------------------------------------------------
# GET /people/{person_id}
# ---------------------------------------------------------------------------

HowLiteral = Literal["voted", "delegated", "representative", "abstained"]


class ProfileStatsSchema(BaseModel):
    votes_issued: int = Field(description="Closed questions issued to this person.")
    voted_personally: int
    delegated: int = Field(description="Decided by a delegate or proxy.")
    representative: int = Field(description="Decided by the voter's district representative.")
    abstained: int = Field(description="Questions with no counted ballot.")
    delegation_rate: float | None = Field(
        description="Share of issued votes decided through delegation; null with none issued."
    )
    categories_handed_over: int
    delegators: int = Field(
        description="People who have handed this person at least one category."
    )
    categories_received: int = Field(description="Delegations made to this person.")
    votes_decided_for_others: int = Field(
        description="Other people's votes this person decided, over every closed question."
    )
    most_votes_held: int = Field(
        description="The most other people's votes this person held on one question."
    )
    largest_share: float = Field(
        description="The largest share of one question's votes this person decided, their own included."
    )


class ProfileDelegationSchema(BaseModel):
    category: str = Field(description="Category text.")
    delegate: str


class ProfileReceivedSchema(BaseModel):
    delegator: str
    category: str = Field(description="Category text.")


class HistoryEntrySchema(BaseModel):
    office_choice: Choice | None = Field(
        description="Separate ballot supplied in office for district fallback, if any."
    )
    votes_for_district: int = Field(
        description="Other voters represented in office, included in votes_for_others."
    )
    ballot_paper: str
    paper_title: str
    jurisdiction: str
    closed_days_ago: int
    question_id: str
    label: str
    title: str
    summary: str
    ballot_type: BallotTypeLiteral
    issued: bool = Field(
        description="Whether this person was issued the question. When false they appear "
        "only because other people's votes reached them."
    )
    how: HowLiteral
    category: str | None = Field(
        description="Text of the category the vote was sent under, when delegated."
    )
    chain: list[str] = Field(description="Delegation route before representative fallback.")
    resolver: str
    choice: list[str] | None = Field(
        description="The choice on this person's ballot; null is an abstention."
    )
    votes_for_others: int = Field(
        description="Other people's votes this person decided on the question."
    )
    share: float = Field(
        description="The share of the question's votes this person decided, their own included."
    )
    winners: list[str] = Field(description="The result with delegation.")


class PastVoteSchema(BaseModel):
    """One past question from the direct-voting years, as it went for one person."""

    paper: str = Field(description="Id of the past paper it was on.")
    jurisdiction: str
    closed_days_ago: int
    question_id: str
    kind: str
    title: str
    summary: str
    voted: bool = Field(description="Whether this person cast a ballot on it.")
    choice: Literal["yes", "no"] | None = Field(
        description="Their ballot; null when they did not vote."
    )


class DelegationChangeSchema(BaseModel):
    day: int = Field(description="Days from today; negative, as it is in the past.")
    delegator: str
    category: str = Field(description="Category text.")
    before: str | None = Field(description="Who held it before; null when newly made.")
    after: str | None = Field(description="Who holds it after; null when withdrawn.")


class ProfileResponse(BaseModel):
    representative_for: str | None = Field(description="District represented in office, if any.")
    person: PersonSchema
    stats: ProfileStatsSchema
    delegations: list[ProfileDelegationSchema] = Field(
        description="What this person has handed over. For the viewer, the delegations "
        "their account started with."
    )
    received: list[ProfileReceivedSchema]
    history: list[HistoryEntrySchema] = Field(description="Most recent first.")
    past: list[PastVoteSchema] = Field(
        description="The past questions issued to this person in the direct-voting years "
        "before delegation began, most recent first. Their record, which delegates were "
        "chosen on. For the viewer, their authored sincere ballot on every one, which "
        "recommendations rank people against; no ballots under the never-voted preset. "
        "Empty for people outside the city."
    )
    changes: list[DelegationChangeSchema] = Field(
        description="Dated changes to delegations this person made, and to delegations "
        "made to or taken from them, most recent first."
    )


# ---------------------------------------------------------------------------
# GET /city
# ---------------------------------------------------------------------------


class CityDecisionSchema(BaseModel):
    """Ballots supplied for other residents on this question, by role."""

    person: str
    delegated: int
    representative: int


class CityQuestionSchema(BaseModel):
    ballot_paper: str
    paper_title: str
    jurisdiction: str
    closed_days_ago: int
    question_id: str
    label: str
    kind: str
    title: str
    ballot_type: BallotTypeLiteral
    has_site: bool = Field(
        default=False,
        description="Whether the measure, or any of its options, is about one place.",
    )
    voters: int = Field(description="People the question was issued to.")
    cast_delegated: int = Field(
        description="Ballots that counted with delegation: voters whose resolver voted."
    )
    cast_direct: int = Field(description="Voters who cast their own ballot.")
    cast_representative: int = Field(
        description="Votes counted if every skip went to the resident's district representative."
    )
    direct_yes: int = Field(description="Yes votes from direct voters alone.")
    representative_yes: int = Field(description="Yes votes with district fallback alone.")
    liquid_yes: int = Field(description="Yes votes with delegates and district fallback.")
    delegated_count: int = Field(description="Counted votes supplied by delegates.")
    delegated_yes: int = Field(description="Yes votes supplied by delegates.")
    representative_count: int = Field(
        description="Counted votes supplied by representatives after delegation."
    )
    flipped_votes: int = Field(
        description="Votes switched between Yes and No compared with district fallback alone."
    )
    newly_cast: int = Field(
        description="Votes cast through delegation that district fallback alone left uncast."
    )
    direct_largest_share: float = Field(
        description="Largest individual share of all issued votes under direct voting alone."
    )
    representative_largest_share: float = Field(
        description="Largest individual share with direct voting and district fallback."
    )
    decisions: list[CityDecisionSchema]
    representative_share: float
    delegated_share: float = Field(
        description="Share decided through a delegation chain, excluding representative fallback."
    )
    largest_share: float
    largest_resolver: str | None
    gini: float
    winners: list[str] = Field(description="The result with delegation.")
    direct_winners: list[str] = Field(description="The result from direct votes alone.")
    representative_winners: list[str] = Field(
        description="The result with direct ballots and district fallback, without delegates."
    )
    winner_changed: bool = Field(description="Did the result differ from direct votes alone?")
    support: float | None = Field(
        description="For a yes/no question, the yes share of the ballots that counted "
        "with delegation; null otherwise or when none counted."
    )


class CityPaperSchema(BaseModel):
    id: str
    title: str
    jurisdiction: str
    closed_days_ago: int
    questions: int
    turnout_delegated: float = Field(
        description="Ballots that counted with delegation over ballots issued, across the paper."
    )
    turnout_direct: float = Field(
        description="Ballots people cast themselves over ballots issued, across the paper."
    )
    delegated_share: float
    representative_share: float
    largest_share: float = Field(description="The largest on any of its questions.")
    changed: int = Field(description="Questions whose result differed from direct votes alone.")


class CityDeciderSchema(BaseModel):
    person: str
    votes_decided: int = Field(
        description="Other people's votes this person decided, over every closed question."
    )
    questions: int = Field(description="Closed questions on which they held someone's vote.")
    largest_share: float = Field(
        description="The largest share of one question's votes they decided, their own included."
    )


class CityTotalsSchema(BaseModel):
    questions: int
    changed: int
    turnout_delegated: float
    turnout_direct: float
    delegated_share: float
    representative_share: float
    largest_share: float
    largest_resolver: str | None


class CityResponse(BaseModel):
    scenario: str
    totals: CityTotalsSchema
    papers: list[CityPaperSchema] = Field(description="Closed papers, oldest first.")
    questions: list[CityQuestionSchema] = Field(
        description="Closed questions, most recent paper first."
    )
    deciders: list[CityDeciderSchema] = Field(
        description="The people who decided the most votes for others, most first."
    )


# ---------------------------------------------------------------------------
# POST /trace
# ---------------------------------------------------------------------------

MAX_TITLE_LENGTH = 120
MAX_SUMMARY_LENGTH = 400


class TraceRequest(BaseModel):
    viewer_proxy: PersonRef | None = Field(
        default=None, description="A chosen personal proxy for every question the viewer skips."
    )
    viewer_abstained: bool = False
    viewer_vote: Choice | None = Field(
        default=None, description="The viewer's ballot on the selected open question."
    )
    preset: PresetLiteral | None = None
    question_id: str | None = Field(
        default=None,
        max_length=80,
        description="Id of a curated question to trace. Leave out to trace a draft.",
    )
    title: (
        Annotated[
            str,
            StringConstraints(
                strip_whitespace=True, min_length=3, max_length=MAX_TITLE_LENGTH
            ),
        ]
        | None
    ) = Field(default=None, description="A draft measure's title.")
    summary: (
        Annotated[
            str,
            StringConstraints(
                strip_whitespace=True, min_length=10, max_length=MAX_SUMMARY_LENGTH
            ),
        ]
        | None
    ) = Field(default=None, description="One sentence on what the draft would do.")
    jurisdiction: str | None = Field(
        default=None,
        max_length=40,
        description="Who a draft is issued to: the city or one district.",
    )
    viewer_delegations: ViewerDelegations = Field(default_factory=list)
    threshold: float = Field(default=DEFAULT_THRESHOLD, ge=0, le=1)

    @model_validator(mode="after")
    def _one_of(self) -> "TraceRequest":
        drafted = (self.title, self.summary, self.jurisdiction)
        if self.question_id is None and any(part is None for part in drafted):
            raise ValueError("Give a question_id, or a title, summary and jurisdiction")
        if self.question_id is not None and any(part is not None for part in drafted):
            raise ValueError("Give a question_id or a draft, not both")
        return self

    model_config = {
        "json_schema_extra": {
            "examples": [
                {"question_id": "q10", "viewer_delegations": _EXAMPLE_DELEGATIONS},
                {
                    "title": "Dog park at Cannery Yard",
                    "summary": "Turns two acres of the Cannery Yard into a fenced off-leash dog park.",
                    "jurisdiction": "district-2",
                    "viewer_delegations": [],
                },
            ]
        }
    }


TraceSourceLiteral = Literal["recorded", "fetched", "unavailable", "limited", "proxy"]


class TraceQuestionSchema(BaseModel):
    open: bool | None = Field(description="Whether voting is open. Null for drafts.")
    id: str | None = Field(description="Null for a draft.")
    title: str
    summary: str
    jurisdiction: str


class TraceScoreSchema(BaseModel):
    category: str = Field(description="Category id.")
    text: str
    probability: float | None = Field(description="Null when there is no judgment.")
    holders: int = Field(description="People who have handed this category to someone.")
    held_by_viewer: bool
    inside: list[str] = Field(description="Ids of broader categories it sits inside.")


class TraceCategorySchema(BaseModel):
    category: str = Field(description="Category text.")
    votes: int = Field(description="Voters whose own vote left them under this category.")


class TraceFlowSchema(BaseModel):
    category: str = Field(description="Category text the vote first left under.")
    resolver: str
    votes: int


class TraceResolverSchema(BaseModel):
    person: str
    votes: int = Field(description="Votes this person decides, their own included.")
    share: float


class TraceKeptSchema(BaseModel):
    reason: KeptLiteral
    votes: int = Field(description="Voters whose own vote stayed with them for this reason.")


class TraceViewerSchema(BaseModel):
    proxy: str | None = Field(description="First proxy in the chain, if sent by proxy.")
    outcome: OutcomeLiteral
    category: str | None
    set_aside: list[str]
    chain: list[str]
    resolver: str
    kept_because: KeptLiteral
    loop: list[str] | None
    choice: Choice | None
    abstained: bool
    representative: str | None = None
    office_voted: bool | None = None


class TraceOutcomesSchema(BaseModel):
    """One disposition per issued vote after applying the essay's fallback."""

    direct: int
    delegate: int
    representative: int
    uncast: int
    without_chain_fallback: int = Field(
        description="Counted ballots if only voters without a first delegate get fallback."
    )


class TraceTopicSchema(BaseModel):
    category: str = Field(description="Category id matching the measure's score list.")
    probability: float | None = Field(description="Null for a missing judgment.")


class TraceStepSchema(BaseModel):
    person: str
    category: str | None = Field(description="Selected topic wording, if any.")
    set_aside: list[str] = Field(description="Broader topics displaced by narrower matches.")
    topics: list[TraceTopicSchema] = Field(
        description="Delegated topics in tie-breaking order. Empty for a proxy chain."
    )


class TraceRoutingSchema(BaseModel):
    outcomes: TraceOutcomesSchema | None = Field(description="Null on drafts without ballots.")
    threshold: float
    metrics: MetricsSchema
    by_category: list[TraceCategorySchema] = Field(description="Most votes first.")
    flows: list[TraceFlowSchema] = Field(
        description="From the category a vote first left under to whoever decides it; "
        "the largest flows first."
    )
    resolvers: list[TraceResolverSchema] = Field(
        description="The people who decide the most votes, most first."
    )
    kept: list[TraceKeptSchema]
    viewer: TraceViewerSchema | None = Field(
        description="Where the viewer's own vote goes; null when it is not issued to them."
    )
    steps: list[TraceStepSchema] = Field(
        description="Each person on the viewer's path once, before representative fallback."
    )


class TraceSweepSchema(BaseModel):
    routing: TraceRoutingSchema = Field(
        description="The complete trace at this threshold using the same recorded scores."
    )
    reached_share: float = Field(description="Share of issued votes reaching a delegate who voted.")
    threshold: float
    delegated_share: float
    largest_share: float
    largest_resolver: str | None


class TraceResponse(BaseModel):
    viewer_proxy: str | None
    model: str
    question: TraceQuestionSchema
    source: TraceSourceLiteral = Field(
        description="Where the judgments came from: already recorded, asked just now, "
        "unavailable because the decision model is switched off or failed, or held back "
        "because the day's allowance of drafted measures is used up."
    )
    judged: bool = Field(
        description="Whether every pool category has a judgment. Personal proxies need none."
    )
    voters: int
    scores: list[TraceScoreSchema] = Field(
        description="Every category in use, highest probability first."
    )
    routing: TraceRoutingSchema
    sweep: list[TraceSweepSchema] = Field(
        description="The same question routed at each threshold from 0.50 to 0.95."
    )
    failures: list[str]


# ---------------------------------------------------------------------------
# POST /backtest
# ---------------------------------------------------------------------------


class BacktestRequest(BaseModel):
    before_proxy: PersonRef | None = None
    after_proxy: PersonRef | None = None
    before: ViewerDelegations = Field(
        description="The viewer's delegations as they are now."
    )
    after: ViewerDelegations = Field(
        description="The viewer's delegations with the change being considered."
    )
    viewer_direct: list[Annotated[str, StringConstraints(max_length=80)]] = Field(
        default_factory=list, max_length=100,
        description="Open questions already decided by the viewer, unaffected by this edit.",
    )
    preset: PresetLiteral | None = None
    threshold: float = Field(default=DEFAULT_THRESHOLD, ge=0, le=1)

    model_config = {
        "json_schema_extra": {
            "examples": [
                {
                    "before": _EXAMPLE_DELEGATIONS[:1],
                    "after": [
                        _EXAMPLE_DELEGATIONS[0],
                        {
                            "category": "bike lanes and cycling safety",
                            "delegate": "d1-006",
                        },
                    ],
                }
            ]
        }
    }


class BacktestRouteSchema(BaseModel):
    chain: list[str]
    kept_because: KeptLiteral
    proxy: str | None = Field(description="First proxy in the chain, if sent by proxy.")
    representative: str | None
    resolver: str = Field(description="Last person on the route before any fallback.")
    category: str | None = Field(
        description="The category the vote would have left under; null when kept."
    )
    choice: Choice | None = Field(
        description="Ballot that would count, including representative fallback."
    )
    agrees: bool | None = Field(description="Whether it matched. Null for no ballot.")


class BacktestSummarySchema(BaseModel):
    delegated: int
    representative: int
    agreed: int
    disagreed: int
    not_voted: int


class BacktestQuestionSchema(BaseModel):
    ballot_paper: str
    paper_title: str
    closed_days_ago: int
    question_id: str
    label: str
    title: str
    ballot_type: BallotTypeLiteral
    own_choice: Choice = Field(
        description="What the account's own position chooses on this question."
    )
    before: BacktestRouteSchema
    after: BacktestRouteSchema


class OpenChangeSchema(BaseModel):
    question_id: str
    before: TraceViewerSchema
    after: TraceViewerSchema


class BacktestResponse(BaseModel):
    open_changes: list[OpenChangeSchema] = Field(
        description="Open questions whose route would change given the ballots cast so far."
    )
    questions: int = Field(description="Closed questions the viewer skipped.")
    threshold: float
    unjudged_categories: list[str] = Field(
        description=(
            "Categories the viewer wrote that have no recorded judgment for some "
            "closed question. The rule fails closed on those questions, so the "
            "backtest under-counts what such a category would have covered."
        )
    )
    before: BacktestSummarySchema
    after: BacktestSummarySchema
    changed: list[BacktestQuestionSchema] = Field(
        description=(
            "The questions on which the viewer's vote would have gone somewhere "
            "else, or left under another category, most recent first."
        )
    )


# ---------------------------------------------------------------------------
# GET /city/votes/{question_id}
# ---------------------------------------------------------------------------


class CityVoteSiteSchema(BaseModel):
    option: str = Field(description="The option that would be built here.")
    name: str
    location: list[float] = Field(description="Its place in the unit square, as [x, y].")


class CityVoteResidentSchema(BaseModel):
    person: str
    how: HowLiteral
    resolver: str = Field(description="Decider, or the representative who missed the vote.")
    choice: Choice | None = Field(
        description="The ballot that counted for them; null when the resolver cast nothing."
    )
    representative_choice: Choice | None = Field(
        description="Their direct ballot or, if skipped, their representative's office ballot."
    )


class CityVoteDistrictSchema(BaseModel):
    jurisdiction: str
    voters: int = Field(description="Residents the question was issued to.")
    counted: int = Field(description="Of those, how many had a ballot count.")
    by_option: dict[str, int] = Field(description="Counted ballots for Yes and No.")


class CityVoteResponse(BaseModel):
    question_id: str
    label: str
    title: str
    ballot_type: BallotTypeLiteral
    jurisdiction: str
    closed_days_ago: int
    options: list[OptionSchema]
    winners: list[str]
    sites: list[CityVoteSiteSchema] = Field(
        description="Where the measure, or each of its options, would be built."
    )
    reach: float = Field(
        description="The distance at which a site's pull on a resident falls to about a third."
    )
    residents: list[CityVoteResidentSchema] = Field(
        description="Everyone the question was issued to."
    )
    districts: list[CityVoteDistrictSchema]


# ---------------------------------------------------------------------------
# POST /recommendations
# ---------------------------------------------------------------------------


class RecommendationsRequest(BaseModel):
    category: CategoryText | None = Field(description="A topic, or null for the whole voting record.")
    person: PersonRef | None = Field(
        default=None, description="Someone the viewer is considering, to report as well."
    )
    compare_with: PersonRef | None = Field(
        default=None, description="A second person, usually the viewer's current delegate."
    )
    include_ballots: bool = Field(
        default=False, description="Return each direct vote used for this comparison."
    )
    preset: PresetLiteral | None = None
    limit: int = Field(default=5, ge=1, le=500)

    model_config = {
        "json_schema_extra": {"examples": [{"category": "bike lanes and cycling safety"}]}
    }


class RecordSchema(BaseModel):
    topic: str
    questions: int = Field(description="Questions on this topic, or all topics for a proxy.")
    your_votes: int = Field(description="The viewer's direct ballots in that record.")


class MatchSchema(BaseModel):
    person: str
    agreed: int = Field(description="Direct matches on the viewer's ballots.")
    cast: int = Field(description="How often this person cast a ballot on those questions.")
    votes: int = Field(description="The viewer's ballots in the record.")
    delivered: int = Field(description="Matches including representative cover for skipped ballots.")
    estimate: float = Field(description="Empirical Bayes estimate of agreement after fallback.")
    clears: bool = Field(description="Strictly beats the viewer's representative before rounding.")
    rank: int | None = Field(description="Shared place by unrounded estimate, null for the representative.")
    tied: int = Field(description="Number at this rank, including this person, before limiting the list.")


class ComparisonBallotSchema(BaseModel):
    """Ballots as cast. A missing vote can mean no ballot was issued to that person."""

    question_id: str
    title: str
    summary: str
    viewer: Literal["yes", "no"]
    representative: Literal["yes", "no"] | None
    chosen: Literal["yes", "no"] | None
    comparison: Literal["yes", "no"] | None


class RecommendationsResponse(BaseModel):
    category: str | None
    record: RecordSchema | None = Field(description="Null until all questions from before delegation have been scored for this category.")
    elected: str
    representative: MatchSchema | None
    recommended: str | None = Field(description="Best candidate only if they beat the representative.")
    matches: list[MatchSchema] = Field(
        description="Best first. Empty when the viewer cast no ballot in the record."
    )
    chosen: MatchSchema | None = Field(
        description="The person asked about, wherever they rank; null when not asked, "
        "when they have no record (people outside the city) or when nobody is ranked."
    )
    chosen_rank: int | None = Field(description="Their shared place in the ranking, from 1.")
    comparison: MatchSchema | None = Field(description="The compare_with record, if available.")
    ballots: list[ComparisonBallotSchema] = Field(
        description="Direct ballots before fallback, only on questions the viewer voted on."
    )


# ---------------------------------------------------------------------------
# POST /scorecard
# ---------------------------------------------------------------------------


class ScorecardRequest(BaseModel):
    viewer_proxy: PersonRef | None = Field(
        default=None, description="A chosen personal proxy for every question the viewer skips."
    )
    delegations: ViewerDelegations = Field(description="The viewer's delegations as they are now.")
    threshold: float = Field(default=DEFAULT_THRESHOLD, ge=0, le=1)
    preset: PresetLiteral | None = None

    model_config = {
        "json_schema_extra": {"examples": [{"delegations": _EXAMPLE_DELEGATIONS}]}
    }


ArrangementLiteral = Literal["own", "representative", "proxy"]


class ScorecardOutcomeSchema(BaseModel):
    person: str = Field(description="Whose ballot counted, or the absent representative.")
    chain: list[str] = Field(description="Route from the viewer before district representative fallback.")
    choice: Choice | None = Field(description="Null when the representative also skipped.")
    agrees: bool | None = Field(description="Whether the choice matched. Null for an uncast vote.")
    via_representative: bool
    category: str | None = Field(description="Matched topic on the viewer's first handoff.")


class ScorecardReplaySchema(BaseModel):
    question_id: str
    own_choice: Choice = Field(description="The simulated viewer's preference on a skipped question.")
    outcomes: dict[ArrangementLiteral, ScorecardOutcomeSchema]


class ScorecardRowSchema(BaseModel):
    arrangement: ArrangementLiteral
    matched: int = Field(description="Closed questions where the ballot counted for the viewer chose what they would.")
    contrary: int = Field(description="Where it chose something else.")
    not_cast: int = Field(description="Where nothing was cast for the viewer.")
    via_representative: int = Field(description="Skips sent to the representative, including office absences.")
    fidelity: float | None = Field(description="Matches divided by skips, null without skips.")
    reached: int = Field(description="Issued questions where another vote reached you or yours looped back.")
    overhead: float = Field(description="Reached divided by all issued questions.")


class ScorecardCandidateSchema(BaseModel):
    person: str
    votes: int


class ScorecardElectionSchema(BaseModel):
    district: str
    candidates: list[ScorecardCandidateSchema] = Field(description="In the order drawn.")
    eligible: int
    turnout: int
    elected: str
    viewer_voted_for: str = Field(description="The candidate closest to the viewer's position.")
    office_rate: float = Field(description="The share of questions the representative votes on.")


class ScorecardResponse(BaseModel):
    questions: int = Field(description="Closed questions issued to the viewer.")
    direct: int = Field(description="Viewer’s direct ballots, held constant across arrangements.")
    skipped: int = Field(description="Questions requiring a stand-in in every arrangement.")
    threshold: float
    unjudged_categories: list[str]
    rows: list[ScorecardRowSchema] = Field(description="Own delegations, representative, proxy.")
    replay: list[ScorecardReplaySchema] = Field(description="The skipped questions behind the totals.")
    election: ScorecardElectionSchema
    representative_record: MatchSchema | None = Field(
        description="Whole-record baseline used to evaluate the proxy before delegation."
    )
    proxy: MatchSchema | None = Field(
        description="Agreement with the selected proxy or the best whole-record match. "
        "Null without a record or when no suggested proxy beats the representative."
    )
