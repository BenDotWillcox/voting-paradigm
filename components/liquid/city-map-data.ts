import type { CityQuestion, CityVote } from "@/types/delegation";

export type Resident = CityVote["residents"][number];
export type Mode = "changes" | "votes" | "who";
type Decision = CityQuestion["decisions"][number];
export type Holdings = Map<string, Decision>;

/** Compare to the direct + representative ballot for that same voter. */
export function mapGroup(voter: Resident, mode: Mode) {
  const before = voter.representative_choice?.[0];
  const after = voter.choice?.[0];
  if (mode === "changes") {
    if (before === after) return "same";
    if (!before) return "new";
  }
  if (!after) return "uncast";
  if (mode === "who") return voter.how === "abstained" ? "uncast" : voter.how;
  return after === "yes" ? "yes" : "no";
}

/** A representative can also be a delegate. Credit the role used on each
 * counted vote, excluding their own, even when it fell back to their office. */
export function mapHoldings(voters: Resident[]): Holdings {
  const byPerson: Holdings = new Map();
  for (const { person, resolver, choice, how } of voters) {
    if (person === resolver || !choice?.length || (how !== "delegated" && how !== "representative")) continue;
    const entry = byPerson.get(resolver) ?? { person: resolver, delegated: 0, representative: 0 };
    entry[how]++;
    byPerson.set(resolver, entry);
  }
  return byPerson;
}
