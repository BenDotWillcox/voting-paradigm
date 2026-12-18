import type { DelegationPerson, DelegationScenario } from "@/types/delegation";

export type PersonDirectory = {
  viewer: string;
  persons: Map<string, DelegationPerson>;
  sharedNames: Set<string>;
  jurisdictions: Map<string, string>;
};

/** District distinguishes most namesakes in the simulation. For those in the
 * same district, give each a stable display-only middle initial. */
export function buildPersonDirectory(
  scenario: Pick<DelegationScenario, "viewer" | "persons" | "jurisdictions">
): PersonDirectory {
  const persons = new Map(scenario.persons.map((person) => [person.id, person]));
  const groups = new Map<string, DelegationPerson[]>();
  for (const person of scenario.persons) {
    const key = `${person.home}:${person.name}`;
    const group = groups.get(key) ?? [];
    group.push(person);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => a.id.localeCompare(b.id));
    group.forEach((person, index) => {
      const [first, ...rest] = person.name.split(" ");
      const name = [first, `${String.fromCharCode(65 + index)}.`, ...rest].join(" ");
      persons.set(person.id, { ...person, name });
    });
  }
  const names = new Set<string>();
  const sharedNames = new Set<string>();
  for (const { name } of persons.values()) {
    if (names.has(name)) sharedNames.add(name);
    names.add(name);
  }
  return {
    viewer: scenario.viewer,
    persons,
    sharedNames,
    jurisdictions: new Map(scenario.jurisdictions.map((place) => [place.id, place.name])),
  };
}

/** Plain name for rows already showing the district. */
export function personName(directory: PersonDirectory, id: string): string {
  return directory.persons.get(id)?.name ?? id;
}

/** Standalone name with district only when necessary to distinguish namesakes. */
export function personLabel(directory: PersonDirectory, id: string): string {
  const name = personName(directory, id);
  if (!directory.sharedNames.has(name)) return name;
  const district = directory.persons.get(id)?.home ? personHome(directory, id) : "outside the city";
  return `${name} (${district})`;
}

export function personHome(directory: PersonDirectory, id: string): string {
  const home = directory.persons.get(id)?.home;
  if (!home) return "Lives outside the city";
  return directory.jurisdictions.get(home) ?? home;
}

export function profileHref(directory: PersonDirectory, id: string): string {
  return `/liquid/people/${directory.persons.get(id)?.username ?? id}`;
}

/** Show name prefixes before word prefixes and partial matches. Omit the viewer. */
export function searchPeople(directory: PersonDirectory, query: string): DelegationPerson[] {
  const text = query.trim().toLowerCase();
  if (!text) return [];
  const rank = (person: DelegationPerson): number | null => {
    const name = person.name.toLowerCase();
    // People can also search for a full name without its added initial.
    if (name.startsWith(text) || name.replace(/ [a-z]\. /g, " ").startsWith(text)) return 0;
    if (name.split(" ").some((part) => part.startsWith(text))) return 1;
    return name.includes(text) ? 2 : null;
  };
  return [...directory.persons.values()]
    .filter((person) => person.id !== directory.viewer)
    .map((person) => ({ person, rank: rank(person) }))
    .filter((entry): entry is { person: DelegationPerson; rank: number } => entry.rank !== null)
    .sort((a, b) => a.rank - b.rank || a.person.name.localeCompare(b.person.name))
    .map((entry) => entry.person);
}
