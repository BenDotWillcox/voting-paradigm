"use client";

import * as React from "react";

import { ChoiceRow } from "@/components/liquid/essay/charts/level-toggle";
import { formatLevel, formatValue } from "@/lib/liquid/essay/arrangements";
import { DIVERGING, INK } from "@/lib/story/palette";

export interface GainsRow {
  label: string;
  /** Share of skipped questions on delegated topics turned from against to matching. */
  gain: number | null;
  /** The reverse: from matching to against. */
  loss: number | null;
}

export interface GainsLevel {
  level: number;
  rows: GainsRow[];
  residentsRise: number | null;
  residentsFall: number | null;
}

/** One way of choosing a stand-in, at every level the figure steps through. */
export interface GainsArrangement {
  key: string;
  label: string;
  levels: GainsLevel[];
}

/**
 * Both directions of change against representative democracy with direct
 * voting, by the length of a resident's own record on the topic: gains to
 * the right, losses to the left of a shared zero. A switch chooses how the
 * stand-in is chosen; every arrangement has the same rows, so switching
 * keeps them in place.
 */
export function GainsLossesChart({
  arrangements,
  initialArrangement,
  initialLevel,
}: {
  arrangements: GainsArrangement[];
  initialArrangement: string;
  initialLevel: number;
}) {
  const [arrangementKey, setArrangementKey] = React.useState(initialArrangement);
  const [level, setLevel] = React.useState(initialLevel);
  const arrangement = arrangements.find((entry) => entry.key === arrangementKey) ?? arrangements[0];
  const levels = arrangement.levels;
  const current = levels.find((entry) => entry.level === level) ?? levels[0];
  const label = (key: string) => arrangements.find((entry) => entry.key === key)?.label ?? key;
  // Every bar shares one scale, so rows compare by length.
  const max = 0.3;
  const width = (value: number | null) => `${Math.min(1, (value ?? 0) / max) * 80}%`;

  return (
    <div>
      <div className="space-y-3">
        <ChoiceRow
          label="Stand-in"
          options={arrangements.map((entry) => entry.key)}
          value={arrangement.key}
          onChange={setArrangementKey}
          format={label}
        />
        <ChoiceRow
          label="Turnout"
          options={levels.map((entry) => entry.level)}
          value={level}
          onChange={setLevel}
          format={formatLevel}
        />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-md p-3 ring-1 ring-story-grid">
          <p className="text-2xl font-semibold tabular-nums text-story-ink">
            {current.residentsRise === null ? "—" : formatValue(current.residentsRise, "percent")}
          </p>
          <p className="mt-1 text-story-ink-2">of residents: stand-in fidelity rises</p>
        </div>
        <div className="rounded-md p-3 ring-1 ring-story-grid">
          <p className="text-2xl font-semibold tabular-nums text-story-ink">
            {current.residentsFall === null ? "—" : formatValue(current.residentsFall, "percent")}
          </p>
          <p className="mt-1 text-story-ink-2">of residents: stand-in fidelity falls</p>
        </div>
      </div>
      <div className="mt-6 grid grid-cols-2 text-[0.8125rem] text-story-ink-2">
        <p className="pr-3 text-right">
          <span aria-hidden="true" className="mr-1.5 inline-block size-2.5 rounded-sm" style={{ background: DIVERGING.negative }} />
          Matching → against
        </p>
        <p className="pl-3">
          <span aria-hidden="true" className="mr-1.5 inline-block size-2.5 rounded-sm" style={{ background: DIVERGING.positive }} />
          Against → matching
        </p>
      </div>
      <ul className="mt-2 space-y-3">
        {current.rows.map((row) => (
          <li key={row.label}>
            <p className="mb-1 text-[0.8125rem] text-story-ink">{row.label}</p>
            <div className="relative grid h-6 grid-cols-2">
              <div className="flex items-center justify-end gap-2 pr-px">
                <span className="text-xs tabular-nums text-story-ink">
                  {row.loss === null ? "—" : formatValue(row.loss, "percent")}
                </span>
                <div
                  className="h-full rounded-l-[3px]"
                  style={{ width: width(row.loss), background: DIVERGING.negative }}
                />
              </div>
              <div className="flex items-center gap-2 pl-px">
                <div
                  className="h-full rounded-r-[3px]"
                  style={{ width: width(row.gain), background: DIVERGING.positive }}
                />
                <span className="text-xs tabular-nums text-story-ink">
                  {row.gain === null ? "—" : formatValue(row.gain, "percent")}
                </span>
              </div>
              <div className="absolute inset-y-[-4px] left-1/2 w-px" style={{ background: INK.axis }} aria-hidden="true" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
