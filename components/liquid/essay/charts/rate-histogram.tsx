"use client";

import * as React from "react";

import { ChoiceRow } from "@/components/liquid/essay/charts/level-toggle";
import { formatLevel } from "@/lib/liquid/essay/arrangements";
import { SEQUENTIAL } from "@/lib/story/palette";

export interface RateLevel {
  level: number;
  /** Residents per bin of voting rate, bins of equal width from 0 to 1. */
  counts: number[];
  /** Residents in all. */
  residents: number;
  /** Share of residents voting on under one question in ten. */
  rare: number;
  /** Share voting on more than nine in ten. */
  frequent: number;
}

/** How many residents vote at each rate, at a chosen level of the dial. */
export function RateHistogram({ levels, initial }: { levels: RateLevel[]; initial: number }) {
  const [level, setLevel] = React.useState(initial);
  const [hover, setHover] = React.useState<number | null>(null);
  const current = levels.find((entry) => entry.level === level) ?? levels[0];
  const bins = current.counts.length;
  const peak = Math.max(...levels.flatMap((entry) => entry.counts));
  const binLabel = (index: number) => `${Math.round((index / bins) * 100)}–${Math.round(((index + 1) / bins) * 100)}%`;

  return (
    <div>
      <ChoiceRow
        label="Average turnout"
        options={levels.map((entry) => entry.level)}
        value={level}
        onChange={setLevel}
        format={formatLevel}
      />
      <p className="mt-4 text-[0.8125rem] text-story-ink-2">
        {Math.round(current.rare * 100)}% of residents vote on under one question in ten;{" "}
        {Math.round(current.frequent * 100)}% vote on more than nine in ten.
      </p>
      <div className="relative mt-4">
        <p className="mb-2 text-xs text-story-muted">Residents</p>
        <div className="flex h-48 items-end gap-[2px] border-b border-story-axis" onPointerLeave={() => setHover(null)}>
          {current.counts.map((count, index) => (
            <div
              key={index}
              className="relative flex h-full flex-1 items-end"
              onPointerEnter={() => setHover(index)}
            >
              <div
                className="w-full rounded-t-[3px] transition-[height] duration-300"
                style={{
                  height: `${(count / peak) * 100}%`,
                  background: hover === index ? SEQUENTIAL[600] : SEQUENTIAL[400],
                }}
              />
              {hover === index ? (
                <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 w-max -translate-x-1/2 rounded-md bg-story-surface px-2 py-1 text-xs text-story-ink shadow-md ring-1 ring-story-rule">
                  {count} residents vote on {binLabel(index)} of questions
                </div>
              ) : null}
            </div>
          ))}
        </div>
        <div className="relative mt-1 h-4 text-[0.6875rem] text-story-muted tabular-nums" aria-hidden="true">
          {[0, 25, 50, 75, 100].map((tick) => (
            <span
              key={tick}
              className="absolute top-0"
              style={{
                left: `${tick}%`,
                transform: tick === 0 ? "none" : tick === 100 ? "translateX(-100%)" : "translateX(-50%)",
              }}
            >
              {tick}%
            </span>
          ))}
        </div>
        <p className="mt-1 text-right text-xs text-story-muted">Share of questions a resident votes on</p>
      </div>
    </div>
  );
}
