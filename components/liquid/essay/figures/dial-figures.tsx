import * as React from "react";

import { DialLines, type DialLine } from "@/components/liquid/essay/charts/dial-lines";
import { EssayFigure } from "@/components/liquid/essay/essay-figure";
import type { DataTableProps } from "@/components/story/story-figure";
import { ARRANGEMENTS, formatLevel, formatValue, type ArrangementKey, type ValueFormat } from "@/lib/liquid/essay/arrangements";
import { ESSAY_FIGURES } from "@/lib/liquid/essay/figures";
import { levelValues, mainMeasure, pick, standInLevels, type ModelData } from "@/lib/liquid/essay/model-data";

/** A table with one row per level and one column per line. */
function levelTable(levels: number[], lines: DialLine[], format: ValueFormat, caption: string): DataTableProps {
  return {
    caption,
    columns: [
      { key: "level", label: "Turnout" },
      ...lines.map((line) => ({ key: line.key, label: line.label, numeric: true })),
    ],
    rows: levels.map((level, index) => {
      const row: Record<string, string> = { level: formatLevel(level) };
      for (const line of lines) {
        const value = line.values[index];
        row[line.key] = value === null ? "—" : formatValue(value, format);
      }
      return row;
    }),
  };
}

function arrangementLine(
  model: ModelData,
  indexes: number[],
  key: ArrangementKey,
  measure: string,
  label?: string
): DialLine {
  const summary = mainMeasure(model, key, measure);
  const style = ARRANGEMENTS[key];
  return {
    key,
    label: label ?? style.label,
    color: style.color,
    dashed: style.dashed,
    values: pick(summary.mean, indexes),
  };
}

/** The middle 95% of cities for a contrast, as "+a to +b pts" per level. */
function contrastRange(model: ModelData, contrast: string, indexes: number[]): string[] {
  const summary = model.main.contrasts[contrast]?.stand_in_fidelity;
  if (!summary) throw new Error(`model.json: no ${contrast} stand_in_fidelity contrast`);
  return indexes.map((index) => {
    const low = summary.low[index];
    const high = summary.high[index];
    return low === null || high === null ? "—" : `${formatValue(low, "points")} to ${formatValue(high, "points")}`;
  });
}

/** Figure 7: stand-in fidelity across the dial, over the model's 200 cities. */
export function AcrossCitiesFigure({ model, number }: { model: ModelData; number: number }) {
  const indexes = standInLevels(model);
  const levels = levelValues(model, indexes);
  const lines = [
    arrangementLine(model, indexes, "perfect_representative_fallback", "stand_in_fidelity"),
    arrangementLine(model, indexes, "perfect_proxy_representative_fallback", "stand_in_fidelity"),
    arrangementLine(model, indexes, "proxy_representative_fallback", "stand_in_fidelity"),
    arrangementLine(model, indexes, "liquid_representative_fallback", "stand_in_fidelity"),
    arrangementLine(model, indexes, "representative_with_direct", "stand_in_fidelity"),
  ];
  // Every arrangement runs on the same cities, so the spread that matters is
  // of the city-by-city difference, not of each line (whose bands overlap).
  const table = levelTable(levels, lines, "percent", "Stand-in fidelity by turnout");
  const abstention = pick(mainMeasure(model, "liquid_abstention_fallback", "stand_in_fidelity").mean, indexes);
  const proxyLead = contrastRange(model, "proxy_minus_3", indexes);
  const topicLead = contrastRange(model, "4_minus_3", indexes);
  table.columns.push(
    { key: "abstention", label: ARRANGEMENTS.liquid_abstention_fallback.label, numeric: true },
    { key: "proxy_lead", label: "Personal proxy minus representative with direct voting: middle 95% of cities", numeric: true },
    { key: "topic_lead", label: "One per topic minus representative with direct voting: middle 95% of cities", numeric: true }
  );
  table.rows.forEach((row, index) => {
    const value = abstention[index];
    row.abstention = value === null ? "—" : formatValue(value, "percent");
    row.proxy_lead = proxyLead[index];
    row.topic_lead = topicLead[index];
  });
  return (
    <EssayFigure
      number={number}
      caption={
        <>
          {ESSAY_FIGURES["across-cities"].caption} Both choices have the representative fallback. Lines are
          averages over {model.cities} cities; the data table adds liquid democracy with the abstention
          fallback and the middle 95% of each choice&apos;s city-by-city lead over representative democracy
          with direct voting.
        </>
      }
      table={table}
    >
      <DialLines
        levels={levels}
        lines={lines}
        yDomain={[0.55, 0.85]}
        yTicks={[0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85]}
        format="percent"
        yLabel="Stand-in fidelity"
        height={340}
        maxEndLabels={5}
        ariaLabel="Stand-in fidelity across turnout for representative democracy with direct voting, a personal proxy, liquid democracy one per topic, and both choices with perfect information"
      />
    </EssayFigure>
  );
}

/** Figure 3: what the chosen delegates' records promised, and what they delivered. */
export function RecordPromiseFigure({ model, number }: { model: ModelData; number: number }) {
  const indexes = standInLevels(model);
  const levels = levelValues(model, indexes);
  const perTopic: ArrangementKey = "liquid_representative_fallback";
  const proxy: ArrangementKey = "proxy_representative_fallback";
  const measure = (key: ArrangementKey, name: string) => pick(mainMeasure(model, key, name).mean, indexes);
  const delegate = ARRANGEMENTS[perTopic].color;
  const proxyColor = ARRANGEMENTS[proxy].color;
  const representative = ARRANGEMENTS.representative_with_direct.color;
  const lines: DialLine[] = [
    {
      key: "proxy_estimate",
      label: "Personal proxy, estimated",
      color: proxyColor,
      dashed: true,
      values: measure(proxy, "chosen_estimate"),
    },
    { key: "proxy_delivered", label: "Personal proxy, delivered", color: proxyColor, values: measure(proxy, "chosen_delivered") },
    {
      key: "delegate_estimate",
      label: "Per-topic delegate, estimated",
      color: delegate,
      dashed: true,
      values: measure(perTopic, "chosen_estimate"),
    },
    {
      key: "delegate_delivered",
      label: "Per-topic delegate, delivered",
      color: delegate,
      values: measure(perTopic, "chosen_delivered"),
    },
    {
      key: "representative_estimate",
      label: "Representative, estimated",
      color: representative,
      dashed: true,
      values: measure(perTopic, "chosen_representative_estimate"),
    },
    {
      key: "representative_delivered",
      label: "Representative, delivered",
      color: representative,
      values: measure(perTopic, "chosen_representative_delivered"),
    },
  ];
  // The representative lines drawn are for the topics handed over one per
  // topic; the table adds them for the residents who chose a personal proxy.
  const proxyRepresentative: DialLine[] = [
    {
      key: "proxy_representative_estimate",
      label: "Representative (proxy's residents), estimated",
      color: representative,
      dashed: true,
      values: measure(proxy, "chosen_representative_estimate"),
    },
    {
      key: "proxy_representative_delivered",
      label: "Representative (proxy's residents), delivered",
      color: representative,
      values: measure(proxy, "chosen_representative_delivered"),
    },
  ];
  return (
    <EssayFigure
      number={number}
      caption={
        <>
          {ESSAY_FIGURES["record-promise"].caption} Estimates are the corrected ones residents chose by;
          delivered is how often the chosen person&apos;s ballot (or the representative&apos;s, when they
          skip) matched on the scored questions, which the choice never saw. The personal proxy&apos;s
          lines are for residents who chose one; the per-topic and representative lines are for the topics
          residents handed over one per topic, each with the representative fallback, averaged over{" "}
          {model.cities} cities. For residents who chose a personal proxy, their representatives&apos;
          lines are in the data table.
        </>
      }
      table={levelTable(levels, [...lines, ...proxyRepresentative], "percent", "Estimated and delivered agreement by turnout")}
    >
      <DialLines
        levels={levels}
        lines={lines}
        yDomain={[0.55, 0.85]}
        yTicks={[0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85]}
        format="percent"
        yLabel="Agreement with the resident"
        ariaLabel="For delegated topics, the chosen delegates' estimated and delivered agreement, beside the representative's, across turnout"
      />
    </EssayFigure>
  );
}

/** Figure 13: the largest single decider's share of a question's votes. */
export function ConcentrationFigure({ model, number }: { model: ModelData; number: number }) {
  const indexes = standInLevels(model);
  const levels = levelValues(model, indexes);
  const share = (key: ArrangementKey, measure: string) => pick(mainMeasure(model, key, measure).mean, indexes);
  const liquid = ARRANGEMENTS.liquid_representative_fallback;
  const lines: DialLine[] = [
    {
      key: "liquid_worst",
      label: "One per topic, worst question",
      color: liquid.color,
      values: share("liquid_representative_fallback", "largest_share_worst"),
    },
    {
      key: "proxy_worst",
      label: "Personal proxy, worst question",
      color: ARRANGEMENTS.proxy_representative_fallback.color,
      values: share("proxy_representative_fallback", "largest_share_worst"),
    },
    {
      key: "liquid_mean",
      label: "One per topic, average question",
      color: liquid.color,
      dashed: true,
      values: share("liquid_representative_fallback", "largest_share_mean"),
    },
    {
      key: "with_direct_worst",
      label: "Representative with direct voting, worst",
      color: ARRANGEMENTS.representative_with_direct.color,
      values: share("representative_with_direct", "largest_share_worst"),
    },
  ];
  const table = levelTable(levels, lines, "percent", "Largest single decider's share by turnout");
  const proxyMean = share("proxy_representative_fallback", "largest_share_mean");
  table.columns.splice(3, 0, { key: "proxy_mean", label: "Personal proxy, average question", numeric: true });
  table.rows.forEach((row, index) => {
    const value = proxyMean[index];
    row.proxy_mean = value === null ? "—" : formatValue(value, "percent");
  });
  const representative = mainMeasure(model, "representative", "largest_share_worst").mean[0] ?? 0.2;
  return (
    <EssayFigure
      number={number}
      caption={
        <>
          {ESSAY_FIGURES.concentration.caption} Both choices have the representative fallback; the worst
          question is each city&apos;s most concentrated one. Averages over {model.cities} cities.
        </>
      }
      table={table}
    >
      <DialLines
        levels={levels}
        lines={lines}
        yDomain={[0, 0.25]}
        yTicks={[0, 0.05, 0.1, 0.15, 0.2, 0.25]}
        format="percent"
        yLabel="Largest single decider's share of a question's votes"
        references={[{ y: representative, label: "A district representative" }]}
        ariaLabel="The largest single decider's share of a question's votes across turnout, for liquid democracy one per topic, a personal proxy and representative democracy with direct voting, against a district representative's share"
      />
    </EssayFigure>
  );
}
