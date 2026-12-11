"use client";

import * as React from "react";

import { AxisX, AxisY, useElementWidth } from "@/components/story/chart";
import { INK, seriesColor } from "@/lib/story/palette";

export interface ThresholdRow {
  threshold: number;
  sent: number;
  delegable: number;
  falseDelegations: number;
  falseKeeps: number;
  coverage: number | null;
}

/**
 * What moving the router's threshold trades: false delegations against
 * false keeps, recounted from the recorded scores at each step.
 */
export function ThresholdChart({ rows, operating }: { rows: ThresholdRow[]; operating: number }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [index, setIndex] = React.useState(() => Math.max(0, rows.findIndex((row) => row.threshold === operating)));
  const row = rows[index];
  const height = 240;
  const margin = { top: 16, right: 16, bottom: 36, left: 40 };
  const plotWidth = Math.max(60, width - margin.left - margin.right);
  const plotHeight = height - margin.top - margin.bottom;
  const peak = Math.max(...rows.flatMap((entry) => [entry.falseDelegations, entry.falseKeeps]));
  const top = Math.ceil(peak / 20) * 20;
  const x = (threshold: number) => threshold * plotWidth;
  const y = (count: number) => plotHeight - (count / top) * plotHeight;
  const lines = [
    { key: "falseDelegations" as const, label: "False delegations", color: seriesColor(1) },
    { key: "falseKeeps" as const, label: "False keeps", color: seriesColor(6) },
  ];
  const path = (key: "falseDelegations" | "falseKeeps") =>
    rows.map((entry, position) => `${position ? "L" : "M"}${x(entry.threshold).toFixed(1)},${y(entry[key]).toFixed(1)}`).join("");
  const share = (count: number, of: number) => (of === 0 ? "—" : `${((count / of) * 100).toFixed(1)}%`);

  return (
    <div>
      <label className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="font-story-mono text-[0.6875rem] tracking-[0.12em] text-story-muted uppercase">Threshold</span>
        <input
          type="range"
          min={0}
          max={rows.length - 1}
          step={1}
          value={index}
          onChange={(event) => setIndex(Number(event.target.value))}
          className="w-48 accent-[var(--story-ink)]"
          aria-valuetext={`Threshold ${row.threshold.toFixed(2)}`}
        />
        <span className="text-sm font-medium tabular-nums text-story-ink">{row.threshold.toFixed(2)}</span>
      </label>

      <div className="mt-5 grid grid-cols-3 gap-3 text-sm">
        <div className="rounded-md p-3 ring-1 ring-story-grid">
          <p className="text-2xl font-semibold tabular-nums text-story-ink">{row.falseDelegations}</p>
          <p className="mt-1 text-story-ink-2">
            false delegations, {share(row.falseDelegations, row.sent)} of {row.sent} sent
          </p>
        </div>
        <div className="rounded-md p-3 ring-1 ring-story-grid">
          <p className="text-2xl font-semibold tabular-nums text-story-ink">{row.falseKeeps}</p>
          <p className="mt-1 text-story-ink-2">
            false keeps, {share(row.falseKeeps, row.delegable)} of {row.delegable} with a fitting category
          </p>
        </div>
        <div className="rounded-md p-3 ring-1 ring-story-grid">
          <p className="text-2xl font-semibold tabular-nums text-story-ink">
            {row.coverage === null ? "—" : `${Math.round(row.coverage * 100)}%`}
          </p>
          <p className="mt-1 text-story-ink-2">of cases sent to a delegate</p>
        </div>
      </div>

      <ul className="mt-5 mb-2 flex flex-wrap gap-x-5 gap-y-1.5 text-[0.8125rem] text-story-ink-2" aria-label="Legend">
        {lines.map((line) => (
          <li key={line.key} className="flex items-center gap-2">
            <svg width="22" height="10" aria-hidden="true">
              <line x1="1" x2="21" y1="5" y2="5" stroke={line.color} strokeWidth="2.5" strokeLinecap="round" />
            </svg>
            {line.label}
          </li>
        ))}
      </ul>
      <div ref={ref} className="w-full">
        {width > 0 ? (
          <svg width={width} height={height} role="img" aria-label="False delegations and false keeps at each threshold" className="block overflow-visible">
            <g transform={`translate(${margin.left},${margin.top})`}>
              <AxisY y={y} ticks={[0, top / 4, top / 2, (3 * top) / 4, top]} width={plotWidth} format={(tick) => String(tick)} />
              <AxisX
                x={x}
                ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]}
                y={plotHeight}
                format={(tick) => tick.toFixed(1)}
                label="Threshold"
                width={plotWidth}
              />
              <line x1={x(operating)} x2={x(operating)} y1={0} y2={plotHeight} stroke={INK.secondary} strokeDasharray="2 3" />
              <text x={x(operating) - 5} y={10} fontSize={11} fill={INK.secondary} textAnchor="end">
                the app&apos;s {operating.toFixed(1)}
              </text>
              {lines.map((line) => (
                <path key={line.key} d={path(line.key)} fill="none" stroke={line.color} strokeWidth={2} strokeLinejoin="round" />
              ))}
              <line x1={x(row.threshold)} x2={x(row.threshold)} y1={0} y2={plotHeight} stroke={INK.primary} strokeWidth={1} />
              {lines.map((line) => (
                <circle
                  key={line.key}
                  cx={x(row.threshold)}
                  cy={y(row[line.key])}
                  r={4.5}
                  fill={line.color}
                  stroke={INK.surface}
                  strokeWidth={2}
                />
              ))}
            </g>
          </svg>
        ) : (
          <div style={{ height }} />
        )}
      </div>
    </div>
  );
}
