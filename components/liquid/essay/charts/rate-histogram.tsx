"use client";

import * as React from "react";

import { TurnoutSelect } from "@/components/liquid/essay/charts/level-toggle";
import { formatValue } from "@/lib/liquid/essay/arrangements";
import { SEQUENTIAL } from "@/lib/story/palette";

export interface RateLevel {
  level: number;
  counts: number[];
  residents: number;
}

/** The end bins use the same strict cutoffs as the examples in the essay. */
export function RateHistogram({ levels, initial }: { levels: RateLevel[]; initial: number }) {
  const [level, setLevel] = React.useState(initial);
  const { counts, residents } = levels.find((entry) => entry.level === level) ?? levels[0];
  const peak = Math.ceil(Math.max(...counts) / 20) * 20;
  const groups = [
    { label: "Under 10%", count: counts[0] },
    { label: "10% to 90%", count: residents - counts[0] - counts[9] },
    { label: "Over 90%", count: counts[9] },
  ];

  return (
    <div className="@container tabular-nums text-story-ink">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">How often do residents vote?</h3>
        <TurnoutSelect levels={levels.map((entry) => entry.level)} value={level} onChange={setLevel} />
      </div>
      <p className="mt-5 text-xs text-story-muted">Number of residents</p>
      <div className="mt-6 ml-8">
        <div className="relative h-44 border-b border-story-axis" role="img"
          aria-label={`Residents in each ten-point voting rate interval from lowest to highest: ${counts.join(", ")}.`}>
          {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
            <div key={tick} className="absolute inset-x-0 border-t border-story-grid" style={{ bottom: `${tick * 100}%` }}>
              <span className="absolute right-full mr-2 -translate-y-1/2 text-xs text-story-muted">{tick * peak}</span>
            </div>
          ))}
          <div className="absolute inset-0 grid grid-cols-10 items-end gap-px @sm:gap-1">
            {counts.map((count, index) => (
              <div key={index} className="relative rounded-t-sm motion-safe:transition-[height] motion-safe:duration-200"
                style={{ height: `${(count / peak) * 100}%`, background: index === 0 || index === 9 ? SEQUENTIAL[600] : SEQUENTIAL[300] }}>
                <span className="absolute bottom-full left-1/2 mb-0.5 -translate-x-1/2 bg-story-surface px-px text-[0.6875rem] font-medium @sm:text-xs">
                  {count}
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="relative mt-1 flex justify-between text-[0.6875rem] text-story-muted @sm:text-xs">
          <span className="absolute left-1/2 -translate-x-1/2 @min-[19rem]:hidden">50%</span>
          {[0, 20, 40, 60, 80, 100].map((tick) => (
            <span key={tick} className={tick === 0 || tick === 100 ? "relative w-0" : "relative hidden w-0 @min-[19rem]:block"}>
              <span className={tick === 0 ? "absolute" : tick === 100 ? "absolute right-0" : "absolute -translate-x-1/2"}>{tick}%</span>
            </span>
          ))}
        </div>
        <p className="pt-6 text-center text-xs text-story-muted">Resident’s voting rate</p>
      </div>
      <dl aria-live="polite" className="mt-4 grid grid-cols-3 gap-1 border-t border-story-grid pt-3 text-center text-xs text-story-muted">
        {groups.map(({ label, count }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="mt-1 text-base font-semibold text-story-ink">{formatValue(count / residents, "percent")}</dd>
            <dd>{count} of {residents}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
