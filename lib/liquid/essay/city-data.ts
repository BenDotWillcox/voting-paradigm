import "server-only";

import { promises as fs } from "node:fs";
import path from "node:path";

import { cache } from "react";
import { z } from "zod";

/**
 * The model's example city (city 1 of the main run) for the essay's figures
 * that follow residents and votes: public/data/liquid-story/model-city.json,
 * written by scripts/build_liquid_model_city.py. Read at build time and
 * validated here; figures receive only what they draw.
 */
const CITY_PATH = path.join(process.cwd(), "public", "data", "liquid-story", "model-city.json");

const ints = z.array(z.number().int());

const arrangementSchema = z.object({
  match: ints,
  against: ints,
  overhead: ints,
  winners: z.string(),
  largest: ints,
});

const levelSchema = z.object({
  turnout_mean: z.number().nullable(),
  rate: ints,
  representatives: ints,
  past_votes: ints,
  stand_in: ints,
  direct_stand_in: ints,
  arrangements: z.record(z.string(), arrangementSchema),
  votes: z
    .object({
      casts: z.array(z.string()),
      record: z.array(ints),
      delegate: z.record(z.string(), z.array(ints)),
      estimate: z.record(
        z.string(),
        z.object({
          candidate: z.array(z.array(z.number().nullable())),
          representative: z.array(z.array(z.number().nullable())),
        })
      ),
      decider: z.record(z.string(), z.array(ints)),
      how: z.record(z.string(), z.array(z.string())),
      // Each resident's personal proxy (one person for every topic), or -1
      proxy: z.record(z.string(), ints),
      proxy_estimate: z.object({
        candidate: z.array(z.number().nullable()),
        representative: z.array(z.number().nullable()),
      }),
      // Per resident and topic, in thousandths: how often each stand-in would
      // vote as the resident would on a new question (null: no such stand-in)
      agreement: z.object({
        representative: z.array(z.array(z.number().int().nullable())),
        proxy: z.array(z.array(z.number().int().nullable())),
        delegate: z.array(z.array(z.number().int().nullable())),
      }),
    })
    .optional(),
});

const citySchema = z.object({
  position: z.number(),
  seed: z.number(),
  levels: z.array(z.string()),
  quoted_level: z.string(),
  arrangements: z.array(z.string()),
  how: z.record(z.string(), z.string()),
  topics: z.array(z.string()),
  district_names: z.array(z.string()),
  district: ints,
  candidates: z.array(ints),
  question_topic: ints,
  past_per_topic: z.number(),
  agreement_questions: z.number().int(),
  views: z.array(z.string()),
  by_level: z.record(z.string(), levelSchema),
});

export type CityData = z.infer<typeof citySchema>;
export type CityLevel = z.infer<typeof levelSchema>;

export const loadCity = cache(async (): Promise<CityData> => {
  const raw: unknown = JSON.parse(await fs.readFile(CITY_PATH, "utf8"));
  const city = citySchema.parse(raw);
  const residents = city.district.length;
  for (const [level, data] of Object.entries(city.by_level)) {
    if (data.rate.length !== residents || data.stand_in.length !== residents) {
      throw new Error(`model-city.json: level ${level} does not cover every resident`);
    }
  }
  return city;
});

/** One level of the dial, failing loudly when the file lacks it. */
export function cityLevel(city: CityData, level: string): CityLevel {
  const data = city.by_level[level];
  if (!data) throw new Error(`model-city.json: no level ${level}`);
  return data;
}

/** The topics as the essay names them. */
export const TOPIC_LABELS: Record<string, string> = {
  civil_rights_liberties: "Civil rights and liberties",
  environment_energy: "Environment and energy",
  guns_policing: "Guns and policing",
  health_care: "Health care",
  housing: "Housing",
  immigration: "Immigration",
  reproductive_rights: "Reproductive rights",
  taxes_spending: "Taxes and spending",
};

export function topicLabel(topic: string): string {
  return TOPIC_LABELS[topic] ?? topic;
}
