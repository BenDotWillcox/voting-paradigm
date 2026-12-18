import type { CityQuestion } from "@/types/delegation";

type Share = "direct_largest_share" | "representative_largest_share" | "largest_share";

/** Each measure contributes one observation, even when turnout and district sizes differ. */
export function concentration(questions: CityQuestion[], key: Share) {
  if (!questions.length) return null;
  let highest = questions[0];
  let sum = 0;
  for (const question of questions) {
    sum += question[key];
    if (question[key] > highest[key]) highest = question;
  }
  return { average: sum / questions.length, peak: highest[key], highest };
}

export type PowerRole = "representative" | "delegated";
type Decision = CityQuestion["decisions"][number];
export type DecisionMaker = Decision & { measures: (Decision & { question: CityQuestion })[] };

/** The same person can vote both in office and as a chosen delegate.
 * The service already excluded each person's own ballot from these counts. */
export function decisionMakers(questions: CityQuestion[]) {
  const people = new Map<string, DecisionMaker>();
  for (const question of questions) {
    for (const decision of question.decisions) {
      const { person, representative, delegated } = decision;
      if (!representative && !delegated) continue;
      let entry = people.get(person);
      if (!entry) {
        entry = { person, representative: 0, delegated: 0, measures: [] };
        people.set(person, entry);
      }
      entry.representative += representative;
      entry.delegated += delegated;
      entry.measures.push({ ...decision, question });
    }
  }
  return people;
}

export function rankDecisions(questions: CityQuestion[]) {
  const people = decisionMakers(questions);
  const ranked = (role: PowerRole) => [...people.values()]
    .filter((entry) => entry[role] > 0)
    .sort((a, b) => b[role] - a[role] || a.person.localeCompare(b.person));
  return { representative: ranked("representative"), delegated: ranked("delegated") };
}
