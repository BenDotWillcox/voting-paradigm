import type { z } from "zod";
import type {
  cityResponseSchema,
  categoryHistoryRequestSchema,
  categoryHistoryResponseSchema,
  categoryJudgmentsRequestSchema,
  categoryJudgmentsResponseSchema,
  categorySchema,
  presetIdSchema,
  profileRequestSchema,
  profileResponseSchema,
  recommendationsRequestSchema,
  recommendationsResponseSchema,
  resolveBallotPaperRequestSchema,
  resolveBallotPaperResponseSchema,
  scenarioResponseSchema,
  scorecardRequestSchema,
  scorecardResponseSchema,
  backtestRequestSchema,
  cityVoteResponseSchema,
  backtestResponseSchema,
  traceMeasureRequestSchema,
  traceMeasureResponseSchema,
  validateDelegationRequestSchema,
  validateDelegationResponseSchema,
  viewerDelegationSchema,
} from "@/lib/validations/delegation-schemas";

/** One category the viewer has handed to someone, in the viewer's words. */
export type ViewerDelegation = z.infer<typeof viewerDelegationSchema>;

export type DelegationCategory = z.infer<typeof categorySchema>;

export type DelegationScenario = z.infer<typeof scenarioResponseSchema>;
export type DelegationPerson = DelegationScenario["persons"][number];
export type DelegationBallotPaper = DelegationScenario["ballot_papers"][number];
export type CityHistory = DelegationScenario["history"];
/** A seeded starting state that shows one break without fixing it. */
export type PresetId = z.infer<typeof presetIdSchema>;
export type DelegationPreset = DelegationScenario["presets"][number];
export type DelegationQuestion = DelegationBallotPaper["questions"][number];

export type ValidateDelegationRequest = z.infer<typeof validateDelegationRequestSchema>;
export type ValidateDelegationResponse = z.infer<typeof validateDelegationResponseSchema>;

export type CategoryHistoryRequest = z.infer<typeof categoryHistoryRequestSchema>;
export type CategoryHistoryResponse = z.infer<typeof categoryHistoryResponseSchema>;
export type CategoryJudgmentsRequest = z.infer<typeof categoryJudgmentsRequestSchema>;
export type CategoryJudgmentsResponse = z.infer<typeof categoryJudgmentsResponseSchema>;

export type ResolveBallotPaperRequest = z.infer<typeof resolveBallotPaperRequestSchema>;
export type ResolveBallotPaperResponse = z.infer<typeof resolveBallotPaperResponseSchema>;
export type QuestionResult = ResolveBallotPaperResponse["questions"][number];
export type QuestionTally = QuestionResult["delegated"];
export type VoteReceipt = NonNullable<QuestionResult["receipt"]>;

export type ProfileRequest = z.infer<typeof profileRequestSchema>;
export type PersonProfile = z.infer<typeof profileResponseSchema>;
export type HistoryEntry = PersonProfile["history"][number];
export type PastVote = PersonProfile["past"][number];
export type DelegationChange = PersonProfile["changes"][number];

export type CityResults = z.infer<typeof cityResponseSchema>;
export type CityQuestion = CityResults["questions"][number];

export type TraceMeasureRequest = z.infer<typeof traceMeasureRequestSchema>;
export type MeasureTrace = z.infer<typeof traceMeasureResponseSchema>;

export type BacktestRequest = z.infer<typeof backtestRequestSchema>;
/** The closed votes replayed under a change to the viewer's delegations. */
export type DelegationBacktest = z.infer<typeof backtestResponseSchema>;

/** One closed question, resident by resident, for the city map. */
export type CityVote = z.infer<typeof cityVoteResponseSchema>;

export type RecommendationsRequest = z.infer<typeof recommendationsRequestSchema>;
/** The residents whose past votes in a category agree most with the viewer's. */
export type DelegateRecommendations = z.infer<typeof recommendationsResponseSchema>;
export type RecordMatch = DelegateRecommendations["matches"][number];

export type ScorecardRequest = z.infer<typeof scorecardRequestSchema>;
/** The viewer's fidelity and overhead on the closed questions, three ways. */
export type Scorecard = z.infer<typeof scorecardResponseSchema>;
export type ScorecardRow = Scorecard["rows"][number];
