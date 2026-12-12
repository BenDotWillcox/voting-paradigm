import * as React from "react";

import { GainsLossesChart, type GainsArrangement, type GainsLevel } from "@/components/liquid/essay/charts/gains-losses";
import { RateHistogram, type RateLevel } from "@/components/liquid/essay/charts/rate-histogram";
import { EssayFigure } from "@/components/liquid/essay/essay-figure";
import { ARRANGEMENTS, formatLevel, formatValue } from "@/lib/liquid/essay/arrangements";
import { cityLevel, type CityData } from "@/lib/liquid/essay/city-data";
import { ESSAY_FIGURES } from "@/lib/liquid/essay/figures";
import { mainMeasure, standInLevels, type ModelData } from "@/lib/liquid/essay/model-data";

/** The record-length bins the model reports, as the figure names them. */
const BINS = [
  { key: "0", label: "No past votes on the topic" },
  { key: "1-4", label: "1 to 4 past votes" },
  { key: "5-9", label: "5 to 9 past votes" },
  { key: "10-24", label: "10 to 24 past votes" },
  { key: "25+", label: "25 or more past votes" },
] as const;

const GAINS_ARRANGEMENTS = ["proxy_representative_fallback", "liquid_representative_fallback"] as const;

function gainsLevels(model: ModelData, key: string): GainsLevel[] {
  const at = (measure: string, index: number) => mainMeasure(model, key, measure).mean[index] ?? null;
  return standInLevels(model).map((index) => {
    return {
      level: Number(model.levels[index]),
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
  const arrangements: GainsArrangement[] = GAINS_ARRANGEMENTS.map((key) => ({
    label: ARRANGEMENTS[key].label,
    color: ARRANGEMENTS[key].color,
    levels: gainsLevels(model, key),
  }));
  return (
    <EssayFigure
      number={number}
      caption={ESSAY_FIGURES["gains-losses"].caption}
      method={
        <>
          <p>
            The top numbers count residents who skipped at least one question. Fidelity rises if the
            ballot counted for a resident matches their preference on more skipped questions than it
            would with their representative. An equal number of matches counts as no change.
          </p>
          <p>
            Each bar counts a share of skipped questions on topics the resident handed over. The left
            bar shows a match that became a vote against the resident. The right bar shows the reverse.
            Unchanged ballots and questions where either arrangement recorded no ballot are in the
            denominator but outside both bars. Each row groups questions by the resident’s own past votes
            on that topic.
          </p>
          <p>
            A personal proxy covers all topics. Choosing by topic requires at least one past vote on that
            topic, so there are no delegated questions in its first row. Both rules use the representative
            as the fallback. Results are averages across {model.cities} simulated cities.
          </p>
        </>
      }
      table={{
        caption: "Changes against representative democracy with direct voting, by turnout and record length",
        columns: [
          { key: "arrangement", label: "Stand-in" },
          { key: "level", label: "Turnout" },
          { key: "row", label: "Group" },
          { key: "loss", label: "Turned against", numeric: true },
          { key: "gain", label: "Became a match", numeric: true },
          { key: "fall", label: "Lower fidelity", numeric: true },
          { key: "rise", label: "Higher fidelity", numeric: true },
        ],
        rows: arrangements.flatMap((arrangement) =>
          arrangement.levels.flatMap((entry) => [
            ...entry.rows.map((row) => ({
              arrangement: arrangement.label,
              level: formatLevel(entry.level),
              row: row.label,
              gain: row.gain === null ? "—" : formatValue(row.gain, "percent"),
              loss: row.loss === null ? "—" : formatValue(row.loss, "percent"),
              fall: "—",
              rise: "—",
            })),
            {
              arrangement: arrangement.label,
              level: formatLevel(entry.level),
              row: "Residents who skipped a question",
              gain: "—",
              loss: "—",
              fall: entry.residentsFall === null ? "—" : formatValue(entry.residentsFall, "percent"),
              rise: entry.residentsRise === null ? "—" : formatValue(entry.residentsRise, "percent"),
            },
          ])
        ),
      }}
    >
      <GainsLossesChart
        arrangements={arrangements}
        initialLevel={Number(model.quoted_level)}
      />
    </EssayFigure>
  );
}

const RATE_BINS = 10;

/** Figure 5: how often the example city's residents vote. */
export function WhoVotesFigure({ city, number }: { city: CityData; number: number }) {
  const levels: RateLevel[] = city.levels.filter((level) => level !== "everyone").map((level) => {
    const rates = cityLevel(city, level).rate;
    const counts = new Array<number>(RATE_BINS).fill(0);
    for (const rate of rates) {
      // Rates are stored in thousandths. Keep exactly 90% in the middle group.
      counts[rate === 900 ? 8 : Math.min(9, Math.floor(rate / 100))]++;
    }
    return { level: Number(level), counts, residents: rates.length };
  });
  return (
    <EssayFigure
      number={number}
      caption={ESSAY_FIGURES["who-votes"].caption}
      method={
        <p>
          Each resident has a voting rate, their chance of voting on a question. These are model rates for
          the example city’s {city.district.length} residents. Each bar spans ten percentage points, starting
          at the lower bound. Exactly 90% counts in the 80–90% bar so the last bar includes only rates above
          90%. The vertical scale adjusts with turnout. The model uses Geneva’s participation data to set the
          spread of voting rates.
        </p>
      }
      table={{
        caption: "Residents by voting rate at each level of the dial",
        columns: [
          { key: "bin", label: "Votes on" },
          ...levels.map((entry) => ({ key: String(entry.level), label: `${formatLevel(entry.level)} turnout`, numeric: true })),
        ],
        rows: Array.from({ length: RATE_BINS }, (_, index) => {
          const row: Record<string, string | number> = {
            bin: index === 9 ? "Over 90%" : index === 8 ? "80% to 90%" : `${index * 10}% to under ${(index + 1) * 10}%`,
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
