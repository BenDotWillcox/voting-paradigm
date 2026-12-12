"use client";

import * as React from "react";

import { DialLines, type DialLine } from "@/components/liquid/essay/charts/dial-lines";
import { TurnoutSelect } from "@/components/liquid/essay/charts/level-toggle";
import { formatLevel, formatValue } from "@/lib/liquid/essay/arrangements";

interface Comparison {
  levels: number[];
  initial: number;
  cities: number;
  lines: DialLine[];
}

interface Gain {
  label: string;
  mean: string[];
  range: string[];
}

/** Figure 7 uses within-city contrasts, so the spread is of gains on the same cities. */
export function FidelityTrends({ levels, initial, cities, lines, gains }: Comparison & { gains: Gain[] }) {
  const [level, setLevel] = React.useState(initial);
  const [perfect, setPerfect] = React.useState(false);
  const index = levels.indexOf(level);
  return (
    <div className="@container text-story-ink">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">Agreement across {cities} cities</h3>
        <TurnoutSelect levels={levels} value={level} onChange={setLevel} />
      </div>
      <label className="my-4 flex items-center gap-2 text-[0.8125rem] text-story-ink-2">
        <input type="checkbox" checked={perfect} onChange={(event) => setPerfect(event.target.checked)}
          className="size-4 shrink-0 accent-[var(--story-ink)]" />
        Show perfect information as dashed lines
      </label>
      <DialLines
        levels={levels} lines={perfect ? lines : lines.filter((line) => !line.dashed)}
        selectedLevel={level} onSelectLevel={setLevel}
        yDomain={[0.55, 0.85]} yTicks={[0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85]}
        format="percent" yLabel="Agreement on skipped questions"
        ariaLabel="A personal proxy chosen by record matches residents more often than one delegate per topic at every turnout. Both outperform the representative."
      />
      <div className="mt-4 border-t border-story-grid pt-3" aria-live="polite">
        <p className="text-sm font-medium">Gain over the representative at {formatLevel(level)} turnout</p>
        <dl className="mt-2 grid gap-3 text-[0.8125rem] tabular-nums @md:grid-cols-2">
          {gains.map(({ label, mean, range }) => (
            <div key={label}>
              <dt className="text-story-ink-2">{label} by record</dt>
              <dd className="text-lg font-semibold">{mean[index]}</dd>
              <dd className="text-xs text-story-muted">Middle 95% of cities <span className="inline-block">{range[index]}</span></dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

/** Figure 13 compares like with like. A city's peak is taken before averaging over cities. */
export function ConcentrationTrends({ levels, initial, cities, lines, averages, representative }:
  Comparison & { averages: DialLine[]; representative: number }) {
  const [level, setLevel] = React.useState(initial);
  const [average, setAverage] = React.useState(false);
  const index = levels.indexOf(level);
  const other = average ? lines : averages;
  return (
    <div className="@container text-story-ink">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">How much can one voter decide?</h3>
        <TurnoutSelect levels={levels} value={level} onChange={setLevel} />
      </div>
      <div className="my-4 flex flex-wrap gap-2 @max-[19rem]:grid" role="group" aria-label="Questions to compare">
        {["Most concentrated", "Average question"].map((label, i) => (
          <button type="button" key={label} aria-pressed={average === (i === 1)} onClick={() => setAverage(i === 1)}
            className="rounded-full px-3 py-1.5 text-[0.8125rem] text-story-ink-2 ring-1 ring-story-grid hover:ring-story-axis aria-pressed:bg-story-ink aria-pressed:text-story-surface aria-pressed:ring-story-ink">
            {label}
          </button>
        ))}
      </div>
      <DialLines
        levels={levels} lines={average ? averages : lines}
        selectedLevel={level} onSelectLevel={setLevel}
        yDomain={[0, 0.25]} yTicks={[0, 0.05, 0.1, 0.15, 0.2, 0.25]} format="percent"
        yLabel={`Largest share on the ${average ? "average" : "most concentrated"} question · ${cities} cities`}
        references={[{ y: representative, label: "No direct voting" }]}
        ariaLabel="The largest share of votes decided by one person falls as turnout rises. The dotted line marks one district under ordinary representative democracy."
      />
      <div className="mt-3 border-t border-story-grid pt-3" aria-live="polite">
        <p className="text-sm font-medium">
          {average ? "Most concentrated question" : "Average question"} at {formatLevel(level)} turnout
        </p>
        <dl className="mt-2 grid gap-2 text-[0.8125rem] tabular-nums @sm:grid-cols-3">
          {other.map(({ key, label, values }) => {
            const value = values[index];
            return (
              <div key={key} className="flex items-baseline justify-between gap-2 @sm:block">
                <dt className="text-story-ink-2">{label}</dt>
                <dd className="text-base font-semibold">{value == null ? "—" : formatValue(value, "percent")}</dd>
              </div>
            );
          })}
        </dl>
      </div>
    </div>
  );
}
