"use client";

import * as React from "react";

import { ChoiceRow } from "@/components/liquid/essay/charts/level-toggle";
import { formatLevel, formatValue } from "@/lib/liquid/essay/arrangements";
import { INK, SEQUENTIAL } from "@/lib/story/palette";

export interface CityLiveLevel {
  level: number;
  /** Per resident, in display order: share of questions they vote on, in thousandths. */
  rate: number[];
  /** Per resident: questions they don't vote on. */
  standIn: number[];
  /** Per arrangement, per resident: of those, how many get a ballot that matches them. */
  match: Record<string, number[]>;
}

export interface CityLiveProps {
  ids: number[];
  districts: Array<{ name: string; start: number; count: number }>;
  arrangements: Array<{ key: string; label: string }>;
  /** The arrangement the others are measured against. */
  comparator: string;
  levels: CityLiveLevel[];
  initialLevel: number;
  initialArrangement: string;
}

const BINS = [
  { below: 0.5, color: SEQUENTIAL[200], label: "Under 50%" },
  { below: 0.6, color: SEQUENTIAL[300], label: "50–60%" },
  { below: 0.7, color: SEQUENTIAL[400], label: "60–70%" },
  { below: 0.8, color: SEQUENTIAL[500], label: "70–80%" },
  { below: 0.9, color: SEQUENTIAL[600], label: "80–90%" },
  { below: Infinity, color: SEQUENTIAL[700], label: "90% or more" },
];

function binColor(match: number, standIn: number): string {
  if (standIn === 0) return INK.empty;
  const share = match / standIn;
  return (BINS.find((bin) => share < bin.below) ?? BINS[BINS.length - 1]).color;
}

function cityFidelity(level: CityLiveLevel, key: string): number {
  const matched = level.match[key].reduce((sum, value) => sum + value, 0);
  const asked = level.standIn.reduce((sum, value) => sum + value, 0);
  return asked === 0 ? 0 : matched / asked;
}

/**
 * The example city, one dot per resident in their district, coloured by
 * how often the ballot counted for them matches them on the questions they
 * skip. Rare voters sit at the top of each district, frequent ones below.
 */
export function CityLive({
  ids,
  districts,
  arrangements,
  comparator,
  levels,
  initialLevel,
  initialArrangement,
}: CityLiveProps) {
  const [levelIndex, setLevelIndex] = React.useState(initialLevel);
  const [arrangement, setArrangement] = React.useState(initialArrangement);
  const [hover, setHover] = React.useState<number | null>(null);
  const level = levels[levelIndex];
  const label = (key: string) => arrangements.find((entry) => entry.key === key)?.label ?? key;

  const fidelity = cityFidelity(level, arrangement);
  const baseline = cityFidelity(level, comparator);
  const everyQuestion = level.standIn.filter((value) => value === 0).length;

  const detail = (() => {
    if (hover === null) return "Hover over a resident to see their numbers.";
    const id = ids[hover];
    const rate = Math.round(level.rate[hover] / 10);
    const standIn = level.standIn[hover];
    if (standIn === 0) return `Resident ${id} votes on every question at this turnout, so no one stands in for them.`;
    const match = level.match[arrangement][hover];
    return `Resident ${id} votes on ${rate}% of questions. Of the ${standIn} they skip, the ballot counted for them matches them on ${match} (${Math.round((match / standIn) * 100)}%).`;
  })();

  return (
    <div>
      <div className="space-y-3">
        <ChoiceRow
          label="Arrangement"
          options={arrangements.map((entry) => entry.key)}
          value={arrangement}
          onChange={setArrangement}
          format={label}
        />
        <label className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="font-story-mono text-[0.6875rem] tracking-[0.12em] text-story-muted uppercase">
            Average turnout
          </span>
          <input
            type="range"
            min={0}
            max={levels.length - 1}
            step={1}
            value={levelIndex}
            onChange={(event) => setLevelIndex(Number(event.target.value))}
            className="w-48 accent-[var(--story-ink)]"
            aria-valuetext={`${formatLevel(level.level)} average turnout`}
          />
          <span className="text-sm font-medium tabular-nums text-story-ink">{formatLevel(level.level)}</span>
        </label>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        <div className="rounded-md p-3 ring-1 ring-story-grid">
          <p className="text-2xl font-semibold tabular-nums text-story-ink">{formatValue(fidelity, "percent")}</p>
          <p className="mt-1 text-story-ink-2">stand-in fidelity, whole city</p>
        </div>
        <div className="rounded-md p-3 ring-1 ring-story-grid">
          <p className="text-2xl font-semibold tabular-nums text-story-ink">
            {arrangement === comparator ? "—" : formatValue(fidelity - baseline, "points")}
          </p>
          <p className="mt-1 text-story-ink-2">against {label(comparator).toLowerCase()}</p>
        </div>
        <div className="col-span-2 rounded-md p-3 ring-1 ring-story-grid sm:col-span-1">
          <p className="text-2xl font-semibold tabular-nums text-story-ink">{everyQuestion}</p>
          <p className="mt-1 text-story-ink-2">residents vote on every question</p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-5 gap-2 sm:gap-4" onPointerLeave={() => setHover(null)}>
        {districts.map((district) => (
          <div key={district.name}>
            <p className="mb-1.5 text-[0.6875rem] text-story-muted">{district.name}</p>
            <div className="grid grid-cols-10 gap-[2px]">
              {Array.from({ length: district.count }, (_, offset) => {
                const index = district.start + offset;
                return (
                  <span
                    key={ids[index]}
                    onPointerEnter={() => setHover(index)}
                    className="aspect-square rounded-full transition-colors duration-300 motion-reduce:transition-none"
                    style={{
                      background: binColor(level.match[arrangement][index], level.standIn[index]),
                      boxShadow: hover === index ? `0 0 0 2px ${INK.primary}` : undefined,
                    }}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[0.6875rem] text-story-muted">
        In each district, the rarest voters sit top left and the most frequent bottom right.
      </p>
      <p className="mt-3 min-h-[2.5rem] text-[0.8125rem] text-story-ink-2" aria-live="polite">
        {detail}
      </p>

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[0.75rem] text-story-ink-2" aria-label="Legend">
        {BINS.map((bin) => (
          <li key={bin.label} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block size-2.5 rounded-full" style={{ background: bin.color }} />
            {bin.label}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block size-2.5 rounded-full" style={{ background: INK.empty }} />
          Votes on every question
        </li>
      </ul>
    </div>
  );
}
