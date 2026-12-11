"use client";

import * as React from "react";

import { DialLines, type DialLine } from "@/components/liquid/essay/charts/dial-lines";
import { ChoiceRow } from "@/components/liquid/essay/charts/level-toggle";
import type { ValueFormat } from "@/lib/liquid/essay/arrangements";
import {
  SWEEP_MEASURES,
  sweepArrangementLabel,
  type SweepArrangement,
  type SweepFamily,
  type SweepMeasure,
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
  const step = niceStep(high - low, format === "count" ? 0.5 : 0.01);
  const start = Math.floor(low / step) * step;
  const end = Math.ceil(high / step) * step;
  const ticks: number[] = [];
  for (let tick = start; tick <= end + step / 2; tick += step) ticks.push(Number(tick.toFixed(6)));
  return { domain: [start, end] as [number, number], ticks };
}

/**
 * Every sweep point across the dial: pick the assumption that changes, the
 * measure, and the stand-in. The main run, on the same cities, is the ink
 * line. The personal proxy appears only for the families it was run on; on
 * any other family the chart shows one per topic and keeps the choice for
 * when the reader comes back.
 */
export function SweepsExplorer({ families, levels }: { families: SweepFamily[]; levels: number[] }) {
  const [familyKey, setFamilyKey] = React.useState(families[0].key);
  const [measure, setMeasure] = React.useState<SweepMeasure>("fidelity");
  const [chosen, setChosen] = React.useState<SweepArrangement>("topic");
  const family = families.find((entry) => entry.key === familyKey) ?? families[0];
  const arrangement = family.arrangements.includes(chosen) ? chosen : "topic";
  const spec = SWEEP_MEASURES[measure];

  let slot = 0;
  const lines: DialLine[] = family.series.map((series) => {
    const values = series.values[arrangement];
    if (!values) throw new Error(`Sweep series ${series.key} lacks ${arrangement}`);
    return {
      key: series.key,
      label: series.label,
      color: series.baseline ? INK.primary : seriesColor(slot++),
      values: values[measure],
    };
  });
  const { domain, ticks } = scale(lines, spec.format, measure === "lead");

  return (
    <div>
      <div className="space-y-3">
        <ChoiceRow
          label="Assumption"
          options={families.map((entry) => entry.key)}
          value={familyKey}
          onChange={setFamilyKey}
          format={(key) => families.find((entry) => entry.key === key)?.label ?? key}
        />
        <ChoiceRow
          label="Measure"
          options={Object.keys(SWEEP_MEASURES) as SweepMeasure[]}
          value={measure}
          onChange={setMeasure}
          format={(key) => SWEEP_MEASURES[key].label}
        />
        <ChoiceRow
          label="Stand-in"
          options={family.arrangements}
          value={arrangement}
          onChange={setChosen}
          format={sweepArrangementLabel}
        />
      </div>
      <p className="mt-5 mb-4 text-[0.9375rem] text-story-ink">{family.question}</p>
      <DialLines
        levels={levels}
        lines={lines}
        yDomain={domain}
        yTicks={ticks}
        format={spec.format}
        yLabel={spec.axis}
        references={measure === "lead" ? [{ y: 0, label: "No difference" }] : []}
        ariaLabel={`${spec.label} across turnout for each value of ${family.label.toLowerCase()}, ${sweepArrangementLabel(arrangement).toLowerCase()}`}
      />
    </div>
  );
}
