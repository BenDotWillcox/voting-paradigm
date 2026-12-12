import type { ArrangementKey, ValueFormat } from "@/lib/liquid/essay/arrangements";

/**
 * The measures and shapes the sweeps explorer (Figure 14) shares between
 * its server data builder and its client chart. Kept out of the client
 * module so the server reads real values, not client references.
 */
export const SWEEP_MEASURES = {
  lead: {
    label: "Lead",
    format: "points",
    axis: "Lead (percentage points)",
    description: "The lead is the gain in agreement on skipped questions over representative democracy with direct voting.",
  },
  fidelity: {
    label: "Stand-in fidelity",
    format: "percent",
    axis: "Stand-in fidelity",
    description: "Fidelity measures how often the ballot counted for a resident matched their preference on questions they skipped.",
  },
  overhead: {
    label: "Overhead",
    format: "percent",
    axis: "Share of questions",
    description: "Overhead measures how often someone else’s vote reached a resident or their own vote looped back to them.",
  },
  concentration: {
    label: "Concentration",
    format: "percent",
    axis: "Largest share of residents",
    description: "Concentration measures the largest share of a city’s residents whose votes one person decided on a single question.",
  },
  bundling: {
    label: "Bundling",
    format: "count",
    axis: "Different delegates",
    description: "This counts how many different people a resident chose, averaged over residents who delegated at least one topic.",
  },
} as const satisfies Record<string, { label: string; format: ValueFormat; axis: string; description: string }>;

export type SweepMeasure = keyof typeof SWEEP_MEASURES;

/**
 * The ways of choosing a stand-in the explorer switches between: the model's
 * arrangement and its lead over representative democracy with direct
 * voting. Every sweep point runs one per topic with both fallbacks; only the
 * personal-proxy ladder's points (record length, belief structure, judging)
 * run the personal proxy.
 */
export const SWEEP_ARRANGEMENTS = {
  topic: { key: "liquid_representative_fallback", lead: "4_minus_3" },
  topic_abstention: { key: "liquid_abstention_fallback", lead: "5_minus_3" },
  proxy: { key: "proxy_representative_fallback", lead: "proxy_minus_3" },
} as const satisfies Record<string, { key: ArrangementKey; lead: string }>;

export type SweepArrangement = keyof typeof SWEEP_ARRANGEMENTS;

/** Short enough for the stand-in menu on a phone. */
export function sweepArrangementLabel(arrangement: SweepArrangement): string {
  if (arrangement === "topic_abstention") return "By topic, no backup";
  return arrangement === "topic" ? "One per topic" : "Personal proxy";
}

export type SweepValues = Record<SweepMeasure, Array<number | null>>;

export interface SweepSeries {
  key: string;
  label: string;
  baseline: boolean;
  /** One entry per arrangement the family was run with. */
  values: Partial<Record<SweepArrangement, SweepValues>>;
}

export interface SweepFamily {
  key: string;
  label: string;
  question: string;
  /** The arrangements every series in the family carries, one per topic first. */
  arrangements: SweepArrangement[];
  series: SweepSeries[];
}

