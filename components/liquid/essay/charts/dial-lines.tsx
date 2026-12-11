"use client";

import * as React from "react";

import { AxisX, AxisY, ChartTooltip, useElementWidth } from "@/components/story/chart";
import { formatLevel, formatTick, formatValue, type ValueFormat } from "@/lib/liquid/essay/arrangements";
import { INK } from "@/lib/story/palette";

export interface DialLine {
  key: string;
  label: string;
  color: string;
  /** One value per level, in the chart's level order; null for none. */
  values: Array<number | null>;
  dashed?: boolean;
  /** The middle 95% of cities at each level, drawn as a faint band. */
  band?: { low: Array<number | null>; high: Array<number | null> };
}

export interface DialLinesProps {
  /** Turnout levels as numbers (0.1 … 0.9), one per value. */
  levels: number[];
  lines: DialLine[];
  yDomain: [number, number];
  yTicks: number[];
  format: ValueFormat;
  /** The y axis's name, set above the plot. */
  yLabel: string;
  /** Horizontal reference lines with a label at the left. */
  references?: Array<{ y: number; label: string }>;
  height?: number;
  /** Most lines that still get end labels (default 4); above it, the legend alone. */
  maxEndLabels?: number;
  ariaLabel: string;
}

const LABEL_ROOM = 150;
/** Characters per end-label line at 12px, to fit LABEL_ROOM. */
const LABEL_CHARS = 20;
const LINE_HEIGHT = 13;
const LABEL_GAP = 3;

/** Splits a label into lines of at most LABEL_CHARS, at spaces. */
function wrapLabel(label: string): string[] {
  const lines: string[] = [];
  for (const word of label.split(" ")) {
    const last = lines[lines.length - 1];
    if (last !== undefined && `${last} ${word}`.length <= LABEL_CHARS) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/**
 * Pushes end labels apart so none overlap, keeping their order. Each label
 * is a block of `heights[i]` centred on its line's end; returns the centres.
 */
function spreadLabels(ys: number[], heights: number[], top: number, bottom: number): number[] {
  const order = ys.map((y, index) => ({ y, index, height: heights[index] })).sort((a, b) => a.y - b.y);
  const placed: number[] = [];
  order.forEach((item, rank) => {
    const previous = rank > 0 ? placed[rank - 1] + order[rank - 1].height / 2 + LABEL_GAP : -Infinity;
    placed.push(Math.max(item.y, previous + item.height / 2, top + item.height / 2));
  });
  // If the last label ran off the bottom, shift the stack back up.
  const last = order.length - 1;
  const overflow = last >= 0 ? placed[last] + order[last].height / 2 - bottom : 0;
  const shifted = overflow > 0 ? placed.map((y) => y - overflow) : placed;
  const out = new Array<number>(ys.length);
  order.forEach((item, rank) => {
    out[item.index] = shifted[rank];
  });
  return out;
}

/**
 * A measure across the turnout dial, one line per series, for the essay's
 * figures. A legend sits above the plot; with room, each line is also
 * labelled at its right end. Hovering reads every line at the nearest level.
 */
export function DialLines({
  levels,
  lines,
  yDomain,
  yTicks,
  format,
  yLabel,
  references = [],
  height = 300,
  maxEndLabels = 4,
  ariaLabel,
}: DialLinesProps) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = React.useState<number | null>(null);
  const clipId = React.useId();

  const endLabels = width >= 560 && lines.length <= maxEndLabels;
  const margin = { top: 28, right: endLabels ? LABEL_ROOM : 14, bottom: 36, left: 44 };
  const plotWidth = Math.max(60, width - margin.left - margin.right);
  const plotHeight = height - margin.top - margin.bottom;
  const first = levels[0];
  const last = levels[levels.length - 1];
  const x = (level: number) => ((level - first) / (last - first)) * plotWidth;
  const y = (value: number) =>
    plotHeight - ((value - yDomain[0]) / (yDomain[1] - yDomain[0])) * plotHeight;

  const path = (values: Array<number | null>) => {
    let d = "";
    let pen = false;
    values.forEach((value, index) => {
      if (value === null) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(levels[index]).toFixed(1)},${y(value).toFixed(1)}`;
      pen = true;
    });
    return d;
  };

  const band = (low: Array<number | null>, high: Array<number | null>) => {
    const upper: string[] = [];
    const lower: string[] = [];
    levels.forEach((level, index) => {
      const lo = low[index];
      const hi = high[index];
      if (lo === null || hi === null) return;
      upper.push(`${x(level).toFixed(1)},${y(hi).toFixed(1)}`);
      lower.unshift(`${x(level).toFixed(1)},${y(lo).toFixed(1)}`);
    });
    return upper.length ? `M${upper.join("L")}L${lower.join("L")}Z` : "";
  };

  const lastValue = (values: Array<number | null>) => {
    for (let index = values.length - 1; index >= 0; index -= 1) {
      const value = values[index];
      if (value !== null) return { index, value };
    }
    return null;
  };
  const ends = lines.map((line) => lastValue(line.values));
  const wrapped = lines.map((line) => wrapLabel(line.label));
  const labelYs = spreadLabels(
    ends.map((end) => (end ? y(end.value) : 0)),
    wrapped.map((parts) => parts.length * LINE_HEIGHT),
    0,
    plotHeight
  );

  const onMove = (event: React.PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - box.left;
    let nearest = 0;
    levels.forEach((level, index) => {
      if (Math.abs(x(level) - px) < Math.abs(x(levels[nearest]) - px)) nearest = index;
    });
    setHover(nearest);
  };

  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[0.8125rem] text-story-ink-2" aria-label="Legend">
        {lines.map((line) => (
          <li key={line.key} className="flex items-center gap-2">
            <svg width="22" height="10" aria-hidden="true">
              <line
                x1="1"
                x2="21"
                y1="5"
                y2="5"
                stroke={line.color}
                strokeWidth="2.5"
                strokeDasharray={line.dashed ? "5 3" : undefined}
                strokeLinecap="round"
              />
            </svg>
            {line.label}
          </li>
        ))}
      </ul>
      <div ref={ref} className="relative w-full">
        {width > 0 ? (
          <svg width={width} height={height} role="img" aria-label={ariaLabel} className="block overflow-visible">
            <defs>
              <clipPath id={clipId}>
                <rect x={-4} y={-4} width={plotWidth + 8} height={plotHeight + 8} />
              </clipPath>
            </defs>
            <g transform={`translate(${margin.left},${margin.top})`}>
              <text x={-margin.left} y={-14} fontSize={12} fill={INK.muted}>
                {yLabel}
              </text>
              <AxisY y={y} ticks={yTicks} width={plotWidth} format={(tick) => formatTick(tick, format)} />
              <AxisX
                x={x}
                ticks={levels.filter((level) => Math.round(level * 100) % 10 === 0)}
                y={plotHeight}
                format={formatLevel}
                label="Average turnout"
                width={plotWidth}
              />
              {references.map((reference) => (
                <g key={reference.label}>
                  <line
                    x1={0}
                    x2={plotWidth}
                    y1={y(reference.y)}
                    y2={y(reference.y)}
                    stroke={INK.secondary}
                    strokeWidth={1}
                    strokeDasharray="2 3"
                  />
                  <text x={4} y={y(reference.y) - 6} fontSize={12} fill={INK.secondary}>
                    {reference.label}
                  </text>
                </g>
              ))}
              <g clipPath={`url(#${clipId})`}>
              {lines.map((line) =>
                line.band ? (
                  <path key={`${line.key}-band`} d={band(line.band.low, line.band.high)} fill={line.color} opacity={0.12} />
                ) : null
              )}
              {lines.map((line) => (
                <path
                  key={line.key}
                  d={path(line.values)}
                  fill="none"
                  stroke={line.color}
                  strokeWidth={2}
                  strokeDasharray={line.dashed ? "6 4" : undefined}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}
              </g>
              {endLabels
                ? lines.map((line, index) => {
                    const end = ends[index];
                    if (!end) return null;
                    return (
                      <text
                        key={`${line.key}-label`}
                        y={labelYs[index] - ((wrapped[index].length - 1) * LINE_HEIGHT) / 2}
                        fontSize={12}
                        fill={INK.primary}
                      >
                        {wrapped[index].map((part, row) => (
                          <tspan key={row} x={x(levels[end.index]) + 10} dy={row === 0 ? "0.32em" : LINE_HEIGHT}>
                            {part}
                          </tspan>
                        ))}
                      </text>
                    );
                  })
                : null}
              {hover !== null ? (
                <g pointerEvents="none">
                  <line
                    x1={x(levels[hover])}
                    x2={x(levels[hover])}
                    y1={0}
                    y2={plotHeight}
                    stroke={INK.axis}
                    strokeWidth={1}
                  />
                  {lines.map((line) => {
                    const value = line.values[hover];
                    if (value === null) return null;
                    return (
                      <circle
                        key={line.key}
                        cx={x(levels[hover])}
                        cy={y(value)}
                        r={4.5}
                        fill={line.color}
                        stroke={INK.surface}
                        strokeWidth={2}
                      />
                    );
                  })}
                </g>
              ) : null}
              <rect
                width={plotWidth}
                height={plotHeight}
                fill="transparent"
                onPointerMove={onMove}
                onPointerLeave={() => setHover(null)}
              />
            </g>
          </svg>
        ) : (
          <div style={{ height }} />
        )}
        {hover !== null && width > 0 ? (
          <ChartTooltip x={margin.left + x(levels[hover])} y={margin.top + plotHeight / 2} width={width}>
            <p className="mb-1 font-medium">{formatLevel(levels[hover])} turnout</p>
            {lines.map((line) => {
              const value = line.values[hover];
              return (
                <p key={line.key} className="flex justify-between gap-4 tabular-nums">
                  <span className="text-story-ink-2">{line.label}</span>
                  <span>{value === null ? "—" : formatValue(value, format)}</span>
                </p>
              );
            })}
          </ChartTooltip>
        ) : null}
      </div>
    </div>
  );
}
