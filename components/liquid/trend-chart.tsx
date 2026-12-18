"use client";

import { useState } from "react";
import { AxisY, useElementWidth } from "@/components/story/chart";
import { INK, seriesColor } from "@/lib/story/palette";
import { ago } from "./people";

export type TrendPoint = {
  /** Days before today; larger is further back. */
  daysAgo: number;
  value: number;
  /** What this point is, for the tooltip and the table: a ballot's name. */
  label: string;
};

type Props = {
  /** Names the series; a single series needs no legend. */
  title: string;
  /** Oldest first. */
  points: TrendPoint[];
  format: (value: number) => string;
  wholeNumbers?: boolean;
  tableOpen?: boolean;
  onTableChange?: (open: boolean) => void;
};

const HEIGHT = 240;
const PAD = { top: 16, right: 12, bottom: 30, left: 50 };

/** Round a maximum up to a tidy axis top with three even steps below it. */
function axisTop(max: number): number {
  if (max <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 2.5, 5, 10].find((candidate) => candidate * magnitude >= max) ?? 10;
  return step * magnitude;
}

/**
 * One stat over time, one point per closed ballot. Time runs left to right
 * on a true scale, so ballots that closed close together sit close together.
 * Hovering or focusing the plot reads out the nearest point; the same
 * numbers are in the table underneath.
 */
export function TrendChart({ title, points, format, wholeNumbers, tableOpen, onTableChange }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const [chart, measured] = useElementWidth<HTMLDivElement>();
  // Match the plotting area to the panel so mobile labels stay at reading size.
  const width = measured || 720;

  if (points.length < 2) {
    return (
      <p className="text-sm text-muted-foreground">
        Not enough closed ballots to draw {title.toLowerCase()} over time.
      </p>
    );
  }

  const oldest = points[0].daysAgo;
  const newest = points[points.length - 1].daysAgo;
  const maximum = axisTop(Math.max(...points.map((point) => point.value)));
  const top = wholeNumbers ? Math.ceil(maximum) : maximum;
  const plotWidth = width - PAD.left - PAD.right;
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const x = (daysAgo: number) =>
    PAD.left + ((oldest - daysAgo) / Math.max(oldest - newest, 1)) * plotWidth;
  const y = (value: number) => PAD.top + plotHeight - (value / top) * plotHeight;
  const line = points.map((point) => `${x(point.daysAgo)},${y(point.value)}`).join(" ");
  const ticks = wholeNumbers && top === 1 ? [0, 1] : [0, wholeNumbers ? Math.floor(top / 2) : top / 2, top];
  const shown = active === null ? null : points[active];

  const nearest = (clientX: number, bounds: DOMRect) => {
    const at = ((clientX - bounds.left) / bounds.width) * width;
    let best = 0;
    points.forEach((point, index) => {
      if (Math.abs(x(point.daysAgo) - at) < Math.abs(x(points[best].daysAgo) - at)) best = index;
    });
    setActive(best);
  };

  return (
    <figure className="@container space-y-3">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="text-base font-semibold">{title}, by ballot</span>
        <span className="text-xs tabular-nums text-muted-foreground" aria-live="polite">
          {shown
            ? `${shown.label} · ${ago(shown.daysAgo)} · ${format(shown.value)}`
            : "Point at the chart for a ballot's value"}
        </span>
      </figcaption>
      <div ref={chart}>
        <svg
          viewBox={`0 0 ${width} ${HEIGHT}`}
          className="h-auto w-full touch-pan-y select-none"
          role="img"
          aria-label={`${title} for each of ${points.length} closed ballots, from ${ago(oldest)} to ${ago(newest)}`}
          onPointerMove={(event) => nearest(event.clientX, event.currentTarget.getBoundingClientRect())}
          onPointerLeave={() => setActive(null)}
        >
          <g transform={`translate(${PAD.left},0)`}>
            <AxisY y={y} ticks={ticks} format={format} width={plotWidth} />
          </g>
          <text x={PAD.left} y={HEIGHT - 8} fill={INK.muted} fontSize={12}>
            {ago(oldest)}
          </text>
          <text
            x={width - PAD.right}
            y={HEIGHT - 8}
            textAnchor="end"
            fill={INK.muted}
            fontSize={12}
          >
            {ago(newest)}
          </text>

          {shown && (
            <line
              x1={x(shown.daysAgo)}
              x2={x(shown.daysAgo)}
              y1={PAD.top}
              y2={PAD.top + plotHeight}
              stroke={INK.axis}
              strokeDasharray="3 3"
              strokeWidth="1"
            />
          )}
          <polyline
            points={line}
            fill="none"
            stroke={seriesColor(0)}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {points.map((point, index) => (
            <circle
              key={`${point.label}-${point.daysAgo}`}
              cx={x(point.daysAgo)}
              cy={y(point.value)}
              r={index === active ? 6 : 4.5}
              fill={index === active ? INK.primary : seriesColor(0)}
              stroke={INK.surface}
              strokeWidth="2"
            />
          ))}
        </svg>
      </div>
      <details className="text-sm" open={tableOpen} onToggle={(e) => {
        if (onTableChange && e.currentTarget.open !== tableOpen) onTableChange(e.currentTarget.open);
      }}>
        <summary className="liquid-label cursor-pointer hover:text-foreground">
          View as a table
        </summary>
        <table className="mt-2 w-full text-left text-sm">
          <thead>
            <tr className="liquid-label">
              <th className="py-1 pr-4 font-normal">Ballot</th>
              <th className="py-1 pr-4 font-normal">Closed</th>
              <th className="py-1 text-right font-normal" aria-label={title}>
                <span className="hidden @min-[32rem]:inline">{title}</span>
                <span className="@min-[32rem]:hidden">Value</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={`${point.label}-${point.daysAgo}`} className="border-t">
                <td className="py-1 pr-4">{point.label}</td>
                <td className="py-1 pr-4 text-muted-foreground">{ago(point.daysAgo)}</td>
                <td className="py-1 text-right tabular-nums">{format(point.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
