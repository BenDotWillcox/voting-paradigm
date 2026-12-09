"""
Where each resident's vote ends up on each scored question.

Model card, "Arrangements" (rules shared by 4 and 5):

  - Your vote comes first. On a question you vote on, your own ballot counts,
    whoever you have delegated to.
  - Whoever votes keeps the decision. A resident who does not vote hands
    their vote to their delegate for the topic the question is routed under;
    it passes from delegate to delegate and stops at the first person who
    votes, whose ballot counts for the resident. Each person's own routing
    and delegations apply to every vote passing through them.
  - On a loop, each member decides directly: a vote that goes round a loop
    of people none of whom voted finds nobody.
  - A resident who does not vote and has no delegate for the question's
    route (they kept the topic, or the router kept the question) gets their
    representative's ballot: the start's rule.
  - A delegated vote that finds nobody who voted falls back: to the
    resident's own representative's ballot under the representative
    fallback (none if the representative is absent too), and to no ballot
    under the abstention fallback.

This is the account app's rule (`graph.resolve_question` with the people who
vote as `direct_voters`): voters keep, chains pass through non-voters, and
everyone on a loop keeps. Per question it runs v1's `resolve_with_loops` on
the delegation graph in which voters keep; the tests check it against
`graph.resolve_question`.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Final

import numpy as np

from ..comparison.arrangements import resolve_with_loops
from ..comparison.choice import KEEP
from ..comparison.population import NOT_CAST, BoolArray, IntArray, VoteArray
from .city import City
from .estimates import FALLBACK_REPRESENTATIVE, FALLBACKS

# In `decider`: no ballot was counted
NOBODY: Final = -1


@dataclass(frozen=True, eq=False)
class Resolution:
    """
    What happened to every resident's vote on every scored question.
    Arrays are indexed [resident, question].
    """

    # The ballot counted for the resident: YES, NO or NOT_CAST
    counted: VoteArray
    # Whose ballot counted, or NOBODY
    decider: IntArray
    # The resident cast their own ballot
    own: BoolArray
    # The resident did not vote and handed their vote on
    handed: BoolArray
    # A handed vote reached someone who voted
    found: BoolArray
    # A handed vote found nobody who voted, so the fallback applied
    failed: BoolArray
    # ...because it ended on a loop of people who did not vote
    loop_end: BoolArray
    # The resident did not vote and had no delegate for the question's
    # route, so their representative's ballot applied
    with_representative: BoolArray
    # Overhead: the resident's vote, passed on through people who did not
    # vote, would come back to them
    looped: BoolArray
    # Overhead: someone else's vote reached the resident, along a chain or
    # by the representative fallback
    reached: BoolArray
    # The resident is on a loop of people who did not vote
    on_loop: BoolArray
    # Loops among people who did not vote, per question
    loops: IntArray


def next_hops(delegate: IntArray, routes: IntArray) -> IntArray:
    """[person, question]: whom each person hands a vote to, or KEEP."""
    people = delegate.shape[0]
    routed = routes >= 0
    topic = np.where(routed, routes, 0)
    hop = delegate[np.arange(people)[:, None], topic]
    return np.asarray(np.where(routed, hop, KEEP), dtype=np.int64)


def resolve(
    city: City,
    delegate: IntArray,
    routes: IntArray,
    fallback: str,
    casts: BoolArray | None = None,
) -> Resolution:
    """
    Resolve every resident's vote on every scored question.

    Args:
        city: The city
        delegate: [resident, topic] each resident's delegate, or KEEP
        routes: [resident, question] the topic each question is routed
            under for each resident, or KEEP_ROUTE
        fallback: What a delegated vote nobody casts gets (FALLBACKS)
        casts: Who casts their own ballot; the city's (arrangements 2 to 5)
            by default
    """
    if fallback not in FALLBACKS:
        raise ValueError(f"fallback must be one of {FALLBACKS}")
    casts = city.casts if casts is None else casts
    sincere = city.sincere
    people, count = sincere.shape
    if delegate.shape != (people, city.topics) or routes.shape != (people, count):
        raise ValueError("delegate must be [resident, topic] and routes [resident, question]")
    hop = next_hops(delegate, routes)

    resolver = np.empty((people, count), dtype=np.int64)
    on_loop = np.empty((people, count), dtype=np.bool_)
    loops = np.empty(count, dtype=np.int64)
    for q in range(count):
        # Whoever votes keeps the decision
        delegate_of = np.where(casts[:, q], KEEP, hop[:, q])
        resolver[:, q], on_loop[:, q], loops[q] = resolve_with_loops(delegate_of)

    voters = np.arange(people, dtype=np.int64)[:, None]
    columns = np.arange(count, dtype=np.int64)[None, :]
    has_hop = hop != KEEP
    own = np.asarray(casts, dtype=np.bool_)
    handed = ~own & has_hop
    found = handed & (resolver != voters) & casts[resolver, columns]
    failed = handed & ~found
    with_representative = ~own & ~has_hop
    to_representative = with_representative | (failed & (fallback == FALLBACK_REPRESENTATIVE))

    representative = np.broadcast_to(city.representative[:, None], (people, count))
    representative_casts = casts[representative, columns]
    counted = np.where(own, sincere, NOT_CAST)
    counted = np.where(found, sincere[resolver, columns], counted)
    counted = np.where(
        to_representative & representative_casts, sincere[representative, columns], counted
    )
    decider = np.where(own, voters, NOBODY)
    decider = np.where(found, resolver, decider)
    decider = np.where(to_representative & representative_casts, representative, decider)

    # A voter's vote would come back to them: they are on a loop of people
    # who did not vote, or (having voted) the chain from their delegate
    # passes only through people who did not vote and returns to them
    safe_hop = np.where(has_hop, hop, 0)
    returns = resolver[safe_hop, columns] == voters
    looped = on_loop | (own & has_hop & returns)

    reached = np.zeros((people, count), dtype=np.bool_)
    passing = handed
    reached[hop[passing], np.broadcast_to(columns, hop.shape)[passing]] = True
    falling = to_representative & (representative != voters)
    reached[representative[falling], np.broadcast_to(columns, hop.shape)[falling]] = True

    return Resolution(
        counted=np.asarray(counted, dtype=np.int8),
        decider=np.asarray(decider, dtype=np.int64),
        own=own,
        handed=np.asarray(handed, dtype=np.bool_),
        found=np.asarray(found, dtype=np.bool_),
        failed=np.asarray(failed, dtype=np.bool_),
        loop_end=np.asarray(failed & on_loop[resolver, columns], dtype=np.bool_),
        with_representative=np.asarray(with_representative, dtype=np.bool_),
        looped=np.asarray(looped, dtype=np.bool_),
        reached=reached,
        on_loop=on_loop,
        loops=loops,
    )
