"use client";

import * as React from "react";

import { AxisY, useElementWidth } from "@/components/story/chart";
import { formatLevel, formatTick, formatValue, type ValueFormat } from "@/lib/liquid/essay/arrangements";
import { INK } from "@/lib/story/palette";

export interface DialLine {
  key: string;
  label: string;
  color: string;
  values: Array<number | null>;
  dashed?: boolean;
}

interface DialLinesProps {
  levels: number[];
  lines: DialLine[];
  yDomain: [number, number];
  yTicks: number[];
  format: ValueFormat;
  yLabel: string;
  references?: Array<{ y: number; label: string }>;
  ariaLabel: string;
  selectedLevel: number;
  onSelectLevel: (level: number) => void;
}

function Marker({ index, color }: { index: number; color: string }) {
  if (index === 0) return <circle r={4.5} fill={color} />;
  if (index === 1) return <rect x={-4} y={-4} width={8} height={8} fill={color} />;
  if (index === 2) return <path d="M0,-5.5 L5,4 H-5 Z" fill={color} />;
  if (index === 3) return <path d="M0,-6 L5,0 0,6 -5,0 Z" fill={color} />;
  return <path d="M0,5.5 L5,-4 H-5 Z" fill={color} />;
}

/** The selected column stays visible on touch and shares its state with the turnout menu. */
export function DialLines({
  levels, lines, yDomain, yTicks, format, yLabel, references = [],
  ariaLabel, selectedLevel, onSelectLevel,
}: DialLinesProps) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const height = 205;
  const left = 40;
  const span = Math.max(1, width - left - 18);
  const first = levels[0];
  const last = levels[levels.length - 1];
  const x = (level: number) => ((level - first) / (last - first)) * span;
  const y = (v: number) => ((yDomain[1] - v) / (yDomain[1] - yDomain[0])) * height;
  const selected = levels.indexOf(selectedLevel);
  // Keep the exact y coordinates. If dots would cover one another, draw short
  // ticks on opposite sides of the selected turnout instead.
  const positions = lines.map((line) => {
    const value = line.values[selected];
    return value == null ? null : y(value);
  });
  const path = (values: DialLine["values"]) => values.map((value, i) => {
    if (value === null) return "";
    return `${values[i - 1] == null ? "M" : "L"}${x(levels[i])},${y(value)}`;
  }).join("");
  const read = (line: DialLine, i: number) => {
    const value = line.values[i];
    return value == null ? "—" : formatValue(value, format);
  };

  return (
    <div className="tabular-nums">
      <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-2 text-[0.8125rem] text-story-ink-2" aria-label={`At ${formatLevel(selectedLevel)} turnout`} aria-live="polite">
        {lines.map((line, i) => (
          <li key={line.key} className="flex max-w-full items-center gap-2">
            <svg width={22} height={14} className="shrink-0" aria-hidden="true">
              <line x1={0} x2={22} y1={7} y2={7} stroke={line.color} strokeWidth={2} strokeDasharray={line.dashed ? "4 2" : undefined} />
              <g transform="translate(11,7)"><Marker index={i} color={line.color} /></g>
            </svg>
            <span>{line.label} <strong className="ml-1 whitespace-nowrap font-semibold text-story-ink">{read(line, selected)}</strong></span>
          </li>
        ))}
      </ul>
      <p className="mb-2 text-xs text-story-muted">{yLabel}</p>
      <div ref={ref} className="h-[259px]">
        {width > 0 && (
          <svg className="block" width={width} height={259} role="img" aria-label={ariaLabel}>
            <g transform={`translate(${left},10)`} fontSize={12}>
              <AxisY y={y} ticks={yTicks} width={span} format={(v) => formatTick(v, format)} />
              {references.map((ref) => (
                <g key={ref.label}>
                  <line x1={0} x2={span} y1={y(ref.y)} y2={y(ref.y)} stroke={INK.secondary} strokeDasharray="3 3" />
                  <text x={0} y={y(ref.y) - 7} fill={INK.secondary}>{ref.label}</text>
                </g>
              ))}
              <line x1={x(selectedLevel)} x2={x(selectedLevel)} y1={0} y2={height} stroke={INK.axis} />
              {lines.map((line) => (
                <path key={line.key} d={path(line.values)} fill="none" stroke={line.color} strokeWidth={2.3}
                  strokeDasharray={line.dashed ? "6 4" : undefined} strokeLinejoin="round" />
              ))}
              {lines.map((line, i) => {
                const cy = positions[i];
                if (cy === null) return null;
                const neighbours = positions.flatMap((pos, j) => pos != null && Math.abs(pos - cy) < 11 ? [j] : []);
                if (neighbours.length > 1) {
                  const offset = (neighbours.indexOf(i) - (neighbours.length - 1) / 2) * 8;
                  return <rect key={line.key} x={x(selectedLevel) + offset - 4} y={cy - 2.25} width={8} height={4.5}
                    fill={line.color} stroke={INK.surface} strokeWidth={0.8} />;
                }
                return (
                  <g key={line.key} transform={`translate(${x(selectedLevel)},${cy})`} stroke={INK.surface} strokeWidth={1}>
                    <Marker index={i} color={line.color} />
                  </g>
                );
              })}
              {levels.map((level, i) => {
                const active = selected === i;
                const stride = span >= 336 ? 10 : 20;
                const tick = Math.round((level - first) * 100) % stride === 0 && Math.abs(x(level) - x(selectedLevel)) > 34;
                const start = i ? (x(levels[i - 1]) + x(level)) / 2 : -10;
                const end = i + 1 < levels.length ? (x(levels[i + 1]) + x(level)) / 2 : span + 10;
                return (
                  <g key={level} onClick={() => onSelectLevel(level)} className="cursor-pointer">
                    <title>{[formatLevel(level) + " turnout", ...lines.map((line) => line.label + " " + read(line, i))].join(" · ")}</title>
                    <rect x={start} y={-6} width={end - start} height={height + 30} fill="transparent" />
                    <line x1={x(level)} x2={x(level)} y1={height} y2={height + 4} stroke={INK.axis} />
                    {active || tick ? (
                      <text x={x(level)} y={height + 19} textAnchor="middle" fontWeight={active ? 600 : 400}
                        fill={active ? INK.primary : INK.muted}>{formatLevel(level)}</text>
                    ) : null}
                  </g>
                );
              })}
              <text x={span / 2} y={height + 39} textAnchor="middle" fill={INK.muted}>Average turnout</text>
            </g>
          </svg>
        )}
      </div>
    </div>
  );
}
