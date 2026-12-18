import { z } from "zod";

/**
 * Zod schemas for the liquid democracy routes (`/api/delegation`). They
 * mirror `api/schemas/delegation.py`: requests are checked before they leave
 * the server action, responses when they come back.
 */

export const MAX_VIEWER_DELEGATIONS = 12;
export const MAX_CATEGORY_LENGTH = 200;

const categoryTextSchema = z
  .string()
  .trim()
  .min(1, "Write a category first.")
  .max(MAX_CATEGORY_LENGTH, `Keep a category under ${MAX_CATEGORY_LENGTH} characters.`);

const personRefSchema = z.string().min(1, "Choose a person.").max(40);

export const viewerDelegationSchema = z.object({
  category: categoryTextSchema,
  delegate: personRefSchema,
});

const viewerDelegationsSchema = z
  .array(viewerDelegationSchema)
  .max(MAX_VIEWER_DELEGATIONS, `You can hand over at most ${MAX_VIEWER_DELEGATIONS} categories.`);

const thresholdSchema = z.number().min(0).max(1);

/** A seeded starting state that shows one break (`delegation/presets.py`). */
export const presetIdSchema = z.enum(["delegate-stops-voting", "never-voted", "loop-back"]);

/** The API wraps each Yes or No in a one-item list. */
export const choiceSchema = z.array(z.string().regex(/^(yes|no)$/)).length(1);
const ballotTypeSchema = z.literal("single_choice");
const methodSchema = z.literal("plurality");

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

export const validateDelegationRequestSchema = z.object({
  viewer_delegations: viewerDelegationsSchema,
  proposed: viewerDelegationSchema,
  threshold: thresholdSchema,
});

const historyScopeSchema = z.enum(["record", "replay"]);

export const categoryHistoryRequestSchema = z.object({
  category: categoryTextSchema,
  scope: historyScopeSchema,
  allow_live: z.boolean().default(false),
});

export const categoryJudgmentsRequestSchema = z.object({
  allow_live: z.boolean().default(false),
  category: categoryTextSchema,
  held: z.array(categoryTextSchema).max(MAX_VIEWER_DELEGATIONS),
});

export const MAX_TITLE_LENGTH = 120;
export const MAX_SUMMARY_LENGTH = 400;

/** Trace a curated question by id, or a drafted yes/no measure. */
export const traceMeasureRequestSchema = z
  .object({
    viewer_proxy: personRefSchema.nullish(),
    viewer_vote: choiceSchema.nullish(),
    viewer_abstained: z.boolean().optional(),
    preset: presetIdSchema.nullish(),
    question_id: z.string().max(80).optional(),
    title: z
      .string()
      .trim()
      .min(3, "Give the measure a title.")
      .max(MAX_TITLE_LENGTH, `Keep the title under ${MAX_TITLE_LENGTH} characters.`)
      .optional(),
    summary: z
      .string()
      .trim()
      .min(10, "Say in a sentence what the measure would do.")
      .max(MAX_SUMMARY_LENGTH, `Keep the summary under ${MAX_SUMMARY_LENGTH} characters.`)
      .optional(),
    jurisdiction: z.string().max(40).optional(),
    viewer_delegations: viewerDelegationsSchema,
    threshold: thresholdSchema,
  })
  .refine(
    (value) =>
      value.question_id !== undefined ||
      (value.title !== undefined &&
        value.summary !== undefined &&
        value.jurisdiction !== undefined),
    "Choose a measure, or write a title and a summary."
  );

export const resolveBallotPaperRequestSchema = z.object({
  viewer_proxy: personRefSchema.nullish(),
  ballot_paper: z.string().min(1).max(80),
  viewer_delegations: viewerDelegationsSchema,
  viewer_abstentions: z.array(z.string().max(80)).max(100).optional(),
  viewer_votes: z.record(z.string().max(80), choiceSchema),
  threshold: thresholdSchema,
  tiebreak_seed: z.number().int().min(0).max(2 ** 31 - 1),
  preset: presetIdSchema.nullable(),
});

// ---------------------------------------------------------------------------
// GET /scenario
// ---------------------------------------------------------------------------

export const categorySchema = z.object({
  id: z.string(),
  text: z.string(),
  in_pool: z.boolean(),
  inside: z.array(z.string()),
  // Other wordings the decision model judged to be the same thing
  same_as: z.array(z.string()).default([]),
});

const optionSchema = z.object({
  id: z.string(),
  name: z.string(),
  note: z.string().nullable(),
});

const questionSchema = z.object({
  id: z.string(),
  label: z.string(),
  kind: z.string(),
  title: z.string(),
  summary: z.string(),
  ballot_type: ballotTypeSchema,
  method: methodSchema,
  wording: z.string(),
  fiscal: z.string(),
  placed_by: z.string(),
  argument_for: z.string(),
  argument_against: z.string(),
  site: z.array(z.number()).nullable(),
  options: z.array(optionSchema),
});

const personSchema = z.object({
  id: z.string(),
  name: z.string(),
  username: z.string(),
  home: z.string().nullable(),
  residences: z.array(z.string()),
  behaviour: z.string().nullable(),
  location: z.array(z.number()).nullable(),
});

const statusSchema = z.enum(["open", "closed"]);

/** The city's direct-voting years, and how residents chose delegates from them. */
const cityHistorySchema = z.object({
  switch_day: z.number(),
  first_closed_day: z.number(),
  questions: z.number(),
  papers: z.number(),
  kept_everything: z.number(),
  choosing: z.number(),
  fewest_considered: z.number(),
  most_considered: z.number(),
  considered: z.number(),
  delegated: z.number(),
  reciprocal_pairs: z.number(),
  no_record: z.number(),
  no_improvement: z.number(),
  trusted_by: z.number(),
  delegate_turnout: z.number(),
});

export const scenarioResponseSchema = z.object({
  scenario: z.string(),
  city: z.string(),
  provisional: z.array(z.string()),
  model: z.string(),
  seed: z.number(),
  threshold: z.number(),
  viewer: z.string(),
  viewer_representative: z.string().optional(),
  live_judgments: z.boolean(),
  live_measures: z.boolean().optional().default(false),
  jurisdictions: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      // A district's part of the unit square, as [x0, y0, x1, y1]
      area: z.array(z.number()).length(4).nullable().default(null),
    })
  ),
  persons: z.array(personSchema),
  categories: z.array(categorySchema),
  delegations: z.array(
    z.object({ delegator: z.string(), category: z.string(), delegate: z.string() })
  ),
  proxies: z.record(z.string(), z.string()),
  proxies_without_record: z.record(z.string(), z.string()),
  viewer_delegations: z.array(viewerDelegationSchema),
  viewer_changes: z.array(
    z.object({
      day: z.number(),
      category: z.string(),
      before: z.string().nullable(),
      after: z.string().nullable(),
    })
  ),
  ballot_papers: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      jurisdiction: z.string(),
      closes_in_days: z.number(),
      opens_in_days: z.number(),
      status: statusSchema,
      eligible_voters: z.number(),
      questions: z.array(questionSchema),
    })
  ),
  history: cityHistorySchema,
  presets: z.array(
    z.object({
      id: presetIdSchema,
      delegations: z.array(viewerDelegationSchema),
      record: z.boolean(),
      silent: z.string().nullable(),
      silent_yours: z.number().nullable(),
      silent_others: z.number().nullable(),
      loop: z
        .object({
          ballot_paper: z.string(),
          question_id: z.string(),
          title: z.string(),
          loop: z.array(z.string()),
          categories: z.array(z.string()),
        })
        .nullable(),
    })
  ),
});

// ---------------------------------------------------------------------------
// POST /delegations/validate
// ---------------------------------------------------------------------------

export const validateDelegationResponseSchema = z.object({
  accepted: z.boolean(),
  reason: z.string().nullable(),
  chain: z.array(z.string()).nullable(),
  category: categorySchema,
  judged: z.boolean(),
  warnings: z.array(
    z.object({ ballot_paper: z.string(), question_id: z.string(), title: z.string() })
  ),
});

// ---------------------------------------------------------------------------
// POST /judgments
// ---------------------------------------------------------------------------

const judgmentCountsSchema = z.object({
  recorded: z.number(),
  fetched: z.number(),
  missing: z.number(),
});

export const categoryHistoryResponseSchema = z.object({
  category: categorySchema,
  scope: historyScopeSchema,
  model: z.string(),
  threshold: z.number(),
  live: z.boolean(),
  limited: z.boolean(),
  judgments: judgmentCountsSchema,
  matches: z.array(z.object({
    question_id: z.string(),
    title: z.string(),
    probability: z.number(),
  })),
  failures: z.array(z.string()),
});

export const categoryJudgmentsResponseSchema = z.object({
  category: categorySchema,
  model: z.string(),
  live: z.boolean(),
  judgments: judgmentCountsSchema,
  nesting: judgmentCountsSchema,
  inside: z.array(z.string()),
  contains: z.array(z.string()),
  scores: z.array(
    z.object({
      ballot_paper: z.string(),
      question_id: z.string(),
      title: z.string(),
      probability: z.number().nullable(),
    })
  ),
  limited: z.boolean(),
  failures: z.array(z.string()),
});

// ---------------------------------------------------------------------------
// POST /resolve
// ---------------------------------------------------------------------------

const tallySchema = z.object({
  method: methodSchema,
  winners: z.array(z.string()),
  counts: z.record(z.number()),
  rounds: z.tuple([]),
  abstentions: z.number(),
  total_ballots: z.number(),
  tiebreak_applied: z.boolean(),
});

const receiptSchema = z.object({
  representative: z.string().nullable(),
  abstained: z.boolean(),
  proxy: z.string().nullable(),
  outcome: z.enum([
    "direct_vote",
    "no_delegations",
    "router_unavailable",
    "none_available",
    "delegated",
  ]),
  threshold: z.number(),
  scores: z.array(
    z.object({ category: z.string(), text: z.string(), probability: z.number() })
  ),
  category: z.string().nullable(),
  set_aside: z.array(z.string()),
  chain: z.array(z.string()),
  resolver: z.string(),
  kept_because: z.enum([
    "direct_vote",
    "no_delegations",
    "router_unavailable",
    "none_available",
    "loop",
  ]),
  loop: z.array(z.string()).nullable(),
  choice: choiceSchema.nullable(),
  resolver_votes_in_days: z.number().nullable(),
});

const questionResultSchema = z.object({
  question_id: z.string(),
  title: z.string(),
  ballot_type: ballotTypeSchema,
  cast_so_far: z.number(),
  delegated: tallySchema,
  direct: tallySchema,
  representative_tally: tallySchema.nullish(),
  winner_changed: z.boolean(),
  metrics: z.object({
    voters: z.number(),
    delegated_share: z.number(),
    representative_share: z.number(),
    largest_share: z.number(),
    largest_resolver: z.string().nullable(),
    gini: z.number(),
    chain_lengths: z.array(z.object({ hops: z.number(), votes: z.number() })),
    loops: z.array(z.array(z.string())),
  }),
  receipt: receiptSchema.nullable(),
  inbox: z.object({
    votes_for_others: z.number(),
    held: z.array(z.object({ voter: z.string(), home: z.string().nullable() })),
    answered: z.boolean(),
  }),
});

export const resolveBallotPaperResponseSchema = z.object({
  scenario: z.string(),
  model: z.string(),
  ballot_paper: z.string(),
  jurisdiction: z.string(),
  status: statusSchema,
  closes_in_days: z.number(),
  viewer_eligible: z.boolean(),
  threshold: z.number(),
  tiebreak_seed: z.number(),
  unjudged_categories: z.array(z.string()),
  questions: z.array(questionResultSchema),
});

// ---------------------------------------------------------------------------
// GET /people/{person_id}
// ---------------------------------------------------------------------------

export const personIdSchema = z.string().min(1).max(40);

export const profileRequestSchema = z.object({
  person: personIdSchema,
  preset: presetIdSchema.nullable(),
});

export const profileResponseSchema = z.object({
  representative_for: z.string().nullable(),
  person: personSchema,
  stats: z.object({
    votes_issued: z.number(),
    voted_personally: z.number(),
    delegated: z.number(),
    representative: z.number(),
    abstained: z.number(),
    delegation_rate: z.number().nullable(),
    categories_handed_over: z.number(),
    delegators: z.number(),
    categories_received: z.number(),
    votes_decided_for_others: z.number(),
    most_votes_held: z.number(),
    largest_share: z.number(),
  }),
  delegations: z.array(z.object({ category: z.string(), delegate: z.string() })),
  received: z.array(z.object({ delegator: z.string(), category: z.string() })),
  history: z.array(
    z.object({
      ballot_paper: z.string(),
      paper_title: z.string(),
      jurisdiction: z.string(),
      closed_days_ago: z.number(),
      question_id: z.string(),
      label: z.string(),
      title: z.string(),
      summary: z.string(),
      ballot_type: ballotTypeSchema,
      issued: z.boolean(),
      how: z.enum(["voted", "delegated", "representative", "abstained"]),
      category: z.string().nullable(),
      chain: z.array(z.string()),
      resolver: z.string(),
      choice: choiceSchema.nullable(),
      votes_for_others: z.number(),
      votes_for_district: z.number(),
      office_choice: choiceSchema.nullable(),
      share: z.number(),
      winners: z.array(z.string()),
    })
  ),
  // Their own ballots before delegation began; empty for outsiders
  past: z.array(
    z.object({
      paper: z.string(),
      jurisdiction: z.string(),
      closed_days_ago: z.number(),
      question_id: z.string(),
      kind: z.string(),
      title: z.string(),
      summary: z.string(),
      voted: z.boolean(),
      choice: z.enum(["yes", "no"]).nullable(),
    })
  ),
  changes: z.array(
    z.object({
      day: z.number(),
      delegator: z.string(),
      category: z.string(),
      before: z.string().nullable(),
      after: z.string().nullable(),
    })
  ),
});

// ---------------------------------------------------------------------------
// GET /city
// ---------------------------------------------------------------------------

export const cityResponseSchema = z.object({
  scenario: z.string(),
  totals: z.object({
    questions: z.number(),
    changed: z.number(),
    turnout_delegated: z.number(),
    turnout_direct: z.number(),
    delegated_share: z.number(),
    representative_share: z.number(),
    largest_share: z.number(),
    largest_resolver: z.string().nullable(),
  }),
  papers: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      jurisdiction: z.string(),
      closed_days_ago: z.number(),
      questions: z.number(),
      turnout_delegated: z.number(),
      turnout_direct: z.number(),
      delegated_share: z.number(),
      representative_share: z.number(),
      largest_share: z.number(),
      changed: z.number(),
    })
  ),
  questions: z.array(
    z.object({
      // Whether the measure, or any of its options, is about one place
      has_site: z.boolean().default(false),
      ballot_paper: z.string(),
      paper_title: z.string(),
      jurisdiction: z.string(),
      closed_days_ago: z.number(),
      question_id: z.string(),
      label: z.string(),
      kind: z.string(),
      title: z.string(),
      ballot_type: ballotTypeSchema,
      voters: z.number(),
      cast_delegated: z.number(),
      cast_direct: z.number(),
      cast_representative: z.number(),
      direct_yes: z.number(),
      representative_yes: z.number(),
      liquid_yes: z.number(),
      delegated_count: z.number(),
      delegated_yes: z.number(),
      representative_count: z.number(),
      flipped_votes: z.number(),
      newly_cast: z.number(),
      direct_largest_share: z.number(),
      representative_largest_share: z.number(),
      decisions: z.array(z.object({
        person: z.string(),
        delegated: z.number(),
        representative: z.number(),
      })),
      delegated_share: z.number(),
      representative_share: z.number(),
      largest_share: z.number(),
      largest_resolver: z.string().nullable(),
      gini: z.number(),
      winners: z.array(z.string()),
      direct_winners: z.array(z.string()),
      representative_winners: z.array(z.string()),
      winner_changed: z.boolean(),
      support: z.number().nullable(),
    })
  ),
  deciders: z.array(
    z.object({
      person: z.string(),
      votes_decided: z.number(),
      questions: z.number(),
      largest_share: z.number(),
    })
  ),
});

// ---------------------------------------------------------------------------
// POST /trace
// ---------------------------------------------------------------------------

const outcomeSchema = z.enum([
  "direct_vote",
  "no_delegations",
  "router_unavailable",
  "none_available",
  "delegated",
]);
const keptSchema = z.enum([
  "direct_vote",
  "no_delegations",
  "router_unavailable",
  "none_available",
  "loop",
]);

const viewerTraceSchema = z.object({
  proxy: z.string().nullable(),
  outcome: outcomeSchema,
  category: z.string().nullable(),
  set_aside: z.array(z.string()),
  chain: z.array(z.string()),
  resolver: z.string(),
  kept_because: keptSchema,
  loop: z.array(z.string()).nullable(),
  representative: z.string().nullable(),
  office_voted: z.boolean().nullable(),
  choice: choiceSchema.nullable(),
  abstained: z.boolean(),
});

const traceRoutingSchema = z.object({
  outcomes: z.object({
    direct: z.number(),
    delegate: z.number(),
    representative: z.number(),
    uncast: z.number(),
    without_chain_fallback: z.number(),
  }).nullable(),
  threshold: z.number(),
  metrics: z.object({
    voters: z.number(),
    delegated_share: z.number(),
    representative_share: z.number(),
    largest_share: z.number(),
    largest_resolver: z.string().nullable(),
    gini: z.number(),
    chain_lengths: z.array(z.object({ hops: z.number(), votes: z.number() })),
    loops: z.array(z.array(z.string())),
  }),
  by_category: z.array(z.object({ category: z.string(), votes: z.number() })),
  flows: z.array(z.object({ category: z.string(), resolver: z.string(), votes: z.number() })),
  resolvers: z.array(z.object({ person: z.string(), votes: z.number(), share: z.number() })),
  kept: z.array(z.object({ reason: keptSchema, votes: z.number() })),
  viewer: viewerTraceSchema.nullable(),
  steps: z.array(
    z.object({
      person: z.string(),
      category: z.string().nullable(),
      set_aside: z.array(z.string()),
      topics: z.array(z.object({ category: z.string(), probability: z.number().nullable() })),
    })
  ),
});

export const traceMeasureResponseSchema = z.object({
  viewer_proxy: z.string().nullable(),
  model: z.string(),
  question: z.object({
    open: z.boolean().nullable(),
    id: z.string().nullable(),
    title: z.string(),
    summary: z.string(),
    jurisdiction: z.string(),
  }),
  source: z.enum(["recorded", "fetched", "unavailable", "limited", "proxy"]),
  judged: z.boolean(),
  voters: z.number(),
  scores: z.array(
    z.object({
      category: z.string(),
      text: z.string(),
      probability: z.number().nullable(),
      holders: z.number(),
      held_by_viewer: z.boolean(),
      inside: z.array(z.string()),
    })
  ),
  routing: traceRoutingSchema,
  sweep: z.array(
    z.object({
      routing: traceRoutingSchema,
      threshold: z.number(),
      reached_share: z.number(),
      delegated_share: z.number(),
      largest_share: z.number(),
      largest_resolver: z.string().nullable(),
    })
  ),
  failures: z.array(z.string()),
});

// ---------------------------------------------------------------------------
// POST /backtest
// ---------------------------------------------------------------------------

export const backtestRequestSchema = z.object({
  before_proxy: personRefSchema.nullish(),
  after_proxy: personRefSchema.nullish(),
  before: viewerDelegationsSchema,
  after: viewerDelegationsSchema,
  viewer_direct: z.array(z.string().max(80)).max(100).optional(),
  preset: presetIdSchema.nullish(),
  threshold: thresholdSchema,
});

const backtestRouteSchema = z.object({
  chain: z.array(z.string()),
  kept_because: keptSchema,
  representative: z.string().nullable(),
  proxy: z.string().nullable(),
  resolver: z.string(),
  category: z.string().nullable(),
  choice: choiceSchema.nullable(),
  agrees: z.boolean().nullable(),
});

const backtestSummarySchema = z.object({
  representative: z.number(),
  delegated: z.number(),
  agreed: z.number(),
  disagreed: z.number(),
  not_voted: z.number(),
});

export const backtestResponseSchema = z.object({
  open_changes: z.array(z.object({
    question_id: z.string(),
    before: viewerTraceSchema,
    after: viewerTraceSchema,
  })),
  questions: z.number(),
  threshold: z.number(),
  unjudged_categories: z.array(z.string()),
  before: backtestSummarySchema,
  after: backtestSummarySchema,
  changed: z.array(
    z.object({
      ballot_paper: z.string(),
      paper_title: z.string(),
      closed_days_ago: z.number(),
      question_id: z.string(),
      label: z.string(),
      title: z.string(),
      ballot_type: ballotTypeSchema,
      own_choice: choiceSchema,
      before: backtestRouteSchema,
      after: backtestRouteSchema,
    })
  ),
});

// ---------------------------------------------------------------------------
// GET /city/votes/{question_id}
// ---------------------------------------------------------------------------

export const questionIdSchema = z.string().min(1).max(80);

export const cityVoteResponseSchema = z.object({
  question_id: z.string(),
  label: z.string(),
  title: z.string(),
  ballot_type: ballotTypeSchema,
  jurisdiction: z.string(),
  closed_days_ago: z.number(),
  options: z.array(z.object({ id: z.string(), name: z.string() })),
  winners: z.array(z.string()),
  sites: z.array(
    z.object({ option: z.string(), name: z.string(), location: z.array(z.number()).length(2) })
  ),
  reach: z.number(),
  residents: z.array(
    z.object({
      person: z.string(),
      how: z.enum(["voted", "delegated", "representative", "abstained"]),
      resolver: z.string(),
      choice: choiceSchema.nullable(),
      representative_choice: choiceSchema.nullable(),
    })
  ),
  districts: z.array(
    z.object({
      jurisdiction: z.string(),
      voters: z.number(),
      counted: z.number(),
      by_option: z.record(z.string(), z.number()),
    })
  ),
});

// ---------------------------------------------------------------------------
// POST /recommendations
// ---------------------------------------------------------------------------

export const recommendationsRequestSchema = z.object({
  category: categoryTextSchema.nullable(),
  person: personRefSchema.nullable(),
  compare_with: personRefSchema.nullish(),
  include_ballots: z.boolean().optional(),
  preset: presetIdSchema.nullable(),
  limit: z.number().int().min(1).max(500),
});

const matchSchema = z.object({
  person: z.string(),
  agreed: z.number(),
  cast: z.number(),
  votes: z.number(),
  delivered: z.number(),
  estimate: z.number(),
  clears: z.boolean(),
  rank: z.number().int().positive().nullable(),
  tied: z.number().int().positive(),
});

const pastChoice = z.enum(["yes", "no"]);

export const recommendationsResponseSchema = z.object({
  category: z.string().nullable(),
  record: z
    .object({
      topic: z.string(),
      questions: z.number(),
      your_votes: z.number(),
    })
    .nullable(),
  elected: z.string(),
  representative: matchSchema.nullable(),
  recommended: z.string().nullable(),
  matches: z.array(matchSchema),
  chosen: matchSchema.nullable(),
  chosen_rank: z.number().nullable(),
  comparison: matchSchema.nullable(),
  ballots: z.array(z.object({
    question_id: z.string(),
    title: z.string(),
    summary: z.string(),
    viewer: pastChoice,
    representative: pastChoice.nullable(),
    chosen: pastChoice.nullable(),
    comparison: pastChoice.nullable(),
  })),
});

// ---------------------------------------------------------------------------
// POST /scorecard
// ---------------------------------------------------------------------------

export const scorecardRequestSchema = z.object({
  viewer_proxy: personRefSchema.nullish(),
  delegations: viewerDelegationsSchema,
  threshold: thresholdSchema,
  preset: presetIdSchema.nullable(),
});

const scorecardOutcomeSchema = z.object({
  person: z.string(),
  chain: z.array(z.string()).optional(),
  choice: choiceSchema.nullable(),
  agrees: z.boolean().nullable(),
  via_representative: z.boolean(),
  category: z.string().nullable(),
});

export const scorecardResponseSchema = z.object({
  representative_record: matchSchema.nullable(),
  replay: z.array(
    z.object({
      question_id: z.string(),
      own_choice: choiceSchema,
      outcomes: z.object({
        representative: scorecardOutcomeSchema,
        proxy: scorecardOutcomeSchema,
        own: scorecardOutcomeSchema,
      }),
    })
  ),
  questions: z.number(),
  direct: z.number(),
  skipped: z.number(),
  threshold: z.number(),
  unjudged_categories: z.array(z.string()),
  rows: z.array(
    z.object({
      arrangement: z.enum(["own", "representative", "proxy"]),
      matched: z.number(),
      contrary: z.number(),
      not_cast: z.number(),
      via_representative: z.number(),
      reached: z.number(),
      fidelity: z.number().nullable(),
      overhead: z.number(),
    })
  ),
  election: z.object({
    district: z.string(),
    candidates: z.array(z.object({ person: z.string(), votes: z.number() })),
    eligible: z.number(),
    turnout: z.number(),
    elected: z.string(),
    viewer_voted_for: z.string(),
    office_rate: z.number(),
  }),
  proxy: matchSchema.nullable(),
});
