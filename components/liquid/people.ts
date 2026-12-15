import type { DelegationPerson, DelegationScenario } from "@/types/delegation";
import { buildCategoryGroups, type CategoryGroups } from "./categories";

/** Lookups the liquid democracy pages need, built once from the scenario. */
export type Directory = {
  viewer: string;
  persons: Map<string, DelegationPerson>;
  byUsername: Map<string, DelegationPerson>;
  sharedNames: Set<string>;
  jurisdictions: Map<string, string>;
  categoryText: Map<string, string>;
  /** Wordings of the same category, counted together. */
  groups: CategoryGroups;
  /** How many people hand each person at least one category. */
  chosenBy: Map<string, number>;
};

export function buildDirectory(scenario: DelegationScenario): Directory {
  const names = new Set<string>();
  const sharedNames = new Set<string>();
  for (const { name } of scenario.persons) {
    if (names.has(name)) sharedNames.add(name);
    names.add(name);
  }
  return {
    viewer: scenario.viewer,
    sharedNames,
    persons: new Map(scenario.persons.map((person) => [person.id, person])),
    byUsername: new Map(scenario.persons.map((person) => [person.username, person])),
    jurisdictions: new Map(scenario.jurisdictions.map((place) => [place.id, place.name])),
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

/** "You" for the viewer, otherwise the person's name. */
export function personName(directory: Directory, id: string): string {
  return directory.persons.get(id)?.name ?? id;
}

export function personHandle(directory: Directory, id: string): string {
  return `@${directory.persons.get(id)?.username ?? id}`;
}

/** Distinguish namesakes anywhere several residents appear together. */
export function personLabel(directory: Directory, id: string): string {
  const name = personName(directory, id);
  return directory.sharedNames.has(name) ? name + " " + personHandle(directory, id) : name;
}

/** The person's district, or that they live outside the city. */
export function personHome(directory: Directory, id: string): string {
  const home = directory.persons.get(id)?.home;
  if (!home) return "Lives outside the city";
  return directory.jurisdictions.get(home) ?? home;
}

export function profileHref(directory: Directory, id: string): string {
  return `/liquid/people/${directory.persons.get(id)?.username ?? id}`;
}

/** Up to two initials, for an avatar. */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

const AVATAR_TONES = [
  "bg-[var(--sky)]",
  "bg-[var(--sand)]",
  "bg-[var(--ice)]",
  "bg-[var(--lilac)]",
  "bg-[var(--sky)]/60",
  "bg-[var(--sand)]/55",
];

/** A stable avatar colour per person, so the same face is the same colour everywhere. */
export function avatarTone(id: string): string {
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

/** Categories match when they are the same after trimming, case and spacing. */
export function categoryKey(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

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

/**
 * People whose name or username matches, best matches first: a username
 * that starts with the text, then a name that does, then a word of the name,
 * then anywhere. A leading @ is ignored. The viewer is left out.
 */
export function searchPeople(directory: Directory, query: string): DelegationPerson[] {
  const text = query.trim().toLowerCase().replace(/^@/, "");
  if (!text) return [];
  const rank = (person: DelegationPerson): number | null => {
    const name = person.name.toLowerCase();
    if (person.username.startsWith(text)) return 0;
    if (name.startsWith(text)) return 1;
    if (name.split(" ").some((part) => part.startsWith(text))) return 2;
    if (name.includes(text) || person.username.includes(text)) return 3;
    return null;
  };
  return [...directory.persons.values()]
    .filter((person) => person.id !== directory.viewer)
    .map((person) => ({ person, rank: rank(person) }))
    .filter((entry): entry is { person: DelegationPerson; rank: number } => entry.rank !== null)
    .sort((a, b) => a.rank - b.rank || a.person.name.localeCompare(b.person.name))
    .map((entry) => entry.person);
}
