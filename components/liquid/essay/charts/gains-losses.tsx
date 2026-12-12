"use client";

import * as React from "react";

import { TurnoutSelect } from "@/components/liquid/essay/charts/level-toggle";
import { formatLevel, formatValue } from "@/lib/liquid/essay/arrangements";
import { DIVERGING } from "@/lib/story/palette";

export interface GainsRow {
  label: string;
  /** Share of skipped questions on delegated topics turned from against to matching. */
  gain: number | null;
  /** The reverse: from matching to against. */
  loss: number | null;
}

export interface GainsLevel {
  level: number;
  rows: GainsRow[];
  residentsRise: number | null;
  residentsFall: number | null;
}

/** One way of choosing a stand-in, at every level the figure steps through. */
export interface GainsArrangement {
  color: string;
  label: string;
  levels: GainsLevel[];
}

const percent = (value: number | null) => value === null ? "—" : formatValue(value, "percent");

/** Reserve the numeric labels' width before scaling either bar. */
function ChangeBars({ row, max }: { row: GainsRow; max: number }) {
  if (row.loss === null && row.gain === null) {
    return <p className="text-center text-xs text-story-muted">Kept with representative</p>;
  }
  return (
    <div className="relative grid grid-cols-[3rem_1fr_1fr_3rem] items-center text-xs text-story-ink">
      <span className="pr-1.5 text-right"><span className="sr-only">Turned against </span>{percent(row.loss)}</span>
      <div
        aria-hidden="true"
        className="h-3.5 justify-self-end rounded-l-sm"
        style={{ width: `${((row.loss ?? 0) / max) * 100}%`, background: DIVERGING.negative }}
      />
      <div
        aria-hidden="true"
        className="h-3.5 rounded-r-sm"
        style={{ width: `${((row.gain ?? 0) / max) * 100}%`, background: DIVERGING.positive }}
      />
      <span className="pl-1.5"><span className="sr-only">Became a match </span>{percent(row.gain)}</span>
      <div className="absolute -inset-y-1 left-1/2 w-px bg-story-axis" aria-hidden="true" />
    </div>
  );
}

/** Distinguish people gaining overall from questions where a ballot changes sides. */
export function GainsLossesChart({
  arrangements,
  initialLevel,
}: {
  arrangements: GainsArrangement[];
  initialLevel: number;
}) {
  const [level, setLevel] = React.useState(initialLevel);
  const levels = arrangements[0].levels.map((entry) => entry.level);
  const index = Math.max(0, levels.indexOf(level));
  // Keep the scale identical across both arrangements, all record bins and turnout levels.
  const max = Math.max(...arrangements.flatMap((arrangement) =>
    arrangement.levels.flatMap((entry) => entry.rows.map((row) => Math.max(row.loss ?? 0, row.gain ?? 0)))
  ));
  return (
    <div className="@container tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-story-ink">Who gains and who loses?</h3>
        <TurnoutSelect levels={levels} value={level} onChange={setLevel} />
      </div>
      <p className="mt-2 text-[0.8125rem] text-story-ink-2">
        Compared with keeping the district representative on skipped questions
      </p>
      <div className="mt-5 grid gap-6 @min-[38rem]:grid-cols-2">
        {arrangements.map(({ label, color, levels: series }) => {
          const { residentsFall, residentsRise, rows } = series[index];
          const unchanged = residentsFall === null || residentsRise === null ? null : 1 - residentsFall - residentsRise;
          return (
            <section key={label} aria-label={label} className="min-w-0 @max-[38rem]:last:border-t @max-[38rem]:last:border-story-grid @max-[38rem]:last:pt-5">
              <h4 className="flex items-center gap-2 text-base font-semibold text-story-ink">
                <span className="size-2.5 rounded-full" style={{ backgroundColor: color }} />
                {label}
              </h4>
              <p className="mt-2 text-[0.8125rem] font-medium text-story-ink">Share of residents by change in fidelity</p>
              <dl className="mt-2 grid grid-cols-3 gap-2 text-xs text-story-muted" aria-live="polite" aria-atomic="true">
                <div>
                  <dt>Lower</dt>
                  <dd className="mt-1 text-base font-semibold text-story-ink">{percent(residentsFall)}</dd>
                </div>
                <div className="text-center">
                  <dt>No change</dt>
                  <dd className="mt-1 text-base font-semibold text-story-ink">{percent(unchanged)}</dd>
                </div>
                <div className="text-right">
                  <dt>Higher</dt>
                  <dd className="mt-1 text-base font-semibold text-story-ink">{percent(residentsRise)}</dd>
                </div>
              </dl>
              <p className="mt-4 border-t border-story-grid pt-3 text-[0.8125rem] font-medium text-story-ink">
                Share of skipped questions on delegated topics
              </p>
              <div className="mt-2 flex justify-between gap-3 text-xs text-story-ink-2">
                <span><span className="mr-1.5 inline-block size-2 rounded-sm" style={{ background: DIVERGING.negative }} />Turned against</span>
                <span className="text-right"><span className="mr-1.5 inline-block size-2 rounded-sm" style={{ background: DIVERGING.positive }} />Became a match</span>
              </div>
              <ul className="mt-4 space-y-3.5">
                {rows.map((row) => (
                  <li key={row.label} className="last:border-t last:border-story-grid last:pt-3 last:font-semibold">
                    <p className="mb-1.5 text-xs text-story-ink-2">{row.label}</p>
                    <ChangeBars row={row} max={max} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <p className="sr-only" aria-live="polite">{formatLevel(level)} turnout</p>
    </div>
  );
}
