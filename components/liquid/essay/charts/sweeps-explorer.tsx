"use client";

import * as React from "react";

import { DialLines, type DialLine } from "@/components/liquid/essay/charts/dial-lines";
import { FigureSelect, TurnoutSelect } from "@/components/liquid/essay/charts/level-toggle";
import { formatLevel, type ValueFormat } from "@/lib/liquid/essay/arrangements";
import {
  SWEEP_ARRANGEMENTS,
  SWEEP_MEASURES,
  sweepArrangementLabel,
  type SweepArrangement,
  type SweepFamily,
  type SweepMeasure,
  type SweepSeries,
} from "@/lib/liquid/essay/sweeps";
import { INK, seriesColor } from "@/lib/story/palette";

/** A step of 1, 2, 2.5 or 5 times a power of ten, no finer than `floor`. */
function niceStep(span: number, floor: number): number {
  const raw = Math.max(span / 5, floor);
  const power = 10 ** Math.floor(Math.log10(raw));
  for (const factor of [1, 2, 2.5, 5, 10]) {
    if (factor * power >= raw) return Math.max(factor * power, floor);
  }
  return 10 * power;
}

function scale(lines: DialLine[], format: ValueFormat, includeZero: boolean) {
  const values = lines.flatMap((line) => line.values.filter((value): value is number => value !== null));
  let low = Math.min(...values, includeZero ? 0 : Infinity);
  let high = Math.max(...values, includeZero ? 0 : -Infinity);
  if (low === high) {
    low -= 0.01;
    high += 0.01;
  }
  // Match the whole-percentage and whole-point tick labels shared by DialLines.
  const step = format === "count" ? niceStep(high - low, 0.5) : Math.ceil(niceStep((high - low) * 100, 1)) / 100;
  const start = Math.floor(low / step) * step;
  const end = Math.ceil(high / step) * step;
  const ticks: number[] = [];
  for (let tick = start; tick <= end + step / 2; tick += step) ticks.push(Number(tick.toFixed(6)));
  return { domain: [start, end] as [number, number], ticks };
}

const ALL = "all";
const COLORS = [seriesColor(6), seriesColor(5), seriesColor(7)];

function valuesFor(series: SweepSeries, arrangement: SweepArrangement, measure: SweepMeasure) {
  const values = series.values[arrangement];
  if (!values) throw new Error(`Sweep series ${series.key} lacks ${arrangement}`);
  return values[measure];
}

/** Across assumptions, each bound is an observed variation mean, recomputed at each turnout. */
function overview(
  families: SweepFamily[],
  levels: number[],
  arrangement: SweepArrangement,
  measure: SweepMeasure
) {
  const tested = families.filter((family) => family.arrangements.includes(arrangement));
  const points = tested.flatMap((family) =>
    family.series.filter((series) => !series.baseline).map((series) => ({
      label: `${family.label} · ${series.label}`,
      values: valuesFor(series, arrangement, measure),
    }))
  );
  const main = tested[0]?.series.find((series) => series.baseline);
  if (!main) throw new Error(`No comparison for ${arrangement}`);
  const bounds = levels.map((_, index) => {
    const ordered = points.flatMap(({ label, values }) => {
      const value = values[index];
      return value === null ? [] : [{ label, value }];
    }).sort((a, b) => a.value - b.value);
    return { low: ordered[0], high: ordered[ordered.length - 1] };
  });
  const lines: DialLine[] = [
    { key: "low", label: `Lowest of ${points.length}`, color: COLORS[0], values: bounds.map(({ low }) => low?.value ?? null) },
    { key: "main", label: "Main settings", color: INK.primary, values: valuesFor(main, arrangement, measure) },
    { key: "high", label: `Highest of ${points.length}`, color: COLORS[1], values: bounds.map(({ high }) => high?.value ?? null) },
  ];
  return { lines, bounds };
}

export function SweepsExplorer({ families, levels, initial }: {
  families: SweepFamily[];
  levels: number[];
  initial: number;
}) {
  const [familyKey, setFamilyKey] = React.useState(ALL);
  const [measure, setMeasure] = React.useState<SweepMeasure>("lead");
  const [arrangement, setArrangement] = React.useState<SweepArrangement>("topic");
  const [level, setLevel] = React.useState(initial);
  const family = families.find((entry) => entry.key === familyKey);
  const spec = SWEEP_MEASURES[measure];
  const summary = family ? null : overview(families, levels, arrangement, measure);
  const bounds = summary?.bounds[levels.indexOf(level)];
  const fixedProxy = measure === "bundling" && arrangement === "proxy";
  const options = family?.arrangements ?? (Object.keys(SWEEP_ARRANGEMENTS) as SweepArrangement[]);
  const label = (key: string) => families.find((entry) => entry.key === key)?.label ?? "All variations";
  const selectFamily = (key: string) => {
    const next = families.find((entry) => entry.key === key);
    if (next && !next.arrangements.includes(arrangement)) setArrangement("topic");
    setFamilyKey(key);
  };

  let slot = 0;
  const lines: DialLine[] = family ? family.series.map((series) => ({
    key: series.key,
    label: series.label,
    color: series.baseline ? INK.primary : COLORS[slot++],
    values: valuesFor(series, arrangement, measure),
  })) : summary!.lines;
  const { domain, ticks } = scale(lines, spec.format, measure === "lead");

  return (
    <div className="@container">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-story-ink">What changes the result?</h3>
        <TurnoutSelect levels={levels} value={level} onChange={setLevel} />
      </div>
      <div className="mt-4 grid gap-3 @min-[37rem]:grid-cols-3 [&>label]:grid [&_select]:w-full @min-[18rem]:[&>label]:grid-cols-[5rem_1fr] @min-[37rem]:[&>label]:grid-cols-1">
        <FigureSelect
          label="Assumption"
          options={[ALL, ...families.map((entry) => entry.key)]}
          value={familyKey}
          onChange={selectFamily}
          format={label}
        />
        <FigureSelect
          label="Measure"
          options={Object.keys(SWEEP_MEASURES) as SweepMeasure[]}
          value={measure}
          onChange={setMeasure}
          format={(key) => SWEEP_MEASURES[key].label}
        />
        <FigureSelect
          label="Stand-in"
          options={options}
          value={arrangement}
          onChange={setArrangement}
          format={sweepArrangementLabel}
        />
      </div>
      <p className="my-4 text-sm leading-relaxed text-story-ink-2">
        {family && <>{family.question} </>}
        {spec.description}
        {!options.includes("proxy") && " The model did not test a personal proxy here."}
      </p>
      {fixedProxy ? (
        <p className="border-t border-story-grid pt-3 text-sm text-story-ink" role="status">
          Every resident who chose a personal proxy picked exactly one person across all topics, at every turnout.
        </p>
      ) : (
        <DialLines
          levels={levels}
          lines={lines}
          selectedLevel={level}
          onSelectLevel={setLevel}
          yDomain={domain}
          yTicks={ticks}
          format={spec.format}
          yLabel={spec.axis}
          ariaLabel={`${spec.label} across turnout. ${label(familyKey)}, ${sweepArrangementLabel(arrangement).toLowerCase()}.`}
        />
      )}
      {bounds && !fixedProxy && (
        <dl className="mt-4 grid gap-x-4 gap-y-2 border-t border-story-grid pt-3 text-[0.8125rem] @md:grid-cols-2" aria-live="polite">
          <div>
            <dt className="text-xs text-story-muted">Lowest at {formatLevel(level)} turnout</dt>
            <dd className="mt-1 font-medium text-story-ink">{bounds.low?.label ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-story-muted">Highest at {formatLevel(level)} turnout</dt>
            <dd className="mt-1 font-medium text-story-ink">{bounds.high?.label ?? "—"}</dd>
          </div>
        </dl>
      )}
    </div>
  );
}
