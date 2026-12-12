import * as React from "react";

import { OneOrManyChart, type DesignKey, type DesignStyle, type ManyLevel } from "@/components/liquid/essay/charts/one-or-many";
import { TwoStepsChart, type StepChange, type StepsLevel } from "@/components/liquid/essay/charts/two-steps";
import { EssayFigure } from "@/components/liquid/essay/essay-figure";
import { ARRANGEMENTS, formatLevel, formatValue, type ArrangementKey } from "@/lib/liquid/essay/arrangements";
import { ESSAY_FIGURES } from "@/lib/liquid/essay/figures";
import { mainMeasure, standInLevels, type ModelData, type SweepPoint } from "@/lib/liquid/essay/model-data";
import { INK } from "@/lib/story/palette";

/**
 * The figures built on the personal-proxy ladder
 * (eval/benchmarks/delegation_model_proxy_v1/ and its record run): the two
 * steps from a representative to a stand-in of your own and then to one per
 * topic, and one stand-in against many.
 */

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
  const levels: StepsLevel[] = standInLevels(model).map((index) => {
    return {
      level: Number(model.levels[index]),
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
      caption={ESSAY_FIGURES["two-steps"].caption}
      method={
        <>
          <p>
            Each point gives the average share of skipped questions where the ballot counted for a resident
            matched how they would have voted, across {model.cities} simulated cities. Residents can vote
            directly in all three arrangements. If nobody in a delegation chain votes, the representative
            gets the last chance to vote for them.
          </p>
          <p>
            The solid line shows choices based on past votes. The dashed line shows what residents could do
            if they knew everyone’s true views. Each change compares adjacent points on the same line, in
            percentage points. The ranges show how much that change varies across cities.
          </p>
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
          { label: "Representative", short: "Rep.", color: ARRANGEMENTS.representative_with_direct.color },
          { label: "Personal proxy", short: "Proxy", color: ARRANGEMENTS.proxy_representative_fallback.color },
          { label: "One per topic", short: "By topic", color: ARRANGEMENTS.liquid_representative_fallback.color },
        ]}
      />
    </EssayFigure>
  );
}

const DESIGN_STYLES: Record<DesignKey, DesignStyle> = {
  proxy: {
    label: "Personal proxy",
    short: "Proxy",
    color: ARRANGEMENTS.proxy_representative_fallback.color,
    hollow: false,
  },
  judged: {
    label: "By topic, using all topics",
    short: "All topics",
    color: INK.primary,
    hollow: false,
  },
  topic: {
    label: "By topic, using that topic alone",
    short: "Topic only",
    color: ARRANGEMENTS.liquid_representative_fallback.color,
    hollow: false,
  },
  perfect_proxy: {
    label: "Personal proxy",
    short: "Proxy",
    color: ARRANGEMENTS.proxy_representative_fallback.color,
    hollow: true,
  },
  perfect_topic: {
    label: "One per topic",
    short: "By topic",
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
  const levels: ManyLevel[] = standInLevels(model).map((index) => {
    return {
      level: Number(model.levels[index]),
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
      caption={ESSAY_FIGURES["one-or-many"].caption}
      method={
        <>
          <p>
            Read right for more people chosen and up for more matches. Each dot represents one rule.
            The solid line connects choices made from records. The dashed line connects choices made
            with perfect information about everyone’s views.
          </p>
          <p>
            The horizontal axis counts the different people chosen per resident who delegated at least
            one topic. A person chosen several times counts once. The vertical axis includes all skipped
            questions, even on topics kept with the representative. The representative is the fallback if
            nobody in the chain votes.
          </p>
          <p>
            The model tested all five rules in the same {point.cities} cities. The main comparison uses{" "}
            {model.cities} cities, so its averages differ slightly.
          </p>
        </>
      }
      table={{
        caption: "Stand-in fidelity and different people a delegating resident's topics go to, by design and turnout",
        columns: [
          { key: "level", label: "Turnout" },
          { key: "information", label: "Information" },
          { key: "choice", label: "Choice" },
          { key: "people", label: "People chosen", numeric: true },
          { key: "fidelity", label: "Stand-in fidelity", numeric: true },
        ],
        rows: levels.flatMap((entry) => order.map((key) => ({
          level: formatLevel(entry.level),
          information: DESIGN_STYLES[key].hollow ? "Perfect information" : "Voting records",
          choice: DESIGN_STYLES[key].label,
          people: formatValue(entry.points[key].people, "count"),
          fidelity: formatValue(entry.points[key].fidelity, "percent"),
        }))),
      }}
    >
      <OneOrManyChart levels={levels} styles={DESIGN_STYLES} initial={Number(model.quoted_level)} />
    </EssayFigure>
  );
}
