import * as React from "react";

import type { DialLine } from "@/components/liquid/essay/charts/dial-lines";
import { RecordAgreement, type RecordPanel } from "@/components/liquid/essay/charts/record-agreement";
import { ConcentrationTrends, FidelityTrends } from "@/components/liquid/essay/charts/turnout-comparison";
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
    arrangementLine(model, indexes, "representative_with_direct", "stand_in_fidelity", "Representative"),
    arrangementLine(model, indexes, "proxy_representative_fallback", "stand_in_fidelity"),
    arrangementLine(model, indexes, "liquid_representative_fallback", "stand_in_fidelity"),
    arrangementLine(model, indexes, "perfect_proxy_representative_fallback", "stand_in_fidelity"),
    arrangementLine(model, indexes, "perfect_representative_fallback", "stand_in_fidelity"),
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
  const gain = (key: string, label: string, range: string[]) => ({
    label,
    range,
    mean: pick(model.main.contrasts[key].stand_in_fidelity.mean, indexes)
      .map((value) => value === null ? "—" : formatValue(value, "points")),
  });
  return (
    <EssayFigure
      number={number}
      caption={ESSAY_FIGURES["across-cities"].caption}
      method={
        <>
          <p>
            Each line averages the share of skipped questions where the ballot counted for a resident matches
            their choice. Every arrangement allows direct votes. If no delegate votes, the representative fills in.
            Dashed lines show what residents could achieve if they knew everyone’s views.
          </p>
          <p>
            We compare each choice with the representative in the same city before finding the middle 95% of gains.
            The table also includes one delegate per topic with abstention when a chain ends without a vote.
          </p>
        </>
      }
      table={table}
    >
      <FidelityTrends
        levels={levels} lines={lines} initial={Number(model.quoted_level)} cities={model.cities}
        gains={[gain("proxy_minus_3", "Personal proxy", proxyLead), gain("4_minus_3", "One per topic", topicLead)]}
      />
    </EssayFigure>
  );
}

/** Each choice has its own set of residents and topics, including for the representative. */
export function RecordPromiseFigure({ model, number }: { model: ModelData; number: number }) {
  const indexes = standInLevels(model);
  const panel = (
    key: "liquid_representative_fallback" | "proxy_representative_fallback",
    choice: string,
    scope: string
  ): RecordPanel => {
    const { label, color } = ARRANGEMENTS[key];
    const points = indexes.map((index) => {
      const value = (measure: string) => {
        const mean = mainMeasure(model, key, measure).mean[index];
        if (mean == null) throw new Error(`Missing ${key} ${measure} at turnout ${model.levels[index]}`);
        return mean;
      };
      const estimate = value("chosen_estimate");
      const delivered = value("chosen_delivered");
      const repDelivered = value("chosen_representative_delivered");
      return {
        level: Number(model.levels[index]),
        estimate,
        delivered,
        repEstimate: value("chosen_representative_estimate"),
        repDelivered,
        shortfall: `${((estimate - delivered) * 100).toFixed(1)} pts`,
        gain: formatValue(delivered - repDelivered, "points"),
      };
    });
    return { label, color, choice, scope, points };
  };
  const panels = [
    panel("liquid_representative_fallback", "Delegate", "Only topics residents handed over"),
    panel("proxy_representative_fallback", "Proxy", "Only residents who chose a proxy"),
  ];
  const table: DataTableProps = {
    caption: "Estimated and delivered agreement by turnout, with representatives matched to each choice",
    columns: [
      { key: "level", label: "Turnout" },
      { key: "choice", label: "Choice" },
      { key: "estimate", label: "Estimated", numeric: true },
      { key: "delivered", label: "Delivered", numeric: true },
      { key: "repEstimate", label: "Representative estimate", numeric: true },
      { key: "repDelivered", label: "Representative delivered", numeric: true },
      { key: "shortfall", label: "Shortfall", numeric: true },
      { key: "gain", label: "Gain over representative", numeric: true },
    ],
    rows: indexes.flatMap((_, index) =>
      panels.map(({ label, points }) => {
        const point = points[index];
        return {
          level: formatLevel(point.level),
          choice: label,
          estimate: formatValue(point.estimate, "percent"),
          delivered: formatValue(point.delivered, "percent"),
          repEstimate: formatValue(point.repEstimate, "percent"),
          repDelivered: formatValue(point.repDelivered, "percent"),
          shortfall: point.shortfall,
          gain: point.gain,
        };
      })
    ),
  };
  return (
    <EssayFigure
      number={number}
      caption={
        <>
          {ESSAY_FIGURES["record-promise"].caption} Open circles show corrected estimates, filled circles show
          agreement on new questions, and horizontal marks show how the same residents’ representatives performed.
          Averages across {model.cities} simulated cities.
        </>
      }
      table={table}
      method={
        <>
          <p>
            Each plot compares the chosen stand-in with the resident’s own representative on the same questions.
            “One per topic” includes just the topics each resident handed over. “Personal proxy” includes all eight
            topics for residents who chose a proxy. The two groups can differ.
          </p>
          <p>
            Residents chose using estimates corrected for luck. The model then tested agreement on every scored
            question in those topics, including questions the resident voted on. None of these questions helped
            determine the choice. If the stand-in skipped a question, the resident’s representative filled in.
          </p>
          <p>
            The shortfall is estimated agreement minus delivered agreement. The gain is how much more often the
            stand-in matched the resident than the representative did. Both differences are in percentage points.
            Select a turnout or tap either plot to update both comparisons.
          </p>
        </>
      }
    >
      <RecordAgreement panels={panels} initial={Number(model.quoted_level)} cities={model.cities} />
    </EssayFigure>
  );
}

/** Figure 13: the largest single decider's share of a question's votes. */
export function ConcentrationFigure({ model, number }: { model: ModelData; number: number }) {
  const indexes = standInLevels(model);
  const levels = levelValues(model, indexes);
  const comparison = (measure: string) => [
    arrangementLine(model, indexes, "representative_with_direct", measure, "Representative"),
    arrangementLine(model, indexes, "proxy_representative_fallback", measure),
    arrangementLine(model, indexes, "liquid_representative_fallback", measure),
  ];
  const lines = comparison("largest_share_worst");
  const averages = comparison("largest_share_mean");
  const columns = [lines, averages].flatMap((series, i) =>
    series.map((line) => ({
      ...line, key: `${line.key}_${i}`,
      label: `${line.label}, ${i === 0 ? "most concentrated" : "average"} question`,
    }))
  );
  const representative = mainMeasure(model, "representative", "largest_share_worst").mean[0];
  if (representative === null) throw new Error("Missing district share in model.json");
  return (
    <EssayFigure
      number={number}
      caption={ESSAY_FIGURES.concentration.caption}
      method={
        <>
          <p>
            On each question, find the person who decides the most votes and divide that number by the city’s
            population. For each city we take either the highest share across questions or the average share,
            then average those results across {model.cities} cities. The person can change from question to question.
          </p>
          <p>
            The dotted line shows a district representative’s {formatValue(representative, "percent", 0)} share
            without direct voting. All three colored lines allow residents to vote directly. Both delegation rules
            use the representative when no delegate votes.
          </p>
        </>
      }
      table={levelTable(levels, columns, "percent", "Largest share decided by one voter, by turnout and arrangement")}
    >
      <ConcentrationTrends
        levels={levels} lines={lines} averages={averages} representative={representative}
        initial={Number(model.quoted_level)} cities={model.cities}
      />
    </EssayFigure>
  );
}
