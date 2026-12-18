"""
Delegations may form cycles, including two people choosing each other for
the same category. A cycle in the network only matters when the question
activates its links and nobody on it votes. A direct ballot always stops
the walk first.

The graph records where each walk stops. For an unanswered loop that is
the entry point, with the cycle recorded separately. BallotRecord applies
fallback for the original voter, including anyone upstream of the loop.
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Iterable, Mapping, Set
from dataclasses import dataclass
from enum import Enum

from .routing import DEFAULT_THRESHOLD, RouteOutcome, RoutingDecision, route
from .types import (
    Category,
    CategoryId,
    Delegation,
    InvalidNetworkError,
    Judgments,
    Network,
    PersonId,
    QuestionId,
    validate_probability,
)

# ---------------------------------------------------------------------------
# Layer 1: checks when a delegation is created
# ---------------------------------------------------------------------------


def closing_chain(
    network: Network,
    delegator: PersonId,
    category: CategoryId,
    delegate: PersonId,
) -> tuple[PersonId, ...] | None:
    """
    Find the loop a new delegation would close, if any.

    Follows delegations of the identical category from the proposed delegate.
    Each person has at most one delegate per category, so this is one walk.

    Returns:
        The chain from the delegator back to the delegator, or None when the
        walk ends without reaching them.
    """
    chain = [delegator]
    walked: set[PersonId] = set()
    current: PersonId | None = delegate
    while current is not None:
        if current == delegator:
            return tuple(chain) + (delegator,)
        if current in walked:
            # An existing loop that does not pass through the delegator.
            return None
        walked.add(current)
        chain.append(current)
        current = network.delegate_for(current, category)
    return None


def add_delegation(
    network: Network,
    delegator: PersonId,
    category: Category,
    delegate: PersonId,
) -> Network:
    """
    Return the network with one more delegation, appended to the delegator's
    category list.

    The category is registered if nobody has used it before.

    Raises:
        InvalidNetworkError: If a person is unknown, the delegator names
            themself, or they already delegate this category
    """
    for person in (delegator, delegate):
        if person not in network.persons:
            raise InvalidNetworkError(f"Unknown person {person!r}")
    if delegator == delegate:
        raise InvalidNetworkError(f"{delegator!r} cannot delegate to themself")
    if network.delegate_for(delegator, category.id) is not None:
        raise InvalidNetworkError(
            f"{delegator!r} already delegates category {category.id!r}"
        )

    categories = dict(network.categories)
    categories.setdefault(category.id, category)
    return Network(
        persons=network.persons,
        categories=categories,
        delegations=network.delegations
        + (Delegation(delegator, category.id, delegate),),
        nesting=network.nesting,
    )


def remove_delegation(
    network: Network, delegator: PersonId, category: CategoryId
) -> Network:
    """
    Return the network without the delegator's delegation of a category.

    Raises:
        InvalidNetworkError: If there is no such delegation
    """
    if network.delegate_for(delegator, category) is None:
        raise InvalidNetworkError(
            f"{delegator!r} does not delegate category {category!r}"
        )
    return Network(
        persons=network.persons,
        categories=network.categories,
        delegations=tuple(
            delegation
            for delegation in network.delegations
            if (delegation.delegator, delegation.category) != (delegator, category)
        ),
        nesting=network.nesting,
    )


# ---------------------------------------------------------------------------
# Layer 2: resolving one question
# ---------------------------------------------------------------------------


class KeepReason(Enum):
    """Why a resolver holds a decision and does not pass it on."""

    DIRECT_VOTE = "direct_vote"
    NO_DELEGATIONS = "no_delegations"
    ROUTER_UNAVAILABLE = "router_unavailable"
    NONE_AVAILABLE = "none_available"
    # The walk returned to someone it already visited without finding a ballot.
    LOOP = "loop"


_KEEP_REASONS: dict[RouteOutcome, KeepReason] = {
    RouteOutcome.DIRECT_VOTE: KeepReason.DIRECT_VOTE,
    RouteOutcome.NO_DELEGATIONS: KeepReason.NO_DELEGATIONS,
    RouteOutcome.ROUTER_UNAVAILABLE: KeepReason.ROUTER_UNAVAILABLE,
    RouteOutcome.NONE_AVAILABLE: KeepReason.NONE_AVAILABLE,
}


@dataclass(frozen=True)
class VoteTrace:
    """Where one voter's vote on one question ended up, and how."""

    voter: PersonId
    # From the voter to the resolver, both included
    chain: tuple[PersonId, ...]
    resolver: PersonId
    kept_because: KeepReason
    # The loop the resolver is on, when the chain reached one
    loop: tuple[PersonId, ...] | None = None

    @property
    def path(self) -> tuple[PersonId, ...]:
        """Full walk for the voter, including the step that closes a loop."""
        if not self.loop:
            return self.chain
        # Loops are stored in canonical order. Resume just after this
        # voter's entry point, and finish when that person repeats.
        start = self.loop.index(self.resolver) + 1
        return self.chain + self.loop[start:] + self.loop[:start]

    @property
    def hops(self) -> int:
        """Number of steps in the walk, without expanding a shared cycle."""
        return len(self.chain) - 1 + len(self.loop or ())

    @property
    def delegated(self) -> bool:
        """Whether someone other than the voter resolves this vote."""
        return self.resolver != self.voter


@dataclass(frozen=True)
class QuestionResolution:
    """Every voter's resolver for one question, with the audit trail."""

    question: QuestionId
    threshold: float
    # One trace per voter, keyed by voter id, in sorted order
    traces: Mapping[PersonId, VoteTrace]
    # The routing decision of every person the resolution consulted
    decisions: Mapping[PersonId, RoutingDecision]
    # Each loop found, once, starting from its smallest person id
    loops: tuple[tuple[PersonId, ...], ...]

    @property
    def voters(self) -> tuple[PersonId, ...]:
        """The voters whose votes were resolved, in sorted order."""
        return tuple(self.traces)

    def resolver_of(self, voter: PersonId) -> PersonId:
        """The person whose ballot is used for this voter."""
        return self.traces[voter].resolver

    def weights(self) -> dict[PersonId, int]:
        """How many voters each resolver answers for, keyed in sorted order."""
        counts = Counter(trace.resolver for trace in self.traces.values())
        return {person: counts[person] for person in sorted(counts)}


def _canonical_loop(members: list[PersonId]) -> tuple[PersonId, ...]:
    """Rotate a loop so it starts from its smallest id, keeping direction."""
    start = members.index(min(members))
    return tuple(members[start:] + members[:start])


def resolve_question(
    network: Network,
    question: QuestionId,
    voters: Iterable[PersonId],
    judgments: Judgments,
    *,
    threshold: float = DEFAULT_THRESHOLD,
    direct_voters: Set[PersonId] = frozenset(),
    proxies: Mapping[PersonId, PersonId] | None = None,
) -> QuestionResolution:
    """
    Find the resolver of every voter's vote on one question.

    Follow the active links until the first direct ballot or a dead end.
    If a person repeats, record an unanswered loop. The resolver for that
    walk is the loop entry, which does not supply a ballot.

    The result does not depend on the order the voters are given in.

    Args:
        network: The delegation network
        question: The question being resolved
        voters: The persons who originate a vote on this question
        judgments: Probabilities per (question, category)
        threshold: The routing threshold
        direct_voters: Persons who cast their own vote on this question.
            They keep the decision whatever they have delegated.
        proxies: In the personal proxy arrangement, each holder follows
            their one proxy for every question. None selects topic routing.

    Raises:
        InvalidNetworkError: If a voter is not in the network
        InvalidJudgmentError: If the threshold or a judgment is not a
            probability
    """
    if proxies is not None:
        validate_probability(threshold, "Threshold")
        for person, proxy in proxies.items():
            if person not in network.persons or proxy not in network.persons or proxy == person:
                raise InvalidNetworkError(f"Invalid personal proxy {person!r} -> {proxy!r}")

    voter_ids = sorted(set(voters))
    for voter in voter_ids:
        if voter not in network.persons:
            raise InvalidNetworkError(f"Unknown voter {voter!r}")

    decisions: dict[PersonId, RoutingDecision] = {}

    def next_hop(person: PersonId) -> PersonId | None:
        decision = decisions.get(person)
        if decision is None:
            if proxies is None or person in direct_voters:
                decision = route(
                    network, person, question, judgments, threshold=threshold,
                    direct_vote=person in direct_voters,
                )
            else:
                proxy = proxies.get(person)
                decision = RoutingDecision(
                    person, question,
                    RouteOutcome.DELEGATED if proxy is not None else RouteOutcome.NO_DELEGATIONS,
                    threshold, delegate=proxy,
                )
            decisions[person] = decision
        return decision.delegate

    resolver: dict[PersonId, PersonId] = {}
    loop_of: dict[PersonId, tuple[PersonId, ...]] = {}

    for start in voter_ids:
        path: list[PersonId] = []
        position: dict[PersonId, int] = {}
        current = start
        while True:
            if current in resolver:
                end = resolver[current]
                break
            if current in position:
                # Each walk stops at its own entry point to the unanswered cycle.
                loop = _canonical_loop(path[position[current] :])
                for member in loop:
                    resolver[member] = member
                    loop_of[member] = loop
                del path[position[current] :]
                end = current
                break
            hop = next_hop(current)
            if hop is None:
                resolver[current] = current
                end = current
                break
            position[current] = len(path)
            path.append(current)
            current = hop
        for person in path:
            resolver[person] = end

    traces: dict[PersonId, VoteTrace] = {}
    for voter in voter_ids:
        end = resolver[voter]
        chain = [voter]
        while chain[-1] != end:
            hop = next_hop(chain[-1])
            if hop is None:
                raise AssertionError("A chain ended before reaching its resolver")
            chain.append(hop)
        loop_reached = loop_of.get(end)
        traces[voter] = VoteTrace(
            voter=voter,
            chain=tuple(chain),
            resolver=end,
            kept_because=(
                KeepReason.LOOP
                if loop_reached is not None
                else _KEEP_REASONS[decisions[end].outcome]
            ),
            loop=loop_reached,
        )

    return QuestionResolution(
        question=question,
        threshold=threshold,
        traces=traces,
        decisions={person: decisions[person] for person in sorted(decisions)},
        loops=tuple(sorted(set(loop_of.values()))),
    )


def loop_warnings(
    network: Network,
    delegator: PersonId,
    category: CategoryId,
    questions: Iterable[QuestionId],
    judgments: Judgments,
    *,
    threshold: float = DEFAULT_THRESHOLD,
) -> tuple[QuestionId, ...]:
    """
    Reference questions on which a delegation would come back to its author.

    Differently worded categories can both match the same question, which
    cannot be known from the text alone. This tries the delegator's
    delegation of `category` against reference questions and reports those
    where the vote is routed through that category and returns to the
    delegator. Such a delegation is allowed; on a real question the loop
    rule in resolve_question applies.

    Raises:
        InvalidNetworkError: If the delegator does not delegate the category
    """
    if network.delegate_for(delegator, category) is None:
        raise InvalidNetworkError(
            f"{delegator!r} does not delegate category {category!r}"
        )

    warned: list[QuestionId] = []
    for question in questions:
        resolution = resolve_question(
            network, question, [delegator], judgments, threshold=threshold
        )
        trace = resolution.traces[delegator]
        on_loop = trace.loop is not None and trace.resolver == delegator
        if on_loop and resolution.decisions[delegator].category == category:
            warned.append(question)
    return tuple(warned)
