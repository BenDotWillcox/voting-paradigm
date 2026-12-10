import type { ValueFormat } from "@/lib/liquid/essay/arrangements";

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
export type SweepFallback = "representative" | "none";

export interface SweepSeries {
  key: string;
  label: string;
  baseline: boolean;
  values: Record<SweepFallback, Record<SweepMeasure, Array<number | null>>>;
}

export interface SweepFamily {
  key: string;
  label: string;
  question: string;
  series: SweepSeries[];
}

