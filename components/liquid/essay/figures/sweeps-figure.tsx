import * as React from "react";

import { SweepsExplorer } from "@/components/liquid/essay/charts/sweeps-explorer";
import { EssayFigure } from "@/components/liquid/essay/essay-figure";
import { formatLevel, formatValue } from "@/lib/liquid/essay/arrangements";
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
    main: "50 per topic",
    question: "Vary the number of past questions per topic available to help residents choose.",
  },
  {
    key: "turnout_spread",
    label: "Uneven turnout",
    main: "Geneva pattern",
    question: "Keep average turnout fixed and change how much voting rates differ across residents.",
  },
  {
    key: "belief_structure",
    label: "How views align",
    main: "Survey fit",
    question: "Compare the survey fit with three synthetic populations whose views line up in different ways.",
  },
  {
    key: "city_size",
    label: "City size",
    main: "500 residents",
    question: "Change the number of residents while keeping 100 per district.",
  },
  {
    key: "interest",
    label: "Topic interest",
    main: "No effect",
    question: "Make residents more likely to vote on the topics they care about most.",
  },
  {
    key: "router_error",
    label: "Router error",
    main: "Exact routing",
    question: "Change how often the router makes a mistake and where a misdirected vote goes.",
  },
  {
    key: "trust_margin",
    label: "Trust margin",
    main: "No margin",
    question: "Require a candidate to beat the representative’s estimated agreement by a minimum margin.",
  },
  {
    key: "judging",
    label: "Judging candidates",
    main: "This topic only",
    question: "Let residents use evidence from other topics when choosing a delegate for one topic.",
  },
  {
    key: "willing",
    label: "Who will serve",
    main: "Everyone",
    question: "Limit the pool of delegates to residents willing to publish their voting records.",
  },
];

/** Readable names for points whose stored label is technical. */
const POINT_LABELS: Record<string, string> = {
  "turnout_spread.logit_sd_1_0": "More even",
  "turnout_spread.logit_sd_3_5": "Less even",
  "record_length.10_per_topic": "10 per topic",
  "record_length.20_per_topic": "20 per topic",
  "record_length.100_per_topic": "100 per topic",
  "belief_structure.one_factor_matched_to_ces_0_87": "One axis (0.87)",
  "belief_structure.one_strong_factor_0_95": "Stronger axis (0.95)",
  "belief_structure.two_blocks_of_four": "Two blocks of four topics",
  "interest.moderate_spread_1_0": "Moderate",
  "interest.strong_spread_2_0": "Strong",
  "router_error.measured_rates_related_topic": "Measured · related topic",
  "router_error.measured_rates_random_topic": "Measured · random topic",
  "router_error.three_times_the_rates_related_topic": "Triple · related topic",
  "trust_margin.5_points": "5 points",
  "trust_margin.10_points": "10 points",
  "trust_margin.each_resident_s_own_0_to_10_points": "0–10 points per resident",
  "judging.also_by_other_topics": "Include other topics",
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

/** Figure 14: every sweep point across the dial. */
export function SweepsFigure({ model, number }: { model: ModelData; number: number }) {
  const indexes = standInLevels(model);
  const levels = levelValues(model, indexes);
  const initial = Number(model.quoted_level);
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
        label: `${family.main} (main)`,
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
    const value = values[levels.indexOf(initial)];
    return value === null || value === undefined ? "—" : formatValue(value, format);
  };
  const cities = model.sweeps[0].cities;
  const proxyFamilies = joinList(
    families.filter((family) => family.arrangements.includes("proxy")).map((family) => family.label.toLowerCase())
  );
  return (
    <EssayFigure
      number={number}
      caption={ESSAY_FIGURES["sweeps-explorer"].caption}
      method={
        <>
          <p>
            Each variation changes one assumption. Every line averages the same {cities} simulated cities.
            The “Main settings” line keeps the original settings. In the overview, the other lines show the lowest
            and highest averages across variations at each turnout. Different variations can set those limits.
          </p>
          <p>
            With one delegate per topic, the representative casts the ballot when nobody in the chain
            votes. With no backup, that ballot goes uncast. The personal proxy also has a representative
            as backup. The model tested the proxy only for {proxyFamilies}.
          </p>
          <p>
            For uneven turnout, the spread of voting rates on the logit scale is 1.0 in the more even
            cities, 2.81 for the Geneva pattern and 3.5 in the less even cities. For views, the synthetic
            populations share a one-axis comparison with each other. The baseline still shows the survey fit.
          </p>
          <p>
            View data lists all variations at {formatLevel(initial)} turnout for one delegate per topic
            with a representative as backup. It also gives the proxy’s lead wherever tested.
          </p>
        </>
      }
      table={{
        caption: `All variations at ${formatLevel(initial)} turnout, one per topic with representative backup`,
        columns: [
          { key: "family", label: "Assumption" },
          { key: "point", label: "Value" },
          { key: "fidelity", label: "Stand-in fidelity", numeric: true },
          { key: "lead", label: "Lead over representative", numeric: true },
          { key: "proxyLead", label: "Proxy’s lead over representative", numeric: true },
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
      <SweepsExplorer families={families} levels={levels} initial={initial} />
    </EssayFigure>
  );
}
