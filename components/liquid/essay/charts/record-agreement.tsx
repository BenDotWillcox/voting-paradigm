"use client";

import * as React from "react";

import { AxisY, useElementWidth } from "@/components/story/chart";
import { formatLevel, formatTick, formatValue } from "@/lib/liquid/essay/arrangements";
import { INK } from "@/lib/story/palette";

interface RecordPoint {
  level: number;
  estimate: number;
  delivered: number;
  repEstimate: number;
  repDelivered: number;
  shortfall: string;
  gain: string;
}

export interface RecordPanel {
  label: string;
  color: string;
  choice: string;
  scope: string;
  points: RecordPoint[];
}

const TICKS = [0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85];
const HEIGHT = 165;
const y = (value: number) => ((0.85 - value) / 0.3) * HEIGHT;
const percent = (value: number) => formatValue(value, "percent");

/** Keep the extra 45% observation halfway between 40% and 50% on both plots. */
function AgreementPlot({ panel, index, onSelect }: {
  panel: RecordPanel;
  index: number;
  onSelect: (index: number) => void;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const { points, color, label } = panel;
  const first = points[0].level;
  const last = points[points.length - 1].level;
  const span = Math.max(width - 64, 1);
  const x = (level: number) => 8 + ((level - first) / (last - first)) * span;
  const selected = x(points[index].level);
  // Leave a visible gap between the closest marks on narrow screens.
  const spacing = Math.min(...points.slice(1).map((point, i) => x(point.level) - x(points[i].level)));
  const band = Math.min(24, spacing);
  const halfTick = Math.min(5, spacing * 0.36);
  const radius = Math.min(4.5, spacing * 0.4);
  return (
    <div ref={ref} className="mt-2 h-[220px]">
      {width > 0 && (
        <svg
          width={width}
          height={220}
          className="block"
          role="img"
          aria-label={`${label}. Estimated and delivered agreement and the representative’s delivered agreement by turnout. Exact values follow the plot.`}
        >
          <g transform="translate(36,12)">
            <rect
              x={-band / 2} y={-9} width={band} height={HEIGHT + 18} rx={4}
              fill={INK.primary} fillOpacity={0.065}
              style={{ transform: `translateX(${selected}px)` }}
              className="motion-safe:transition-transform motion-safe:duration-150"
            />
            <AxisY y={y} ticks={TICKS} width={span + 16} format={(v) => formatTick(v, "percent")} />
            {points.map(({ level, estimate, delivered, repDelivered }, i) => {
              const cx = x(level);
              const active = i === index;
              const tick = Math.round(level * 100) % 20 === 10 && Math.abs(cx - selected) >= 36;
              // Each turnout owns the space halfway to its neighbours, even at 45%.
              const left = i === 0 ? -8 : (x(points[i - 1].level) - cx) / 2;
              const right = i === points.length - 1 ? 8 : (x(points[i + 1].level) - cx) / 2;
              return (
                <g key={level} transform={`translate(${cx},0)`} className="cursor-pointer" onClick={() => onSelect(i)}>
                  <title>
                    {`${formatLevel(level)} turnout · ${label} · Estimated ${percent(estimate)} · Delivered ${percent(delivered)} · Representative ${percent(repDelivered)}`}
                  </title>
                  <rect x={left} y={-9} width={right - left} height={HEIGHT + 34} fill="transparent" />
                  <line y1={y(estimate)} y2={y(delivered)} stroke={color} strokeWidth={2.4} />
                  <circle cy={y(estimate)} r={Math.max(0, radius - 1)} fill={INK.surface} stroke={color} strokeWidth={2} />
                  <circle cy={y(delivered)} r={radius} fill={color} />
                  <rect x={-halfTick} y={y(repDelivered) - 1.5} width={halfTick * 2} height={3} rx={1.5} fill={INK.secondary} />
                  {(active || tick) && (
                    <text
                      y={HEIGHT + 20} fontSize={12} textAnchor="middle"
                      fill={active ? INK.primary : INK.muted} fontWeight={active ? 600 : 400}
                    >
                      {formatLevel(level)}
                    </text>
                  )}
                </g>
              );
            })}
            <text x={8 + span / 2} y={HEIGHT + 38} textAnchor="middle" fontSize={12} fill={INK.muted}>
              Average turnout
            </text>
          </g>
        </svg>
      )}
    </div>
  );
}

function Comparison({ panel, index }: { panel: RecordPanel; index: number }) {
  const { level, estimate, delivered, repEstimate, repDelivered, shortfall, gain } = panel.points[index];
  return (
    <div className="mt-3 @container">
      <table className="w-full text-right text-[0.8125rem] text-story-ink-2">
        <caption className="sr-only">{panel.label} agreement at {formatLevel(level)} turnout</caption>
        <thead className="border-b border-story-grid text-xs text-story-muted">
          <tr>
            <th scope="col" className="pb-1.5 text-left font-normal">At {formatLevel(level)} turnout</th>
            <th scope="col" className="w-[26%] pb-1.5 pl-1 font-normal">Estimated</th>
            <th scope="col" className="w-[26%] pb-1.5 pl-1 font-normal">Delivered</th>
          </tr>
        </thead>
        <tbody>
          <tr className="font-semibold text-story-ink">
            <th scope="row" className="pt-2 text-left font-semibold">
              <span className="mr-1.5 inline-block size-2 rounded-full" style={{ backgroundColor: panel.color }} />
              {panel.choice}
            </th>
            <td className="pt-2">{percent(estimate)}</td>
            <td className="pt-2">{percent(delivered)}</td>
          </tr>
          <tr>
            <th scope="row" className="py-2 text-left font-normal">
              <span className="@max-[16rem]:sr-only">Representative</span>
              <span aria-hidden="true" className="hidden @max-[16rem]:inline">Rep.</span>
            </th>
            <td className="py-2">{percent(repEstimate)}</td>
            <td className="py-2">{percent(repDelivered)}</td>
          </tr>
        </tbody>
      </table>
      <dl className="flex justify-between gap-2 border-t border-story-grid pt-2 text-xs text-story-muted">
        <div>
          <dt>Shortfall</dt>
          <dd className="mt-0.5 text-base font-semibold text-story-ink">{shortfall}</dd>
        </div>
        <div className="text-right">
          <dt>Gain over representative</dt>
          <dd className="mt-0.5 text-base font-semibold text-story-ink">{gain}</dd>
        </div>
      </dl>
    </div>
  );
}

export function RecordAgreement({ panels, initial, cities }: {
  panels: RecordPanel[];
  initial: number;
  cities: number;
}) {
  const { points } = panels[0];
  const [index, setIndex] = React.useState(() => Math.max(0, points.findIndex(({ level }) => level === initial)));
  return (
    <div className="@container text-story-ink tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">Agreement with residents</h3>
        <label className="flex items-center gap-2 text-[0.8125rem] text-story-muted">
          Average turnout
          <select
            value={index}
            onChange={(event) => setIndex(Number(event.target.value))}
            className="cursor-pointer rounded-md bg-story-surface px-2 py-1.5 text-sm font-medium text-story-ink ring-1 ring-story-grid hover:ring-story-axis pointer-coarse:min-h-11 pointer-coarse:text-base"
          >
            {points.map(({ level }, i) => <option key={level} value={i}>{formatLevel(level)}</option>)}
          </select>
        </label>
      </div>
      <ul aria-label="Legend" className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[0.8125rem] text-story-ink-2">
        <li className="flex items-center gap-2"><span className="size-2.5 rounded-full border-2 border-current" />Estimated</li>
        <li className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-current" />Delivered</li>
        <li className="flex items-center gap-2"><span className="h-[3px] w-3.5 rounded-full bg-current" />Representative on new questions</li>
      </ul>
      <div className="mt-5 grid gap-6 @min-[38rem]:grid-cols-2">
        {panels.map((panel) => (
          <section key={panel.label} aria-label={panel.label} className="min-w-0 @max-[38rem]:last:border-t @max-[38rem]:last:border-story-grid @max-[38rem]:last:pt-5">
            <h4 className="text-base font-semibold">{panel.label}</h4>
            <p className="mt-1 text-xs text-story-muted">{panel.scope}</p>
            <AgreementPlot panel={panel} index={index} onSelect={setIndex} />
            <Comparison panel={panel} index={index} />
          </section>
        ))}
      </div>
      <p className="mt-4 text-xs text-story-muted">{cities} simulated cities · Differences calculated before rounding</p>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {formatLevel(points[index].level)} turnout. {panels.map(({ label, points }) => {
          const point = points[index];
          return `${label} delivered ${percent(point.delivered)}, shortfall ${point.shortfall}, gain ${point.gain}. `;
        })}
      </p>
    </div>
  );
}
