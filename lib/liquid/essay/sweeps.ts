import { ARRANGEMENTS, type ArrangementKey, type ValueFormat } from "@/lib/liquid/essay/arrangements";

/**
 * The measures and shapes the sweeps explorer (Figure 13) shares between
 * its server data builder and its client chart. Kept out of the client
 * module so the server reads real values, not client references.
 */
export const SWEEP_MEASURES = {
  fidelity: { label: "Stand-in fidelity", format: "percent", axis: "Stand-in fidelity" },
  lead: {
    label: "Lead over representative with direct voting",
    format: "points",
    axis: "Stand-in fidelity, liquid minus representative with direct voting",
  },
  overhead: {
    label: "Overhead",
    format: "percent",
    axis: "Share of resident-questions that come to a resident to decide",
  },
  concentration: {
    label: "Concentration",
    format: "percent",
    axis: "Largest single decider's share of the worst question's votes",
  },
  bundling: {
    label: "Bundling",
    format: "count",
    axis: "Different people a delegating resident's topics go to",
  },
} as const satisfies Record<string, { label: string; format: ValueFormat; axis: string }>;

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

/** An arrangement as every figure names it. */
export function sweepArrangementLabel(arrangement: SweepArrangement): string {
  return ARRANGEMENTS[SWEEP_ARRANGEMENTS[arrangement].key].label;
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

