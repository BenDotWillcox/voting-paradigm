import type { DelegationQuestion, DelegationScenario } from "@/types/delegation";

/** The API carries a Yes or No vote as a list containing one option id. */
export type Choice = string[];

export function findQuestion(
  scenario: DelegationScenario,
  questionId: string
): DelegationQuestion | undefined {
  for (const paper of scenario.ballot_papers) {
    const found = paper.questions.find((question) => question.id === questionId);
    if (found) return found;
  }
  return undefined;
}

export function optionName(question: DelegationQuestion | undefined, id: string): string {
  return question?.options.find((option) => option.id === id)?.name
    ?? (id === "yes" ? "Yes" : id === "no" ? "No" : id);
}

export function choiceLabel(question: DelegationQuestion | undefined, choice: Choice): string {
  return optionName(question, choice[0] ?? "");
}

export const choiceShort = choiceLabel;

export function outcomeLabel(_question: DelegationQuestion | undefined, winners: string[]): string {
  return winners.includes("yes") ? "passed" : "did not pass";
}
