import "server-only";

import { promises as fs } from "node:fs";
import path from "node:path";

import { cache } from "react";
import { z } from "zod";

/**
 * The numbers the essay quotes that no other file holds (summaries of the
 * example city, the winner's curse illustration, Geneva's turnout beside
 * the model's, the fitted belief model):
 * public/data/liquid-story/essay-numbers.json, written by
 * scripts/build_liquid_essay_numbers.py. Validated here. The resident chart checks
 * its featured resident against it.
 */
const NUMBERS_PATH = path.join(process.cwd(), "public", "data", "liquid-story", "essay-numbers.json");

const int = z.number().int();
const share = z.number().min(0).max(1);
const shares = z.array(share);
/** Who residents choose as delegates per topic, under one way of choosing. */
const chosenSchema = z.object({
  delegations: int,
  different_people_per_topic_median: int,
  different_people: int,
  frequent_voter_share: share,
  rate_median: share,
});

const numbersSchema = z.object({
  artifact_version: z.literal(1),
  generator: z.string(),
  inputs: z.record(z.string(), z.string()),
  city: z.object({
    level: z.string(),
    residents: int,
    topics: int,
    representatives: int,
    agreement_questions: int,
    scored_questions: int,
    scored_per_topic: int,
    representative: z.object({
      residents: int,
      mean: share,
      lower_quartile: share,
      median: share,
      upper_quartile: share,
      below_half: int,
      below_half_share: share,
      topic_spread_median: share,
    }),
    proxy: z.object({
      residents: int,
      without: int,
      without_representatives: int,
      without_kept: int,
      different_people: int,
      agreement_mean: share,
      representative_agreement_mean: share,
      better_on_every_topic: int,
      better_on_every_topic_share: share,
      worse_overall: int,
      worse_overall_share: share,
    }),
    one_or_many: z.object({
      residents: int,
      per_topic_better: int,
      per_topic_better_share: share,
      proxy_at_least_as_good_share: share,
      different_people_median: int,
    }),
    featured: z.object({
      resident: int,
      district: int,
      representative: int,
      representative_agreement: shares,
      representative_agreement_mean: share,
      proxy: int,
      proxy_agreement: shares,
      proxy_agreement_mean: share,
      proxy_disagreement: shares,
      proxy_disagreement_mean: share,
      proxy_better_topics: int,
      delegates: z.array(int),
      different_delegates: int,
      delegate_agreement: shares,
      delegate_agreement_mean: share,
      record: z.array(int),
      record_total: int,
    }),
    records: z.object({
      past_per_topic: int,
      past_total: int,
      median_per_topic: int,
      empty_topic_share: share,
      median_whole: int,
    }),
    rates: z.object({
      resident_median: share,
      proxy_median: share,
      delegate_median: share,
      delegate_skip_median: share,
      rare_share: share,
      frequent_share: share,
    }),
    stand_in_fidelity: z.object({
      representative_with_direct: share,
      proxy: share,
      per_topic: share,
    }),
    who_is_chosen: z.object({
      record: chosenSchema,
      perfect: chosenSchema,
    }),
    chains: z.object({
      arrangement: z.string(),
      questions: int,
      handed: int,
      first_delegate: int,
      further: int,
      found_nobody: int,
      found_nobody_at_kept_topic: int,
      found_nobody_on_loop: int,
      first_delegate_share: share,
      further_share: share,
      found_nobody_share: share,
      longest: int,
      by_steps: z.record(z.string(), int),
    }),
  }),
  winners_curse: z.object({
    candidates: int,
    imagined_agreement: share,
    one_topic: z.object({ questions: int, expected_best: z.number(), expected_best_share: share }),
    whole_record: z.object({ questions: int, expected_best: z.number(), expected_best_share: share }),
  }),
  turnout: z.object({
    votes: int,
    mean_rate: share,
    logit_sd: z.number().positive(),
    geneva_source: z.string(),
    geneva: z.object({ none: share, some: share, all: share }),
    model: z.object({ none: share, some: share, all: share }),
    geneva_by_votes: shares,
    model_by_votes: shares,
    largest_gap: share,
  }),
  beliefs: z.object({
    source: z.string(),
    topics: int,
    dimensions: int,
    items: int,
    topic_direction_first_axis_share: share,
    between_topic_item_correlation_median: share,
    between_topic_item_pairs: int,
  }),
});

export type EssayNumbers = z.infer<typeof numbersSchema>;

export const loadNumbers = cache(async (): Promise<EssayNumbers> => {
  const raw: unknown = JSON.parse(await fs.readFile(NUMBERS_PATH, "utf8"));
  return numbersSchema.parse(raw);
});
