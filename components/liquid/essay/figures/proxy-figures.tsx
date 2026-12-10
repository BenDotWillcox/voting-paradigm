import * as React from "react";

import { OneOrManyChart, type DesignKey, type DesignStyle, type ManyLevel } from "@/components/liquid/essay/charts/one-or-many";
import { TwoStepsChart, type StepChange, type StepsLevel } from "@/components/liquid/essay/charts/two-steps";
import { EssayFigure } from "@/components/liquid/essay/essay-figure";
import { ARRANGEMENTS, formatLevel, formatValue, type ArrangementKey } from "@/lib/liquid/essay/arrangements";
import { ESSAY_FIGURES } from "@/lib/liquid/essay/figures";
import { mainMeasure, type ModelData, type SweepPoint } from "@/lib/liquid/essay/model-data";
import { INK } from "@/lib/story/palette";

/**
 * The figures built on the personal-proxy ladder
 * (eval/benchmarks/delegation_model_proxy_v1/ and its record run): the two
 * steps from a representative to a stand-in of your own and then to one per
 * topic, and one stand-in against many.
 */

/** The levels a figure lets the reader step through. */
const STEPS = ["0.1", "0.3", "0.5", "0.7", "0.9"] as const;

function levelIndex(model: ModelData, level: string): number {
  const index = model.levels.indexOf(level);
  if (index < 0) throw new Error(`model.json: no level ${level}`);
  return index;
}

function need(value: number | null | undefined, what: string): number {
  if (value === null || value === undefined) throw new Error(`model.json: no value for ${what}`);
  return value;
}

function mean(model: ModelData, key: ArrangementKey, index: number): number {
  return need(mainMeasure(model, key, "stand_in_fidelity").mean[index], `${key} stand_in_fidelity`);
}

function change(model: ModelData, contrast: string, index: number): StepChange {
  const summary = model.main.contrasts[contrast]?.stand_in_fidelity;
  if (!summary) throw new Error(`model.json: no ${contrast} stand_in_fidelity contrast`);
  return {
    mean: need(summary.mean[index], contrast),
    low: need(summary.low[index], contrast),
    high: need(summary.high[index], contrast),
  };
}

const range = (step: StepChange) =>
  `${formatValue(step.mean, "points")} (${formatValue(step.low, "points")} to ${formatValue(step.high, "points")})`;

/** Figure 8: the two steps, choosing from records and with perfect information. */
export function TwoStepsFigure({ model, number }: { model: ModelData; number: number }) {
  const levels: StepsLevel[] = STEPS.map((level) => {
    const index = levelIndex(model, level);
    return {
      level: Number(level),
      start: mean(model, "representative_with_direct", index),
      record: [mean(model, "proxy_representative_fallback", index), mean(model, "liquid_representative_fallback", index)],
      perfect: [
        mean(model, "perfect_proxy_representative_fallback", index),
        mean(model, "perfect_representative_fallback", index),
      ],
      changes: {
        record: [change(model, "proxy_minus_3", index), change(model, "4_minus_proxy", index)],
        perfect: [change(model, "perfect_proxy_minus_3", index), change(model, "perfect_4_minus_perfect_proxy", index)],
      },
    };
  });
  return (
    <EssayFigure
      number={number}
      caption={
        <>
          {ESSAY_FIGURES["two-steps"].caption} Every choice has the representative fallback. Averages over{" "}
          {model.cities} cities; in brackets, the middle 95% of cities&apos; own change.
        </>
      }
      table={{
        caption: "Stand-in fidelity at each step, and each step's change (middle 95% of cities in brackets), by turnout",
        columns: [
          { key: "level", label: "Turnout" },
          { key: "start", label: "Representative, with direct voting", numeric: true },
          { key: "proxy", label: "Personal proxy, from records", numeric: true },
          { key: "topic", label: "One per topic, from records", numeric: true },
          { key: "perfect_proxy", label: "Personal proxy, perfect information", numeric: true },
          { key: "perfect_topic", label: "One per topic, perfect information", numeric: true },
          { key: "step1", label: "Step 1, from records", numeric: true },
          { key: "step2", label: "Step 2, from records", numeric: true },
          { key: "step1_perfect", label: "Step 1, perfect information", numeric: true },
          { key: "step2_perfect", label: "Step 2, perfect information", numeric: true },
        ],
        rows: levels.map((entry) => ({
          level: formatLevel(entry.level),
          start: formatValue(entry.start, "percent"),
          proxy: formatValue(entry.record[0], "percent"),
          topic: formatValue(entry.record[1], "percent"),
          perfect_proxy: formatValue(entry.perfect[0], "percent"),
          perfect_topic: formatValue(entry.perfect[1], "percent"),
          step1: range(entry.changes.record[0]),
          step2: range(entry.changes.record[1]),
          step1_perfect: range(entry.changes.perfect[0]),
          step2_perfect: range(entry.changes.perfect[1]),
        })),
      }}
    >
      <TwoStepsChart
        levels={levels}
        initial={Number(model.quoted_level)}
        columns={[
          {
            label: "Representative, with direct voting",
            narrow: ["Representative,", "direct voting"],
            color: ARRANGEMENTS.representative_with_direct.color,
          },
          { label: "Personal proxy", narrow: ["Personal", "proxy"], color: ARRANGEMENTS.proxy_representative_fallback.color },
          { label: "One per topic", narrow: ["One per", "topic"], color: ARRANGEMENTS.liquid_representative_fallback.color },
        ]}
      />
    </EssayFigure>
  );
}

const DESIGN_STYLES: Record<DesignKey, DesignStyle> = {
  proxy: {
    label: "Personal proxy",
    short: ["Personal proxy"],
    color: ARRANGEMENTS.proxy_representative_fallback.color,
    hollow: false,
  },
  judged: {
    label: "One per topic, judged by other topics too",
    short: ["Per topic, judged", "by other topics too"],
    color: INK.primary,
    hollow: false,
  },
  topic: {
    label: "One per topic",
    short: ["One per topic"],
    color: ARRANGEMENTS.liquid_representative_fallback.color,
    hollow: false,
  },
  perfect_proxy: {
    label: "Personal proxy, perfect information",
    short: ["Personal proxy,", "perfect information"],
    color: ARRANGEMENTS.proxy_representative_fallback.color,
    hollow: true,
  },
  perfect_topic: {
    label: "One per topic, perfect information",
    short: ["One per topic,", "perfect information"],
    color: ARRANGEMENTS.liquid_representative_fallback.color,
    hollow: true,
  },
};

/**
 * A measure on the judging sweep point. "own" is the point's value; the
 * same cities judged per topic alone are the point's value less "gap".
 */
function judgingValue(point: SweepPoint, key: ArrangementKey, measure: string, index: number, alone: boolean): number {
  const own = need(point.own.arrangements[key]?.[measure]?.mean[index], `${point.point} ${key} ${measure}`);
  if (!alone) return own;
  return own - need(point.gap.arrangements[key]?.[measure]?.mean[index], `${point.point} gap ${key} ${measure}`);
}

/** Figure 10: one stand-in or many, on the judging sweep point's cities. */
export function OneOrManyFigure({ model, number }: { model: ModelData; number: number }) {
  const point = model.sweeps.find((sweep) => sweep.family === "judging");
  if (!point) throw new Error("model.json: no judging sweep point");
  const design = (key: ArrangementKey, index: number, alone = false) => ({
    people: judgingValue(point, key, "bundling_distinct", index, alone),
    fidelity: judgingValue(point, key, "stand_in_fidelity", index, alone),
  });
  const levels: ManyLevel[] = STEPS.map((level) => {
    const index = levelIndex(model, level);
    return {
      level: Number(level),
      points: {
        proxy: design("proxy_representative_fallback", index),
        judged: design("liquid_representative_fallback", index),
        topic: design("liquid_representative_fallback", index, true),
        perfect_proxy: design("perfect_proxy_representative_fallback", index),
        perfect_topic: design("perfect_representative_fallback", index),
      },
    };
  });
  const order: DesignKey[] = ["proxy", "judged", "topic", "perfect_proxy", "perfect_topic"];
  return (
    <EssayFigure
      number={number}
      caption={
        <>
          {ESSAY_FIGURES["one-or-many"].caption} Every design has the representative fallback. These run on
          the {point.cities} cities of the judging sweep point, so values differ slightly from the main
          run&apos;s {model.cities} cities.
        </>
      }
      table={{
        caption: "Stand-in fidelity and different people a delegating resident's topics go to, by design and turnout",
        columns: [
          { key: "level", label: "Turnout" },
          ...order.flatMap((key) => [
            { key: `${key}_fidelity`, label: `${DESIGN_STYLES[key].label}: fidelity`, numeric: true },
            { key: `${key}_people`, label: `${DESIGN_STYLES[key].label}: people`, numeric: true },
          ]),
        ],
        rows: levels.map((entry) => {
          const row: Record<string, string> = { level: formatLevel(entry.level) };
          for (const key of order) {
            row[`${key}_fidelity`] = formatValue(entry.points[key].fidelity, "percent");
            row[`${key}_people`] = formatValue(entry.points[key].people, "count");
          }
          return row;
        }),
      }}
    >
      <OneOrManyChart levels={levels} styles={DESIGN_STYLES} initial={Number(model.quoted_level)} />
    </EssayFigure>
  );
}
