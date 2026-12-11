import * as React from "react";

import { GainsLossesChart, type GainsArrangement, type GainsLevel } from "@/components/liquid/essay/charts/gains-losses";
import { RateHistogram, type RateLevel } from "@/components/liquid/essay/charts/rate-histogram";
import { EssayFigure } from "@/components/liquid/essay/essay-figure";
import { formatLevel, formatValue } from "@/lib/liquid/essay/arrangements";
import { cityLevel, type CityData } from "@/lib/liquid/essay/city-data";
import { ESSAY_FIGURES } from "@/lib/liquid/essay/figures";
import { mainMeasure, type ModelData } from "@/lib/liquid/essay/model-data";

/** The levels a figure lets the reader step through. */
const STEPS = ["0.1", "0.3", "0.5", "0.7", "0.9"] as const;

function levelIndex(model: ModelData, level: string): number {
  const index = model.levels.indexOf(level);
  if (index < 0) throw new Error(`model.json: no level ${level}`);
  return index;
}

/** The record-length bins the model reports, as the figure names them. */
const BINS = [
  { key: "0", label: "No past votes on the topic" },
  { key: "1-4", label: "1 to 4 past votes" },
  { key: "5-9", label: "5 to 9 past votes" },
  { key: "10-24", label: "10 to 24 past votes" },
  { key: "25+", label: "25 or more past votes" },
] as const;

/** The ways of choosing a stand-in Figure 9 switches between, its default first. */
const GAINS_ARRANGEMENTS = [
  { key: "proxy_representative_fallback", label: "Personal proxy" },
  { key: "liquid_representative_fallback", label: "One per topic" },
] as const;

function gainsLevels(model: ModelData, key: string): GainsLevel[] {
  const at = (measure: string, index: number) => mainMeasure(model, key, measure).mean[index] ?? null;
  return STEPS.map((level) => {
    const index = levelIndex(model, level);
    return {
      level: Number(level),
      residentsRise: at("versus_residents_rise", index),
      residentsFall: at("versus_residents_fall", index),
      rows: [
        ...BINS.map((bin) => ({
          label: bin.label,
          gain: at(`versus_against_to_matching_${bin.key}`, index),
          loss: at(`versus_matching_to_against_${bin.key}`, index),
        })),
        {
          label: "All delegated topics",
          gain: at("versus_against_to_matching", index),
          loss: at("versus_matching_to_against", index),
        },
      ],
    };
  });
}

/** Figure 9: who gains and who loses against representative democracy with direct voting. */
export function GainsLossesFigure({ model, number }: { model: ModelData; number: number }) {
  const arrangements: GainsArrangement[] = GAINS_ARRANGEMENTS.map((entry) => ({
    ...entry,
    levels: gainsLevels(model, entry.key),
  }));
  return (
    <EssayFigure
      number={number}
      caption={
        <>
          {ESSAY_FIGURES["gains-losses"].caption} A personal proxy and one stand-in per topic, both with the
          representative fallback, against representative democracy with direct voting, averaged over{" "}
          {model.cities} cities. A personal proxy is chosen on the whole record, so it stands in even on topics a
          resident has never voted on. One per topic is chosen on that topic&apos;s record alone, so a resident with
          no record on a topic keeps it with their representative and nothing changes for them there (shown
          as —).
        </>
      }
      table={{
        caption: "Changes against representative democracy with direct voting, by turnout and record length",
        columns: [
          { key: "arrangement", label: "Stand-in" },
          { key: "level", label: "Turnout" },
          { key: "row", label: "Record on the topic" },
          { key: "gain", label: "Against → matching", numeric: true },
          { key: "loss", label: "Matching → against", numeric: true },
        ],
        rows: arrangements.flatMap((arrangement) =>
          arrangement.levels.flatMap((entry) => [
            ...entry.rows.map((row) => ({
              arrangement: arrangement.label,
              level: formatLevel(entry.level),
              row: row.label,
              gain: row.gain === null ? "—" : formatValue(row.gain, "percent"),
              loss: row.loss === null ? "—" : formatValue(row.loss, "percent"),
            })),
            {
              arrangement: arrangement.label,
              level: formatLevel(entry.level),
              row: "Residents: stand-in fidelity rises / falls",
              gain: entry.residentsRise === null ? "—" : formatValue(entry.residentsRise, "percent"),
              loss: entry.residentsFall === null ? "—" : formatValue(entry.residentsFall, "percent"),
            },
          ])
        ),
      }}
    >
      <GainsLossesChart
        arrangements={arrangements}
        initialArrangement={GAINS_ARRANGEMENTS[0].key}
        initialLevel={Number(model.quoted_level)}
      />
    </EssayFigure>
  );
}

const RATE_BINS = 20;

/** Figure 5: how often the example city's residents vote. */
export function WhoVotesFigure({ city, number }: { city: CityData; number: number }) {
  const levels: RateLevel[] = STEPS.map((level) => {
    const rates = cityLevel(city, level).rate.map((thousandths) => thousandths / 1000);
    const counts = new Array<number>(RATE_BINS).fill(0);
    for (const rate of rates) counts[Math.min(RATE_BINS - 1, Math.floor(rate * RATE_BINS))] += 1;
    return {
      level: Number(level),
      counts,
      residents: rates.length,
      rare: rates.filter((rate) => rate < 0.1).length / rates.length,
      frequent: rates.filter((rate) => rate > 0.9).length / rates.length,
    };
  });
  return (
    <EssayFigure
      number={number}
      caption={
        <>
          {ESSAY_FIGURES["who-votes"].caption} The example city&apos;s {city.district.length} residents; each
          votes at their own rate, as unevenly as voters in Geneva do, and the dial sets the average.
        </>
      }
      table={{
        caption: "Residents by voting rate at each level of the dial",
        columns: [
          { key: "bin", label: "Votes on" },
          ...levels.map((entry) => ({ key: String(entry.level), label: `${formatLevel(entry.level)} turnout`, numeric: true })),
        ],
        rows: Array.from({ length: RATE_BINS }, (_, index) => {
          const row: Record<string, string | number> = {
            bin: `${Math.round((index / RATE_BINS) * 100)}–${Math.round(((index + 1) / RATE_BINS) * 100)}% of questions`,
          };
          for (const entry of levels) row[String(entry.level)] = entry.counts[index];
          return row;
        }),
      }}
    >
      <RateHistogram levels={levels} initial={Number(city.quoted_level)} />
    </EssayFigure>
  );
}
