"use client";

import * as React from "react";

import { TurnoutSelect } from "@/components/liquid/essay/charts/level-toggle";
import { AxisX, AxisY, useElementWidth } from "@/components/story/chart";
import { formatLevel, formatTick, formatValue } from "@/lib/liquid/essay/arrangements";
import { INK } from "@/lib/story/palette";

export type DesignKey = "proxy" | "judged" | "topic" | "perfect_proxy" | "perfect_topic";

export interface DesignStyle {
  label: string;
  short: string;
  color: string;
  /** Perfect-information designs are drawn hollow. */
  hollow: boolean;
}

export interface DesignPoint {
  /** Different people a delegating resident's topics go to. */
  people: number;
  fidelity: number;
}

export interface ManyLevel {
  level: number;
  points: Record<DesignKey, DesignPoint>;
}

const GROUPS: { label: string; designs: DesignKey[] }[] = [
  { label: "Voting records", designs: ["proxy", "judged", "topic"] },
  { label: "Perfect information", designs: ["perfect_proxy", "perfect_topic"] },
];
const TICKS = [0.6, 0.65, 0.7, 0.75, 0.8];
const HEIGHT = 248;
const y = (value: number) => ((0.82 - value) / 0.22) * HEIGHT;

export function OneOrManyChart({
  levels,
  styles,
  initial,
}: {
  levels: ManyLevel[];
  styles: Record<DesignKey, DesignStyle>;
  initial: number;
}) {
  const [level, setLevel] = React.useState(initial);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const { points } = levels.find((entry) => entry.level === level) ?? levels[0];
  const span = Math.max(32, width - 50);
  const x = (people: number) => 16 + ((people - 1) / 7) * (span - 32);

  return (
    <div className="tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-story-ink">One stand-in or many?</h3>
        <TurnoutSelect levels={levels.map((entry) => entry.level)} value={level} onChange={setLevel} />
      </div>
      <p className="mt-3 text-[0.8125rem] text-story-ink-2">
        A proxy covers all topics. When choosing one person per topic, residents can judge
        candidates on that topic alone or use evidence from all topics.
      </p>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[0.8125rem] text-story-ink-2" aria-label="How residents choose">
        {GROUPS.map(({ label }, index) => (
          <li key={label} className="flex items-center gap-2">
            <svg width="26" height="12" aria-hidden="true">
              <line x1="1" x2="25" y1="6" y2="6" stroke={INK.muted} strokeWidth={1.5} strokeDasharray={index ? "4 3" : undefined} />
              <circle cx={13} cy={6} r={4} fill={index ? INK.surface : INK.secondary} stroke={INK.secondary} strokeWidth={2} />
            </svg>
            {label}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-story-muted">Stand-in fidelity on skipped questions</p>
      <div ref={ref} className="mt-1 h-[304px]">
        {width > 0 && (
          <svg
            width={width}
            height={304}
            role="img"
            aria-label={`Stand-in fidelity by number of people chosen at ${formatLevel(level)} turnout. Values in the table below.`}
            className="block"
          >
            <g transform="translate(40,10)">
              <AxisY y={y} ticks={TICKS} width={span} format={(tick) => formatTick(tick, "percent")} />
              <AxisX x={x} ticks={[1, 2, 3, 4, 5, 6, 7, 8]} y={HEIGHT} />
              <text x={span / 2} y={HEIGHT + 38} fill={INK.muted} textAnchor="middle" fontSize={12}>
                People chosen per resident
              </text>
              {GROUPS.map(({ label, designs }) => (
                <polyline
                  key={label}
                  points={designs.map((key) => `${x(points[key].people)},${y(points[key].fidelity)}`).join(" ")}
                  fill="none"
                  stroke={INK.muted}
                  strokeWidth={1.5}
                  strokeDasharray={styles[designs[0]].hollow ? "5 4" : undefined}
                />
              ))}
              {GROUPS.flatMap(({ designs }) => designs.map((key) => {
                const { people, fidelity } = points[key];
                const { short, hollow, color } = styles[key];
                const cx = x(people);
                const cy = y(fidelity);
                // Only the record-based proxy sits near another dot on both axes.
                const labelX = key === "proxy" ? cx + 10 : Math.max(21, Math.min(cx, span - 30));
                return (
                  <g key={key}>
                    <circle cx={cx} cy={cy} r={5.5} fill={hollow ? INK.surface : color} stroke={hollow ? color : INK.surface} strokeWidth={2} />
                    <text
                      x={labelX}
                      y={cy + (hollow ? -12 : key === "proxy" ? -4 : 21)}
                      fontSize={12}
                      fill={INK.primary}
                      textAnchor={key === "proxy" ? "start" : "middle"}
                      stroke={INK.surface}
                      strokeWidth={4}
                      strokeLinejoin="round"
                      paintOrder="stroke"
                    >
                      {short}
                    </text>
                  </g>
                );
              }))}
            </g>
          </svg>
        )}
      </div>
      <table className="mt-3 w-full text-right text-[0.8125rem] text-story-ink-2" aria-live="polite">
        <caption className="sr-only">People chosen and stand-in fidelity at {formatLevel(level)} turnout</caption>
        <thead className="text-xs text-story-muted">
          <tr>
            <th scope="col" className="pb-1.5 text-left font-normal">Choice</th>
            <th scope="col" className="w-[20%] pb-1.5 pl-1 font-normal">People</th>
            <th scope="col" className="w-[20%] pb-1.5 pl-1 font-normal">Fidelity</th>
          </tr>
        </thead>
        {GROUPS.map(({ designs, label }) => (
          <tbody key={label} className="border-t border-story-grid">
            <tr><th scope="rowgroup" colSpan={3} className="pt-2 pb-1 text-left font-medium text-story-ink">{label}</th></tr>
            {designs.map((key) => {
              const { people, fidelity } = points[key];
              const { color, hollow } = styles[key];
              return (
                <tr key={key}>
                  <th scope="row" className="py-1 text-left font-normal">
                    <span
                      aria-hidden="true"
                      className="mr-2 inline-block size-2.5 rounded-full border-2"
                      style={{ borderColor: color, backgroundColor: hollow ? INK.surface : color }}
                    />
                    {styles[key].label}
                  </th>
                  <td>{formatValue(people, "count")}</td>
                  <td className="font-semibold text-story-ink">{formatValue(fidelity, "percent")}</td>
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </div>
  );
}
