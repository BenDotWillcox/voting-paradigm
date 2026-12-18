import type { VoteReceipt } from "@/types/delegation";
import type { OpenVote } from "./account-provider";

/** How close to closing a vote must be before a silent delegate is flagged. */
export const LATE_WITHIN_DAYS = 7;

export const OUTCOMES = ["you", "delegate", "representative", "abstained", "uncast"] as const;
export type VoteOutcome = (typeof OUTCOMES)[number];

/**
 * One outcome per personal question. A referral to the district office
 * doesn't guarantee a ballot, and a handoff can still end at that office.
 * Outside the district a resident may hold others' votes but has none here.
 */
export function voteOutcome(receipt: VoteReceipt | null): VoteOutcome | null {
  if (!receipt) return null;
  if (receipt.abstained) return "abstained";
  if (!receipt.choice) return "uncast";
  if (receipt.representative) return "representative";
  return receipt.outcome === "direct_vote" ? "you" : "delegate";
}

export type VoteRoute = { chain?: string[]; representative?: string | null };

/** The trace stops before district fallback. Append the officeholder for
 * display, keeping any repeated steps that explain a delegation loop. */
export function badgePath({ chain = [], representative }: VoteRoute) {
  if (!representative) return chain.length > 2 ? chain : null;
  return chain.at(-1) === representative ? chain : [...chain, representative];
}

export function outcomeCounts(entries: OpenVote[]): Record<VoteOutcome, number> {
  const counts = { you: 0, delegate: 0, representative: 0, abstained: 0, uncast: 0 };
  for (const { result } of entries) {
    const outcome = voteOutcome(result.receipt);
    if (outcome) counts[outcome]++;
  }
  return counts;
}

/** An explicit abstention settles a personal vote. Other votes can still reach you. */
export function needsViewer(entry: OpenVote, viewer: string): boolean {
  const { receipt, inbox } = entry.result;
  return inbox.votes_for_others > 0 || (!!receipt && !receipt.abstained && receipt.resolver === viewer);
}

/** A district ballot in receipt.choice doesn't mean the delegate has voted. */
export function delegateIsLate(entry: OpenVote, viewer: string): boolean {
  const receipt = entry.result.receipt;
  return (
    receipt !== null &&
    !receipt.abstained &&
    !needsViewer(entry, viewer) &&
    receipt.representative !== null &&
    entry.paper.closes_in_days <= LATE_WITHIN_DAYS
  );
}

export type BallotFilter = VoteOutcome | "all" | "attention" | "received" | "sent";

export function ballotFilter(value: string | null): BallotFilter {
  if (value === "mine") return "attention";
  if (value === "attention" || value === "received" || value === "sent") return value;
  return OUTCOMES.find((outcome) => value === outcome) ?? "all";
}

/** Identify the originating measure even after exploring a different one. */
export function ballotHref(filter: BallotFilter, at?: string | null) {
  const params = new URLSearchParams();
  if (filter !== "all") params.set("show", filter);
  if (at) params.set("at", at);
  return params.size ? "/liquid/votes?" + params.toString() : "/liquid/votes";
}

/** Keep the Hub context on a ballot or in the full tracer. Only known views
 * and numeric row indexes may be used as a return destination. */
export function hubReturnHref(from: string | null, open: string | null, at: string | null) {
  if (from === "received" || from === "network") return "/liquid/hub?view=" + from;
  if (from !== "delegates") return null;
  if (!open || !/^(proxy|[1-9]\d*)$/.test(open)) return "/liquid/hub";
  const params = new URLSearchParams({ open });
  if (at) params.set("at", at);
  return "/liquid/hub?" + params.toString();
}

/** A delegated question can fall back to the representative. Preserve
 * older links to all sent questions separately from the outcome filters. */
export function matchesFilter(entry: OpenVote, filter: BallotFilter, viewer: string): boolean {
  const { receipt, inbox } = entry.result;
  switch (filter) {
    case "all":
      return !!receipt || inbox.votes_for_others > 0;
    case "attention":
      return needsViewer(entry, viewer) && !inbox.answered;
    case "received":
      return inbox.votes_for_others > 0;
    case "sent":
      return !!receipt && !receipt.abstained && receipt.outcome === "delegated";
    default:
      return voteOutcome(receipt) === filter;
  }
}
