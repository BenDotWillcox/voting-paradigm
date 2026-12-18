import type { DelegationScenario } from "@/types/delegation";
import { buildCategoryGroups, type CategoryGroups } from "./categories";
import { buildPersonDirectory, type PersonDirectory } from "./person-names";

export { personHome, personLabel, personName, profileHref, searchPeople } from "./person-names";

/** Lookups the liquid democracy pages need, built once from the scenario. */
export type Directory = PersonDirectory & {
  categoryText: Map<string, string>;
  /** Wordings of the same category, counted together. */
  groups: CategoryGroups;
  /** How many people hand each person at least one category. */
  chosenBy: Map<string, number>;
};

export function buildDirectory(scenario: DelegationScenario): Directory {
  return {
    ...buildPersonDirectory(scenario),
    categoryText: new Map(scenario.categories.map((category) => [category.id, category.text])),
    groups: buildCategoryGroups(scenario),
    chosenBy: countChosenBy(scenario),
  };
}

function countChosenBy(scenario: DelegationScenario): Map<string, number> {
  const from = new Map<string, Set<string>>();
  for (const { delegator, delegate } of scenario.delegations) {
    from.set(delegate, (from.get(delegate) ?? new Set<string>()).add(delegator));
  }
  return new Map([...from.entries()].map(([person, people]) => [person, people.size]));
}

/** Up to two initials, for an avatar. */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export { categoryKey } from "./categories";

export function percent(share: number, digits = 0): string {
  return `${(share * 100).toFixed(digits)}%`;
}

/** A span of days as people say it: "3 days", "5 weeks", "11 months", "4 years". */
export function span(days: number): string {
  if (days === 1) return "1 day";
  if (days < 14) return `${days} days`;
  if (days < 60) return `${Math.round(days / 7)} weeks`;
  if (days < 548) return `${Math.round(days / 30)} months`;
  // The direct-voting years before delegation reach back further
  return `${Math.round(days / 365)} years`;
}

/** "Closes in 3 days" or "Closed 2 months ago", from a paper's day offset. */
export function closing(closesInDays: number): string {
  return closesInDays > 0 ? `Closes in ${span(closesInDays)}` : `Closed ${span(-closesInDays)} ago`;
}

export function ago(days: number): string {
  return `${span(days)} ago`;
}
