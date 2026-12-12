"use client";

import * as React from "react";

import { TurnoutSelect } from "@/components/liquid/essay/charts/level-toggle";
import { AxisY, useElementWidth } from "@/components/story/chart";
import { formatLevel, formatTick, formatValue } from "@/lib/liquid/essay/arrangements";
import { INK } from "@/lib/story/palette";

/** A step's mean change and the middle 95% of cities, as shares (0.129 = 12.9 points). */
export interface StepChange {
  mean: number;
  low: number;
  high: number;
}

export interface StepsLevel {
  level: number;
  /** Representative democracy with direct voting: the shared starting point. */
  start: number;
  /** Personal proxy, then one per topic, choosing from voting records. */
  record: [number, number];
  /** The same two with perfect information. */
  perfect: [number, number];
  changes: { record: [StepChange, StepChange]; perfect: [StepChange, StepChange] };
}

export interface StepsColumn {
  label: string;
  short: string;
  color: string;
}

const HEIGHT = 204;
const TICKS = [0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85];
const y = (value: number) => ((0.85 - value) / 0.3) * HEIGHT;
const percent = (value: number) => formatValue(value, "percent");
const CONDITIONS = [
  { key: "record", label: "Voting records" },
  { key: "perfect", label: "Perfect information" },
] as const;

export function TwoStepsChart({
  levels,
  columns,
  initial,
}: {
  levels: StepsLevel[];
  columns: [StepsColumn, StepsColumn, StepsColumn];
  initial: number;
}) {
  const [level, setLevel] = React.useState(initial);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const data = levels.find((entry) => entry.level === level) ?? levels[0];
  const span = Math.max(1, width - 48);
  const inset = Math.min(66, span / 6);
  const x = (i: number) => inset + ((span - 2 * inset) * i) / 2;
  const summary = CONDITIONS.map(({ key, label }) =>
    `${label}, personal proxy ${percent(data[key][0])}, one per topic ${percent(data[key][1])}.`
  ).join(" ");

  return (
    <div className="@container tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-story-ink">Two steps from a representative</h3>
        <TurnoutSelect levels={levels.map((entry) => entry.level)} value={level} onChange={setLevel} />
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[0.8125rem] text-story-ink-2" aria-label="How residents choose">
        {CONDITIONS.map(({ key, label }) => (
          <li key={key} className="flex items-center gap-2">
            <svg width="26" height="12" aria-hidden="true">
              <line x1="1" x2="25" y1="6" y2="6" stroke={INK.muted} strokeWidth={1.5} strokeDasharray={key === "perfect" ? "4 3" : undefined} />
              <circle cx={13} cy={6} r={4} fill={key === "perfect" ? INK.surface : INK.secondary} stroke={INK.secondary} strokeWidth={2} />
            </svg>
            {label}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-story-muted">Stand-in fidelity on skipped questions</p>
      <div ref={ref} className="mt-1 h-[250px]">
        {width > 0 && (
          <svg
            width={width}
            height={250}
            role="img"
            aria-label={`Stand-in fidelity at ${formatLevel(level)} turnout. Representative ${percent(data.start)}. ${summary}`}
            className="block"
          >
            <g transform="translate(40,12)">
              <AxisY y={y} ticks={TICKS} width={span} format={(tick) => formatTick(tick, "percent")} />
              {CONDITIONS.map(({ key }) => (
                <polyline
                  key={key}
                  points={[data.start, ...data[key]].map((value, i) => `${x(i)},${y(value)}`).join(" ")}
                  fill="none"
                  stroke={INK.muted}
                  strokeWidth={1.5}
                  strokeDasharray={key === "perfect" ? "5 4" : undefined}
                />
              ))}
              {columns.map(({ color, label, short }, i) => (
                <g key={label} transform={`translate(${x(i)},0)`} textAnchor="middle" fontSize={12}>
                  <text y={HEIGHT + 23} fill={INK.secondary}>{width < 410 ? short : label}</text>
                  {CONDITIONS.map(({ key }) => {
                    const hollow = key === "perfect";
                    if (i === 0 && hollow) return null;
                    const value = i === 0 ? data.start : data[key][i - 1];
                    return (
                      <g key={key} transform={`translate(0,${y(value)})`}>
                        <circle r={5.5} fill={hollow ? INK.surface : color} stroke={hollow ? color : INK.surface} strokeWidth={2} />
                        <text
                          y={hollow ? -12 : 21}
                          fill={INK.primary}
                          stroke={INK.surface}
                          strokeWidth={4}
                          strokeLinejoin="round"
                          paintOrder="stroke"
                        >
                          {percent(value)}
                        </text>
                      </g>
                    );
                  })}
                </g>
              ))}
            </g>
          </svg>
        )}
      </div>
      <div className="mt-2 grid gap-x-6 gap-y-4 @min-[36rem]:grid-cols-2" aria-live="polite" aria-atomic="true">
        {["1. Choose a personal proxy", "2. Choose by topic instead"].map((name, step) => (
          <div key={name} className="border-t border-story-grid pt-3">
            <h4 className="text-[0.8125rem] font-semibold text-story-ink">{name}</h4>
            <dl className="mt-2 space-y-1.5 text-[0.8125rem] text-story-ink-2">
              {CONDITIONS.map(({ key, label }) => (
                <div key={key} className="flex flex-wrap justify-between gap-x-2">
                  <dt>{label}</dt>
                  <dd className="font-semibold text-story-ink">{formatValue(data.changes[key][step].mean, "points")}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
      <details className="mt-4 text-xs text-story-muted">
        <summary className="cursor-pointer hover:text-story-ink">Ranges for the middle 95% of cities</summary>
        <div className="mt-2 grid gap-x-6 gap-y-3 @min-[36rem]:grid-cols-2">
          {["Step 1", "Step 2"].map((name, step) => (
            <div key={name}>
              <p className="font-semibold text-story-ink-2">{name}</p>
              {CONDITIONS.map(({ key, label }) => {
                const { low, high } = data.changes[key][step];
                return (
                  <p key={key} className="mt-1 flex flex-wrap justify-between gap-x-2">
                    {label}<span>{formatValue(low, "points")} to {formatValue(high, "points")}</span>
                  </p>
                );
              })}
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
