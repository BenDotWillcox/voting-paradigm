"use client";

import * as React from "react";

import { ChoiceRow } from "@/components/liquid/essay/charts/level-toggle";
import { AxisY, ChartTooltip, useElementWidth } from "@/components/story/chart";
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
  /** The column's name on narrow screens, one string per line. */
  narrow: string[];
  color: string;
}

const HEIGHT = 300;
const Y_DOMAIN: [number, number] = [0.55, 0.85];
const Y_TICKS = [0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85];
const LABEL_CHARS = 18;

function wrap(label: string): string[] {
  const lines: string[] = [];
  for (const word of label.split(" ")) {
    const last = lines[lines.length - 1];
    if (last !== undefined && `${last} ${word}`.length <= LABEL_CHARS) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

type HoverPoint = { column: number; condition: "record" | "perfect" | "start" };

/**
 * The ladder from representative democracy with direct voting to a personal
 * proxy (step 1) and then to one stand-in per topic (step 2), choosing from
 * records (filled) and with perfect information (hollow). Each point wears
 * its arrangement's colour; the step sizes are written out below the plot.
 */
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
  const [hover, setHover] = React.useState<HoverPoint | null>(null);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const data = levels.find((entry) => entry.level === level) ?? levels[0];

  const margin = { top: 28, right: 16, bottom: 48, left: 44 };
  const plotWidth = Math.max(120, width - margin.left - margin.right);
  const plotHeight = HEIGHT - margin.top - margin.bottom;
  const narrow = plotWidth < 360;
  const x = (column: number) => (plotWidth * (column * 2 + 1)) / 6;
  const y = (value: number) => plotHeight - ((value - Y_DOMAIN[0]) / (Y_DOMAIN[1] - Y_DOMAIN[0])) * plotHeight;

  const recordValues = [data.start, ...data.record];
  const perfectValues = [data.start, ...data.perfect];
  const path = (values: number[]) =>
    values.map((value, column) => `${column === 0 ? "M" : "L"}${x(column).toFixed(1)},${y(value).toFixed(1)}`).join("");

  const hovered =
    hover === null
      ? null
      : {
          ...hover,
          value: hover.condition === "perfect" ? perfectValues[hover.column] : recordValues[hover.column],
        };

  const stepNames = ["Step 1: you choose your stand-in", "Step 2: a different one for each topic"];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <ChoiceRow
          label="Turnout"
          options={levels.map((entry) => entry.level)}
          value={level}
          onChange={setLevel}
          format={formatLevel}
        />
        <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-[0.8125rem] text-story-ink-2" aria-label="Legend">
          <li className="flex items-center gap-2">
            <svg width="26" height="12" aria-hidden="true">
              <line x1="1" x2="25" y1="6" y2="6" stroke={INK.muted} strokeWidth="1.5" />
              <circle cx="13" cy="6" r="4.5" fill={INK.secondary} />
            </svg>
            Choosing from voting records
          </li>
          <li className="flex items-center gap-2">
            <svg width="26" height="12" aria-hidden="true">
              <line x1="1" x2="25" y1="6" y2="6" stroke={INK.muted} strokeWidth="1.5" strokeDasharray="4 3" />
              <circle cx="13" cy="6" r="4" fill={INK.surface} stroke={INK.secondary} strokeWidth="2" />
            </svg>
            With perfect information
          </li>
        </ul>
      </div>

      <div ref={ref} className="relative w-full">
        {width > 0 ? (
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={`At ${formatLevel(level)} turnout: representative democracy with direct voting ${formatValue(data.start, "percent")}; personal proxy ${formatValue(data.record[0], "percent")} from records and ${formatValue(data.perfect[0], "percent")} with perfect information; one per topic ${formatValue(data.record[1], "percent")} from records and ${formatValue(data.perfect[1], "percent")} with perfect information`}
            className="block overflow-visible"
          >
            <g transform={`translate(${margin.left},${margin.top})`}>
              <text x={-margin.left} y={-14} fontSize={12} fill={INK.muted}>
                Stand-in fidelity
              </text>
              <AxisY y={y} ticks={Y_TICKS} width={plotWidth} format={(tick) => formatTick(tick, "percent")} />
              <line x1={0} x2={plotWidth} y1={plotHeight} y2={plotHeight} stroke={INK.axis} strokeWidth={1} />
              {columns.map((column, index) => (
                <text
                  key={column.label}
                  y={plotHeight + 18}
                  fontSize={narrow ? 11 : 12}
                  fill={INK.secondary}
                  textAnchor="middle"
                >
                  {(narrow ? column.narrow : wrap(column.label)).map((part, row) => (
                    <tspan key={row} x={x(index)} dy={row === 0 ? 0 : 14}>
                      {part}
                    </tspan>
                  ))}
                </text>
              ))}

              <path d={path(perfectValues)} fill="none" stroke={INK.muted} strokeWidth={1.5} strokeDasharray="5 4" />
              <path d={path(recordValues)} fill="none" stroke={INK.muted} strokeWidth={1.5} />

              {[1, 2].map((column) => (
                <g key={`perfect-${column}`}>
                  <circle
                    cx={x(column)}
                    cy={y(perfectValues[column])}
                    r={6}
                    fill={INK.surface}
                    stroke={columns[column].color}
                    strokeWidth={2.5}
                  />
                  <text
                    x={x(column)}
                    y={y(perfectValues[column]) - 12}
                    fontSize={12}
                    fill={INK.primary}
                    textAnchor="middle"
                    className="tabular-nums"
                  >
                    {formatValue(perfectValues[column], "percent")}
                  </text>
                </g>
              ))}
              {[0, 1, 2].map((column) => (
                <g key={`record-${column}`}>
                  <circle
                    cx={x(column)}
                    cy={y(recordValues[column])}
                    r={6}
                    fill={columns[column].color}
                    stroke={INK.surface}
                    strokeWidth={2}
                  />
                  <text
                    x={x(column)}
                    y={y(recordValues[column]) + 22}
                    fontSize={12}
                    fill={INK.primary}
                    textAnchor="middle"
                    className="tabular-nums"
                  >
                    {formatValue(recordValues[column], "percent")}
                  </text>
                </g>
              ))}

              {[0, 1, 2].flatMap((column) =>
                (column === 0 ? (["start"] as const) : (["record", "perfect"] as const)).map((condition) => (
                  <circle
                    key={`${condition}-${column}`}
                    cx={x(column)}
                    cy={y(condition === "perfect" ? perfectValues[column] : recordValues[column])}
                    r={14}
                    fill="transparent"
                    onPointerEnter={() => setHover({ column, condition })}
                    onPointerLeave={() => setHover(null)}
                  />
                ))
              )}
            </g>
          </svg>
        ) : (
          <div style={{ height: HEIGHT }} />
        )}
        {hovered && width > 0 ? (
          <ChartTooltip x={margin.left + x(hovered.column)} y={margin.top + y(hovered.value)} width={width}>
            <p className="font-medium">{columns[hovered.column].label}</p>
            <p className="text-story-ink-2">
              {hovered.condition === "start"
                ? "The starting point"
                : hovered.condition === "record"
                  ? "Choosing from voting records"
                  : "With perfect information"}
            </p>
            <p className="mt-1 tabular-nums">
              {formatValue(hovered.value, "percent")} stand-in fidelity at {formatLevel(level)} turnout
            </p>
          </ChartTooltip>
        ) : null}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {stepNames.map((name, step) => (
          <div key={name} className="rounded-md px-4 py-3 ring-1 ring-story-grid">
            <p className="text-[0.8125rem] font-semibold text-story-ink">{name}</p>
            <dl className="mt-1.5 space-y-1 text-[0.8125rem] text-story-ink-2">
              {(["record", "perfect"] as const).map((condition) => {
                const change = data.changes[condition][step];
                return (
                  <div key={condition} className="flex flex-wrap justify-between gap-x-3">
                    <dt>{condition === "record" ? "Choosing from records" : "Perfect information"}</dt>
                    <dd className="tabular-nums">
                      <span className="font-semibold text-story-ink">{formatValue(change.mean, "points")}</span>
                      <span className="text-story-muted">
                        {" "}
                        (95% of cities: {formatValue(change.low, "points")} to {formatValue(change.high, "points")})
                      </span>
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>
        ))}
      </div>
    </div>
  );
}
