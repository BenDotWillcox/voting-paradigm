import "server-only";

import { promises as fs } from "node:fs";
import path from "node:path";

import { cache } from "react";
import { z } from "zod";

/**
 * The model's published runs for the essay's figures:
 * public/data/liquid-story/model.json, written by
 * `python -m eval.delegation_model publish` from
 * eval/benchmarks/delegation_model_v1/. Read at build time and validated
 * here; figures receive only the series they draw.
 */
const MODEL_PATH = path.join(process.cwd(), "public", "data", "liquid-story", "model.json");

const series = z.array(z.number().nullable());

/** One measure summarised over cities, one value per level of the dial. */
const summarySchema = z.object({
  cities: z.array(z.number()),
  mean: series,
  mean_low: series,
  mean_high: series,
  low: series,
  high: series,
});

const measuresSchema = z.record(z.string(), summarySchema);

const pointSchema = z.object({
  point: z.string(),
  family: z.string(),
  label: z.string(),
  baseline: z.string(),
  cities: z.number(),
  own: z.object({
    arrangements: z.record(z.string(), measuresSchema),
    contrasts: z.record(z.string(), measuresSchema),
  }),
  gap: z.object({
    arrangements: z.record(z.string(), measuresSchema),
    contrasts: z.record(z.string(), measuresSchema),
  }),
});

const modelSchema = z.object({
  run_commit: z.string(),
  cities: z.number(),
  levels: z.array(z.string()),
  quoted_level: z.string(),
  main: z.object({
    arrangements: z.record(z.string(), measuresSchema),
    contrasts: z.record(z.string(), measuresSchema),
  }),
  sweeps: z.array(pointSchema),
});

export type Summary = z.infer<typeof summarySchema>;
export type ModelData = z.infer<typeof modelSchema>;
export type SweepPoint = z.infer<typeof pointSchema>;

export const loadModel = cache(async (): Promise<ModelData> => {
  const raw: unknown = JSON.parse(await fs.readFile(MODEL_PATH, "utf8"));
  return modelSchema.parse(raw);
});

/** A main-run measure, failing loudly when the published file lacks it. */
export function mainMeasure(model: ModelData, arrangement: string, measure: string): Summary {
  const summary = model.main.arrangements[arrangement]?.[measure];
  if (!summary) throw new Error(`model.json: no ${measure} for ${arrangement}`);
  return summary;
}

/** The levels where people can need a stand-in: every level but "everyone". */
export function standInLevels(model: ModelData): number[] {
  return model.levels.flatMap((level, index) => (level === "everyone" ? [] : [index]));
}

/** Values at some level indexes. */
export function pick(values: Array<number | null>, indexes: number[]): Array<number | null> {
  return indexes.map((index) => values[index] ?? null);
}

/** Turnout levels as numbers (0.1 … 0.9) for the given indexes. */
export function levelValues(model: ModelData, indexes: number[]): number[] {
  return indexes.map((index) => Number(model.levels[index]));
}
