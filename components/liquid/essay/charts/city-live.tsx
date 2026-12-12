"use client";

import * as React from "react";

import { FigureSelect, TurnoutSelect } from "@/components/liquid/essay/charts/level-toggle";
import { formatValue } from "@/lib/liquid/essay/arrangements";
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
  initialResident: number;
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
  initialResident,
}: CityLiveProps) {
  const [turnout, setTurnout] = React.useState(levels[initialLevel].level);
  const [choice, setChoice] = React.useState(initialArrangement);
  const [showBaseline, setShowBaseline] = React.useState(false);
  const [selected, setSelected] = React.useState(() => Math.max(0, ids.indexOf(initialResident)));
  const [hover, setHover] = React.useState<number | null>(null);
  const level = levels.find((entry) => entry.level === turnout) ?? levels[initialLevel];
  const label = (key: string) => key === comparator ? "Representative" :
    arrangements.find((entry) => entry.key === key)?.label ?? key;
  const arrangement = showBaseline ? comparator : choice;
  const baseline = cityFidelity(level, comparator);
  const fidelity = cityFidelity(level, choice);
  const index = hover ?? selected;
  const skipped = level.standIn[index];
  const match = level.match[arrangement][index];
  const everyQuestion = level.standIn.filter((value) => value === 0).length;
  const percent = (value: number) => formatValue(value, "percent");

  return (
    <div className="@container text-story-ink tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">Agreement on skipped questions</h3>
        <TurnoutSelect levels={levels.map(({ level }) => level)} value={turnout} onChange={setTurnout} />
      </div>
      <p className="mt-2 text-[0.8125rem] text-story-ink-2">Select a score to see the same {ids.length} residents under each rule.</p>
      <div role="group" aria-label="Show resident dots for" className="mt-3 grid gap-2 @min-[18rem]:grid-cols-2">
        {[comparator, choice].map((key) => (
          <button
            key={key} type="button" aria-pressed={arrangement === key} onClick={() => setShowBaseline(key === comparator)}
            className="flex min-w-0 items-center justify-between gap-2 rounded-md @min-[18rem]:flex-col @min-[18rem]:items-start p-3 text-left text-xs text-story-ink-2 ring-1 ring-story-grid hover:ring-story-axis aria-pressed:bg-story-ink aria-pressed:text-story-surface aria-pressed:ring-story-ink @sm:text-sm"
          >
            <span>{label(key)}</span>
            <span className="text-xl font-semibold">{percent(key === comparator ? baseline : fidelity)}</span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-[0.8125rem] text-story-ink-2" aria-live="polite">
        {label(choice)} vs. representative <strong className="ml-1 whitespace-nowrap font-semibold text-story-ink">{formatValue(fidelity - baseline, "points")}</strong>
      </p>
      <div data-city className="mt-5 grid gap-4 @xl:grid-cols-5 @xl:gap-3" onPointerLeave={() => setHover(null)}>
        {districts.map(({ name, start, count }) => {
          const total = level.standIn.slice(start, start + count).reduce((a, b) => a + b, 0);
          const matches = level.match[arrangement].slice(start, start + count).reduce((a, b) => a + b, 0);
          return (
            <div key={name}>
              <p className="mb-1.5 flex flex-wrap justify-between gap-1 text-xs text-story-muted">
                <span>{name}</span><span className="font-medium text-story-ink">{total ? percent(matches / total) : "—"}</span>
              </p>
              <div className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-0.5 @xl:grid-cols-10">
                {Array.from({ length: count }, (_, offset) => {
                  const i = start + offset;
                  const n = level.standIn[i];
                  const m = level.match[arrangement][i];
                  return (
                    <button
                      type="button" key={ids[i]} tabIndex={selected === i ? 0 : -1}
                      aria-label={`Resident ${ids[i]}, ${name}, ${n ? m + " matches on " + n + " skipped questions" : "voted on every question"}`}
                      onClick={() => setSelected(i)}
                      onFocus={() => { setSelected(i); setHover(null); }}
                      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHover(i); }}
                      onKeyDown={(event) => {
                        const el = event.currentTarget;
                        const cols = getComputedStyle(el.parentElement!).gridTemplateColumns.split(" ").length;
                        const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols };
                        if (!(event.key in step)) return;
                        event.preventDefault();
                        const target = i + step[event.key];
                        const buttons = el.closest("[data-city]")?.querySelectorAll<HTMLButtonElement>("button");
                        buttons?.[target]?.focus();
                      }}
                      className="aspect-square min-w-0 cursor-pointer rounded-full motion-safe:transition-colors motion-safe:duration-200"
                      style={{ background: binColor(m, n), boxShadow: index === i ? `0 0 0 2px ${INK.primary}` : undefined }}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-xs text-story-ink-2" aria-label="Agreement on skipped questions">
        {[...BINS, { label: `Voted on all questions (${everyQuestion})`, color: INK.empty }].map((bin) => (
          <li key={bin.label} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: bin.color }} />{bin.label}
          </li>
        ))}
      </ul>
      <p className="mt-4 border-t border-story-grid pt-3 text-[0.8125rem] text-story-ink-2">
        <strong className="font-semibold text-story-ink">Resident {ids[index]}</strong>
        {skipped ? ` skipped ${skipped} ${skipped === 1 ? "question" : "questions"}. Their stand-in matched them on ${match} of ${skipped} (${percent(match / skipped)}).` :
          " voted on every question. No stand-in was needed."}
      </p>
      <p className="mt-1 text-xs text-story-muted">Tap a dot or use the arrow keys to inspect a resident.</p>
      <div className="mt-4">
        <FigureSelect
          label="Compare the representative with" value={choice}
          options={arrangements.map(({ key }) => key).filter((key) => key !== comparator)}
          format={label} onChange={(next) => { setChoice(next); setShowBaseline(false); }}
        />
      </div>
    </div>
  );
}
