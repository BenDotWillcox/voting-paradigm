import * as React from "react";

import { SweepsExplorer } from "@/components/liquid/essay/charts/sweeps-explorer";
import { EssayFigure } from "@/components/liquid/essay/essay-figure";
import { formatValue } from "@/lib/liquid/essay/arrangements";
import { ESSAY_FIGURES } from "@/lib/liquid/essay/figures";
import {
  SWEEP_ARRANGEMENTS,
  SWEEP_MEASURES,
  type SweepArrangement,
  type SweepFamily,
  type SweepMeasure,
  type SweepSeries,
  type SweepValues,
} from "@/lib/liquid/essay/sweeps";
import { levelValues, pick, standInLevels, type ModelData, type SweepPoint } from "@/lib/liquid/essay/model-data";

/** Each family as the figure names it, with the main run's value; order follows the model card. */
const FAMILIES: Array<{ key: string; label: string; main: string; question: string }> = [
  {
    key: "record_length",
    label: "Record length",
    main: "50 past questions per topic (main run)",
    question: "How long a city should run as representative democracy before delegation pays.",
  },
  {
    key: "turnout_spread",
    label: "Uneven turnout",
    main: "As uneven as Geneva, logit SD 2.81 (main run)",
    question: "How much of the gain comes from frequent voters standing in for rare ones.",
  },
  {
    key: "belief_structure",
    label: "How views hang together",
    main: "Fitted to the survey (main run)",
    question: "Whether per-topic delegation needs views that are not all on one axis.",
  },
  {
    key: "city_size",
    label: "City size",
    main: "500 residents (main run)",
    question: "Whether a larger pool of candidates helps, while each representative still serves 100.",
  },
  {
    key: "interest",
    label: "Interest-driven turnout",
    main: "None (main run)",
    question: "Whether choosing by record still works when you delegate where your own record is thinnest.",
  },
  {
    key: "router_error",
    label: "Router error",
    main: "Exact routing (main run)",
    question: "Whether the routing errors of categories in people's own words erase the gain.",
  },
  {
    key: "trust_margin",
    label: "Trust margin",
    main: "None: a delegate need only beat the representative (main run)",
    question: "How much better a stranger must look before people leave someone they know.",
  },
  {
    key: "judging",
    label: "How candidates are judged",
    main: "On the topic's record only (main run)",
    question: "What judging by general agreement gains on thin topics, against how much it re-bundles delegations.",
  },
  {
    key: "willing",
    label: "Who will serve",
    main: "Everyone (main run)",
    question: "Whether delegation still works when few residents publish their records.",
  },
];

/** Readable names for points whose stored label is technical. */
const POINT_LABELS: Record<string, string> = {
  "turnout_spread.logit_sd_1_0": "More even, logit SD 1.0",
  "turnout_spread.logit_sd_3_5": "Less even, logit SD 3.5",
  "record_length.10_per_topic": "10 per topic",
  "record_length.20_per_topic": "20 per topic",
  "record_length.100_per_topic": "100 per topic",
  "belief_structure.one_factor_matched_to_ces_0_87": "One factor, matched to the survey (0.87)",
  "belief_structure.one_strong_factor_0_95": "One strong factor (0.95)",
  "belief_structure.two_blocks_of_four": "Two blocks of four topics",
  "interest.moderate_spread_1_0": "Moderate",
  "interest.strong_spread_2_0": "Strong",
  "router_error.measured_rates_related_topic": "Measured rates, related topic",
  "router_error.measured_rates_random_topic": "Measured rates, random topic",
  "router_error.three_times_the_rates_related_topic": "Three times the rates, related topic",
  "trust_margin.5_points": "5 points",
  "trust_margin.10_points": "10 points",
  "trust_margin.each_resident_s_own_0_to_10_points": "Each resident's own, 0 to 10 points",
  "judging.also_by_other_topics": "Also by their other topics",
  "willing.a_fifth_of_residents": "A fifth of residents",
};

const ALL_ARRANGEMENTS = Object.keys(SWEEP_ARRANGEMENTS) as SweepArrangement[];

/** Whether a sweep point was run with an arrangement: its result and its lead. */
function carries(point: SweepPoint, arrangement: SweepArrangement): boolean {
  const { key, lead } = SWEEP_ARRANGEMENTS[arrangement];
  return Boolean(point.own.arrangements[key] && point.own.contrasts[lead]);
}

const SOURCE: Record<Exclude<SweepMeasure, "lead">, string> = {
  fidelity: "stand_in_fidelity",
  overhead: "overhead",
  concentration: "largest_share_worst",
  bundling: "bundling_distinct",
};

type Side = "own" | "gap";

/** "a", "a and b", "a, b and c". */
function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function read(point: SweepPoint, side: Side, arrangement: SweepArrangement, measure: SweepMeasure) {
  const { key, lead } = SWEEP_ARRANGEMENTS[arrangement];
  const summary =
    measure === "lead" ? point[side].contrasts[lead]?.stand_in_fidelity : point[side].arrangements[key]?.[SOURCE[measure]];
  if (!summary) throw new Error(`model.json: sweep ${point.point} lacks ${side} ${measure} for ${key}`);
  return summary.mean;
}

function seriesValues(
  point: SweepPoint,
  indexes: number[],
  baseline: boolean,
  arrangements: SweepArrangement[]
): SweepSeries["values"] {
  const out: SweepSeries["values"] = {};
  for (const arrangement of arrangements) {
    const values = {} as SweepValues;
    for (const measure of Object.keys(SWEEP_MEASURES) as SweepMeasure[]) {
      const own = read(point, "own", arrangement, measure);
      // The baseline ran on the same cities: its mean is the point's mean
      // less the city-by-city change.
      const gap = baseline ? read(point, "gap", arrangement, measure) : null;
      const series = gap
        ? own.map((value, index) => {
            const change = gap[index];
            return value === null || change === null ? null : value - change;
          })
        : own;
      values[measure] = pick(series, indexes);
    }
    out[arrangement] = values;
  }
  return out;
}

/** Figure 13: every sweep point across the dial. */
export function SweepsFigure({ model, number }: { model: ModelData; number: number }) {
  const indexes = standInLevels(model);
  const levels = levelValues(model, indexes);
  const quoted = model.levels.indexOf(model.quoted_level);
  const byKey = new Map(model.sweeps.map((point) => [point.point, point]));

  const families: SweepFamily[] = FAMILIES.map((family) => {
    const points = model.sweeps.filter((point) => point.family === family.key);
    if (points.length === 0) throw new Error(`model.json: no sweep points for ${family.key}`);
    // Points share a baseline within a family; most compare with the main
    // run, and two belief-structure points with the one-factor point.
    const mainBased = points.find((point) => point.baseline === "main");
    if (!mainBased) throw new Error(`model.json: ${family.key} has no point paired with the main run`);
    // One per topic runs everywhere; the personal proxy only where every
    // point of the family carries it.
    const arrangements = ALL_ARRANGEMENTS.filter((arrangement) => points.every((point) => carries(point, arrangement)));
    if (!arrangements.includes("topic") || !arrangements.includes("topic_abstention")) {
      throw new Error(`model.json: ${family.key} lacks one per topic`);
    }
    const series: SweepSeries[] = [
      {
        key: "main",
        label: family.main,
        baseline: true,
        values: seriesValues(mainBased, indexes, true, arrangements),
      },
      ...points.map((point) => {
        if (point.baseline !== "main" && !byKey.has(point.baseline)) {
          throw new Error(`model.json: ${point.point} compares with a missing point`);
        }
        return {
          key: point.point,
          label: POINT_LABELS[point.point] ?? point.label,
          baseline: false,
          values: seriesValues(point, indexes, false, arrangements),
        };
      }),
    ];
    return { key: family.key, label: family.label, question: family.question, arrangements, series };
  });

  const at = (values: Array<number | null>, format: "percent" | "points" | "count") => {
    const value = values[indexes.indexOf(quoted)];
    return value === null || value === undefined ? "—" : formatValue(value, format);
  };
  const cities = model.sweeps[0].cities;
  const proxyFamilies = joinList(
    families.filter((family) => family.arrangements.includes("proxy")).map((family) => family.label.toLowerCase())
  );
  return (
    <EssayFigure
      number={number}
      caption={
        <>
          {ESSAY_FIGURES["sweeps-explorer"].caption} Each sweep point changes one assumption and runs on the same{" "}
          {cities} cities; the ink line is the main run on those cities. Every point was run with one stand-in
          per topic, with and without the representative&apos;s ballot as the fallback; the personal proxy was run
          only for {proxyFamilies}. The belief-structure points other than the one-factor match were run against
          that point rather than the main run, and the same cities make them comparable here. The data table
          gives every point at {Math.round(Number(model.quoted_level) * 100)}% turnout for one per topic with the
          representative&apos;s ballot as the fallback, and the personal proxy&apos;s lead where it was run.
        </>
      }
      table={{
        caption: `Every sweep point at ${Math.round(Number(model.quoted_level) * 100)}% turnout, representative fallback`,
        columns: [
          { key: "family", label: "Assumption" },
          { key: "point", label: "Value" },
          { key: "fidelity", label: "Stand-in fidelity", numeric: true },
          { key: "lead", label: "Lead over 3", numeric: true },
          { key: "proxyLead", label: "Personal proxy's lead over 3", numeric: true },
          { key: "overhead", label: "Overhead", numeric: true },
          { key: "concentration", label: "Worst-question share", numeric: true },
          { key: "bundling", label: "Different delegates", numeric: true },
        ],
        rows: families.flatMap((family) =>
          family.series.map((series) => {
            const values = series.values.topic;
            if (!values) throw new Error(`Sweep series ${series.key} lacks one per topic`);
            const proxy = series.values.proxy;
            return {
              family: family.label,
              point: series.label,
              fidelity: at(values.fidelity, "percent"),
              lead: at(values.lead, "points"),
              proxyLead: proxy ? at(proxy.lead, "points") : "—",
              overhead: at(values.overhead, "percent"),
              concentration: at(values.concentration, "percent"),
              bundling: at(values.bundling, "count"),
            };
          })
        ),
      }}
    >
      <SweepsExplorer families={families} levels={levels} />
    </EssayFigure>
  );
}
