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
  cases: number;
}

const LINES = [
  { key: "falseDelegations", label: "Wrong sends", color: seriesColor(1) },
  { key: "falseKeeps", label: "Missed matches", color: seriesColor(6) },
] as const;

function Rate({ count, total }: { count: number; total: number }) {
  return (
    <td className="py-2 pl-1.5 text-right">
      <span className="whitespace-nowrap"><strong className="font-semibold">{count}</strong> of {total}</span>
      <span className="block text-xs text-story-muted">{total ? `${((count / total) * 100).toFixed(1)}%` : "—"}</span>
    </td>
  );
}

function change(value: number, base: number, singular: string, plural: string) {
  const diff = value - base;
  const count = Math.abs(diff);
  if (diff === 0) return `No change in ${plural}`;
  return `${count} ${diff < 0 ? "fewer" : "more"} ${count === 1 ? singular : plural}`;
}

/** A fixed reference at the app's threshold beside the comparison in the text. */
export function ThresholdChart({ rows, operating }: { rows: ThresholdRow[]; operating: number }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [index, setIndex] = React.useState(() => Math.max(0, rows.findIndex((entry) => entry.threshold === 0.85)));
  const base = rows.find((entry) => entry.threshold === operating)!;
  const row = rows[index];
  const first = rows[0].threshold;
  const last = rows[rows.length - 1].threshold;
  const plotWidth = Math.max(60, width - 56);
  const plotHeight = 168;
  const peak = Math.max(...rows.flatMap((entry) => [entry.falseDelegations, entry.falseKeeps]));
  const top = Math.ceil(peak / 20) * 20;
  const x = (threshold: number) => ((threshold - first) / (last - first)) * plotWidth;
  const y = (count: number) => plotHeight - (count / top) * plotHeight;
  const ticks = rows.filter((_, i) => i % (plotWidth < 300 ? 6 : 3) === 0).map((entry) => entry.threshold);
  const overlapping = Math.abs(y(row.falseDelegations) - y(row.falseKeeps)) < 10;
  const square = overlapping ? 6 : 9;
  const differences = [
    change(row.falseDelegations, base.falseDelegations, "wrong send", "wrong sends"),
    change(row.falseKeeps, base.falseKeeps, "missed match", "missed matches"),
  ];

  return (
    <div className="@container text-story-ink tabular-nums">
      <h3 className="text-base font-semibold">Routing errors in {base.cases} voter cases</h3>
      <label className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span>Compare with {operating.toFixed(2)}</span>
        <input
          type="range"
          min={0}
          max={rows.length - 1}
          step={1}
          value={index}
          onChange={(event) => setIndex(Number(event.target.value))}
          className="min-w-24 flex-1 cursor-pointer accent-[var(--story-ink)] @max-[22rem]:order-last @max-[22rem]:basis-full pointer-coarse:min-h-11"
          aria-label="Comparison threshold"
          aria-valuetext={row.threshold.toFixed(2)}
        />
        <span className="ml-auto font-semibold">{row.threshold.toFixed(2)}</span>
      </label>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] text-story-ink-2" aria-label="Legend">
        {LINES.map(({ key, label, color }) => (
          <li key={key} className="flex items-center gap-1.5">
            <svg width="21" height="12" aria-hidden="true">
              <line x1="0" x2="21" y1="6" y2="6" stroke={color} strokeWidth="2" />
              {key === "falseDelegations" ? <circle cx="10.5" cy="6" r="4" fill={color} /> : <rect x="6.5" y="2" width="8" height="8" fill={color} />}
            </svg>
            {label}
          </li>
        ))}
      </ul>
      <div ref={ref} className="mt-2 h-[234px]">
        {width > 0 && (
          <svg width={width} height={234} role="img" aria-label="Counts of wrong sends fall as the threshold rises. Missed matches rise, especially at high thresholds." className="block">
            <g transform="translate(36,24)">
              <AxisY y={y} ticks={[0, top / 4, top / 2, (3 * top) / 4, top]} width={plotWidth} />
              <AxisX x={x} ticks={ticks} y={plotHeight} format={(tick) => tick.toFixed(2)} label="Threshold" width={plotWidth} />
              <line x1={x(operating)} x2={x(operating)} y1={0} y2={plotHeight} stroke={INK.secondary} strokeDasharray="3 3" />
              <text x={x(operating)} y={-8} fontSize={12} fill={INK.secondary} textAnchor="middle">
                App {operating.toFixed(2)}
              </text>
              {row !== base && (
                <line x1={x(row.threshold)} x2={x(row.threshold)} y1={0} y2={plotHeight} stroke={INK.primary} />
              )}
              {LINES.map(({ key, color }) => (
                <polyline
                  key={key}
                  points={rows.map((entry) => `${x(entry.threshold)},${y(entry[key])}`).join(" ")}
                  fill="none" stroke={color} strokeWidth={2.2} strokeLinejoin="round"
                />
              ))}
              <circle cx={x(row.threshold)} cy={y(row.falseDelegations)} r={overlapping ? 7 : 5} fill={LINES[0].color} stroke={INK.surface} strokeWidth={1.5} />
              <rect x={x(row.threshold) - square / 2} y={y(row.falseKeeps) - square / 2} width={square} height={square} fill={LINES[1].color} stroke={INK.surface} strokeWidth={1.5} />
              {rows.map((entry, i) => (
                <rect
                  key={entry.threshold}
                  x={x(entry.threshold) - plotWidth / (2 * (rows.length - 1))}
                  width={plotWidth / (rows.length - 1)}
                  y={-4} height={plotHeight + 12}
                  fill="transparent" className="cursor-pointer" onClick={() => setIndex(i)}
                >
                  <title>{`Threshold ${entry.threshold.toFixed(2)} · ${entry.falseDelegations} wrong sends · ${entry.falseKeeps} missed matches`}</title>
                </rect>
              ))}
            </g>
          </svg>
        )}
      </div>
      <table className="mt-2 w-full text-[0.8125rem] @max-[17rem]:text-xs">
        <caption className="sr-only">Routing results at the app’s threshold and your comparison threshold</caption>
        <thead className="border-b border-story-grid text-story-muted">
          <tr>
            <th scope="col" className="pb-2 text-left font-normal">Threshold</th>
            <th scope="col" className="w-[24%] pb-2 text-right font-normal">App {operating.toFixed(2)}</th>
            <th scope="col" className="w-[24%] pb-2 text-right font-semibold text-story-ink">{row.threshold.toFixed(2)}</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-story-grid/60">
            <th scope="row" className="py-2 text-left font-medium">
              Wrong sends
              <span className="block text-xs font-normal text-story-muted">Of votes sent</span>
            </th>
            {[base, row].map((entry, i) => <Rate key={i} count={entry.falseDelegations} total={entry.sent} />)}
          </tr>
          <tr className="border-b border-story-grid/60">
            <th scope="row" className="py-2 text-left font-medium">
              Missed matches
              <span className="block text-xs font-normal text-story-muted">Of cases with a fitting category</span>
            </th>
            {[base, row].map((entry, i) => <Rate key={i} count={entry.falseKeeps} total={entry.delegable} />)}
          </tr>
          <tr>
            <th scope="row" className="py-2 text-left font-medium">Sent to a delegate</th>
            {[base, row].map((entry, i) => <Rate key={i} count={entry.sent} total={entry.cases} />)}
          </tr>
        </tbody>
      </table>
      <p aria-live="polite" aria-atomic="true" className="border-t border-story-grid pt-3 text-sm font-medium">
        {row === base ? "Both columns show the app’s threshold." : differences.join(" · ")}
      </p>
    </div>
  );
}
