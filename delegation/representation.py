"""Fill gaps after routing, without changing the chain for anyone else."""

from __future__ import annotations

from collections import Counter
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Literal

from .graph import KeepReason, QuestionResolution, VoteTrace

How = Literal["voted", "delegated", "representative", "abstained"]


@dataclass(frozen=True)
class FinalVote:
    """Who supplied the ballot, or whose absence left the voter unrepresented."""

    person: str
    choice: list[str] | None
    how: How
    representative: str | None = None
    abstained: bool = False  # intentional opt-out only


@dataclass(frozen=True)
class BallotRecord:
    """Office attendance is distinct from an officeholder's personal ballot."""

    cast: Mapping[str, list[str]]
    representatives: Mapping[str, str]
    office: Mapping[str, list[str] | None]
    abstentions: frozenset[str] = frozenset()

    def decide(self, trace: VoteTrace) -> FinalVote:
        # Opting out affects only this person's own vote. Other people's
        # chains through them can still reach a ballot or their own district.
        if trace.voter in self.abstentions:
            return FinalVote(trace.voter, None, "abstained", abstained=True)
        if trace.kept_because == KeepReason.DIRECT_VOTE:
            return FinalVote(
                trace.resolver, self.cast[trace.resolver],
                "delegated" if trace.delegated else "voted",
            )
        representative = self.representatives[trace.voter]
        choice = self.office[representative]
        return FinalVote(
            representative, choice, "representative" if choice is not None else "abstained",
            representative=representative,
        )

    def decisions(self, resolution: QuestionResolution) -> dict[str, FinalVote]:
        return {voter: self.decide(trace) for voter, trace in resolution.traces.items()}


def decision_weights(votes: Mapping[str, FinalVote]) -> Counter[str]:
    """Credit a decider only when a ballot actually counts."""
    return Counter(vote.person for vote in votes.values() if vote.choice is not None)
