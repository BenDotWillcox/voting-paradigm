"use server";

import type { ZodTypeAny, z } from "zod";
import { ActionResult } from "@/types/actions/action-types";
import {
  DelegationApiError,
  getCategoryHistory,
  getCategoryJudgments,
  getPersonProfile,
  getScorecard,
  recommendDelegates,
  resolveBallotPaper,
  backtestDelegations,
  getCityVote,
  getDelegationScenario,
  traceMeasure,
  validateDelegation,
} from "@/lib/delegation-api";
import {
  categoryHistoryRequestSchema,
  categoryJudgmentsRequestSchema,
  profileRequestSchema,
  recommendationsRequestSchema,
  scorecardRequestSchema,
  questionIdSchema,
  resolveBallotPaperRequestSchema,
  backtestRequestSchema,
  traceMeasureRequestSchema,
  validateDelegationRequestSchema,
} from "@/lib/validations/delegation-schemas";
import type {
  CategoryHistoryResponse,
  CategoryJudgmentsResponse,
  CityVote,
  DelegationBacktest,
  DelegationScenario,
  MeasureTrace,
  DelegateRecommendations,
  PersonProfile,
  ResolveBallotPaperResponse,
  Scorecard,
  ValidateDelegationResponse,
} from "@/types/delegation";

/**
 * The liquid democracy page keeps the viewer's delegations and votes in the
 * browser. These actions are read only: nothing is stored on this side, so
 * nothing is revalidated.
 */
async function run<Schema extends ZodTypeAny, T>(
  label: string,
  schema: Schema,
  input: unknown,
  request: (parsed: z.infer<Schema>) => Promise<T>,
  context: (parsed: z.infer<Schema>) => Record<string, unknown>
): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { isSuccess: false, message: parsed.error.issues[0]?.message ?? "Invalid request" };
  }
  try {
    const data = await request(parsed.data);
    return { isSuccess: true, message: label, data };
  } catch (error) {
    if (error instanceof DelegationApiError && error.status === 422) {
      // The service said why; its message is written to be shown.
      return { isSuccess: false, message: error.message };
    }
    console.error(`Delegation action failed (${label}):`, { ...context(parsed.data), error });
    return { isSuccess: false, message: "The delegation service is unavailable right now." };
  }
}

/**
 * Validate a delegation and report potential loops without blocking them.
 */
export async function validateDelegationAction(
  input: unknown
): Promise<ActionResult<ValidateDelegationResponse>> {
  return run(
    "Delegation checked",
    validateDelegationRequestSchema,
    input,
    validateDelegation,
    (request) => ({ held: request.viewer_delegations.length })
  );
}

/**
 * A category's judgments for the open questions. The decision model is
 * asked only when the Python service has live judgments switched on.
 */
export async function getCategoryJudgmentsAction(
  input: unknown
): Promise<ActionResult<CategoryJudgmentsResponse>> {
  return run(
    "Category judged",
    categoryJudgmentsRequestSchema,
    input,
    getCategoryJudgments,
    (request) => ({ held: request.held.length })
  );
}

/** Read history or, on request, check the next batch of missing questions. */
export async function getCategoryHistoryAction(
  input: unknown
): Promise<ActionResult<CategoryHistoryResponse>> {
  return run(
    "Category history checked",
    categoryHistoryRequestSchema,
    input,
    getCategoryHistory,
    (request) => ({ scope: request.scope })
  );
}

/** Resolve a ballot paper for the viewer's delegations and votes. */
export async function resolveBallotPaperAction(
  input: unknown
): Promise<ActionResult<ResolveBallotPaperResponse>> {
  return run(
    "Ballot paper resolved",
    resolveBallotPaperRequestSchema,
    input,
    resolveBallotPaper,
    (request) => ({
      ballotPaper: request.ballot_paper,
      held: request.viewer_delegations.length,
      votes: Object.keys(request.viewer_votes).length,
    })
  );
}

/**
 * The scenario the account app starts from. The walkthrough at /liquid is a
 * static page, so its app section loads this in the browser instead of at
 * request time.
 */
export async function getDelegationScenarioAction(): Promise<ActionResult<DelegationScenario>> {
  try {
    const data = await getDelegationScenario();
    return { isSuccess: true, message: "Scenario loaded", data };
  } catch (error) {
    console.error("Delegation action failed (scenario):", { error });
    return { isSuccess: false, message: "The delegation service is unavailable right now." };
  }
}

/** One person's profile and voting history. */
export async function getPersonProfileAction(
  input: unknown
): Promise<ActionResult<PersonProfile>> {
  return run("Profile loaded", profileRequestSchema, input, getPersonProfile, (request) => ({
    preset: request.preset,
  }));
}

/** Who agrees with the viewer most in a category, on the city's vote history. */
export async function recommendDelegatesAction(
  input: unknown
): Promise<ActionResult<DelegateRecommendations>> {
  return run("Recommendations loaded", recommendationsRequestSchema, input, recommendDelegates, (request) => ({
    preset: request.preset,
  }));
}

/** The viewer's fidelity and overhead on the closed questions, three ways. */
export async function getScorecardAction(input: unknown): Promise<ActionResult<Scorecard>> {
  return run("Scorecard loaded", scorecardRequestSchema, input, getScorecard, (request) => ({
    delegations: request.delegations.length,
    preset: request.preset,
  }));
}

/**
 * Route one question, curated or drafted, through the network as it stands
 * with the viewer's delegations, and return the scores and where votes go.
 */
export async function traceMeasureAction(input: unknown): Promise<ActionResult<MeasureTrace>> {
  return run("Measure traced", traceMeasureRequestSchema, input, traceMeasure, (request) => ({
    question: request.question_id ?? "draft",
    delegations: request.viewer_delegations.length,
  }));
}

export async function backtestDelegationsAction(
  input: unknown
): Promise<ActionResult<DelegationBacktest>> {
  return run("Past votes replayed", backtestRequestSchema, input, backtestDelegations, (request) => ({
    before: request.before.length,
    after: request.after.length,
  }));
}

/** One closed question, resident by resident, for the city map. */
export async function getCityVoteAction(input: unknown): Promise<ActionResult<CityVote>> {
  return run("Vote loaded", questionIdSchema, input, getCityVote, (question) => ({ question }));
}
