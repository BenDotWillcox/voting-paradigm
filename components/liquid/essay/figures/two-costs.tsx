import * as React from "react";

import { EssayFigure } from "@/components/liquid/essay/essay-figure";
import { ESSAY_FIGURES } from "@/lib/liquid/essay/figures";
import { seriesColor } from "@/lib/story/palette";

/**
 * Figure 2: the two costs of a representative as a quadrant chart, in the
 * manner of a political-spectrum plot. The vertical axis is who chooses your
 * stand-in (your district, or you); the horizontal axis is how many you have
 * (one for everything, or one per topic). Each quadrant is one combination,
 * tinted by both: a neutral wash where your district chooses and a green one
 * where you do, deeper for one per topic. Representative democracy, the
 * personal proxy and one per topic are the three the model compares; the
 * fourth quadrant exists in real life but is not modelled. Liquid democracy
 * is the bottom half. A drawing: no data.
 */

/** Who casts your ballot on each of eight topics. Letters name people, so colour is never the only cue. */
type Strip = readonly string[];

const REPRESENTATIVE: Strip = ["R", "R", "R", "R", "R", "R", "R", "R"];
const PROXY: Strip = ["A", "A", "A", "A", "A", "A", "A", "A"];
const PER_TOPIC: Strip = ["A", "B", "A", "C", "D", "B", "R", "E"];
const ELECTED_PER_JOB: Strip = ["W", "W", "X", "Y", "W", "Z", "X", "Y"];

const PERSON_SLOT: Record<string, number> = { A: 0, B: 1, C: 2, D: 3, E: 6 };

function ringFor(person: string, muted: boolean): string {
  if (muted || person === "R" || !(person in PERSON_SLOT)) return "var(--story-axis)";
  return seriesColor(PERSON_SLOT[person]);
}

function TopicStrip({ people, label, muted = false }: { people: Strip; label: string; muted?: boolean }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={label}>
      {people.map((person, index) => (
        <li
          key={index}
          className={`flex size-6 items-center justify-center rounded-full text-[0.6875rem] font-semibold ${
            muted ? "border border-dashed border-story-axis text-story-muted" : "text-story-ink"
          }`}
          style={muted ? undefined : { boxShadow: `inset 0 0 0 2px ${ringFor(person, muted)}` }}
          title={`Topic ${index + 1}: ${person === "R" ? "your representative" : `person ${person}`}`}
        >
          {person}
        </li>
      ))}
    </ul>
  );
}

type Quadrant = "representative" | "elected" | "proxy" | "perTopic";

interface Cell {
  name: string;
  text: string;
  people: Strip;
  stripLabel: string;
  note?: string;
  muted?: boolean;
}

const CELLS: Record<Quadrant, Cell> = {
  representative: {
    name: "Representative democracy",
    text: "Your district elects one person, who votes for you on every topic.",
    people: REPRESENTATIVE,
    stripLabel: "All eight topics go to your representative",
  },
  elected: {
    name: "Separately elected offices",
    text: "Your district elects someone for each job, such as a school board or a sheriff.",
    people: ELECTED_PER_JOB,
    stripLabel: "Topics go to different people your district elected",
    note: "Not in the model",
    muted: true,
  },
  proxy: {
    name: "Personal proxy",
    text: "You choose one person, by their voting record, to vote for you on every topic. Close to what James C. Miller III proposed in 1969.",
    people: PROXY,
    stripLabel: "All eight topics go to one person you chose",
  },
  perTopic: {
    name: "One per topic",
    text: "You choose a different person for each topic, or keep a topic with your representative.",
    people: PER_TOPIC,
    stripLabel: "Topics go to different people you chose, one kept with your representative",
  },
};

/** The quadrant's wash: hue by who chooses, depth by how many stand-ins. */
const WASH: Record<Quadrant, string> = {
  representative: "color-mix(in srgb, var(--story-axis) 14%, var(--story-surface))",
  elected: "color-mix(in srgb, var(--story-axis) 28%, var(--story-surface))",
  proxy: "color-mix(in srgb, var(--story-series-3) 9%, var(--story-surface))",
  perTopic: "color-mix(in srgb, var(--story-series-3) 18%, var(--story-surface))",
};

/** The two axes, drawn through the middle of the chart. */
const AXIS_LINE = "2px solid var(--story-ink-2)";

function QuadrantCell({ quadrant, className }: { quadrant: Quadrant; className: string }) {
  const cell = CELLS[quadrant];
  return (
    <section
      className={`flex min-h-[11rem] flex-col p-3 sm:p-4 ${className}`}
      style={{
        backgroundColor: WASH[quadrant],
        ...(quadrant === "representative" || quadrant === "proxy" ? { borderRight: AXIS_LINE } : {}),
        ...(quadrant === "representative" || quadrant === "elected" ? { borderBottom: AXIS_LINE } : {}),
      }}
    >
      <h3 className="font-story-mono text-[0.6875rem] tracking-[0.12em] text-story-ink uppercase">{cell.name}</h3>
      {cell.note ? (
        <p className="mt-1 font-story-mono text-[0.625rem] tracking-[0.08em] text-story-muted uppercase">
          {cell.note}
        </p>
      ) : null}
      <p className={`mt-2 text-[0.8125rem] leading-snug ${cell.muted ? "text-story-muted" : "text-story-ink-2"}`}>
        {cell.text}
      </p>
      <div className="mt-auto">
        <TopicStrip people={cell.people} label={cell.stripLabel} muted={cell.muted} />
      </div>
    </section>
  );
}

function AxisEnd({ title, detail, align = "center" }: { title: string; detail: string; align?: "left" | "right" | "center" }) {
  const text = align === "left" ? "text-left" : align === "right" ? "text-right" : "text-center";
  return (
    <div className={text}>
      <p className="text-[0.8125rem] font-semibold leading-snug text-story-ink">{title}</p>
      <p className="font-story-mono text-[0.625rem] tracking-[0.08em] text-story-muted uppercase">{detail}</p>
    </div>
  );
}

export function TwoCostsFigure({ number }: { number: number }) {
  const left = <AxisEnd title="One stand-in for everything" detail="Bundled" align="left" />;
  const right = <AxisEnd title="A stand-in for each topic" detail="Unbundled" align="right" />;
  return (
    <EssayFigure number={number} caption={ESSAY_FIGURES["two-costs"].caption}>
      <div className="space-y-2">
        <AxisEnd title="Your district chooses" detail="Shared: diluted" />
        {/* Narrow screens put the horizontal axis's ends above the chart. */}
        <div className="flex justify-between gap-4 sm:hidden">
          {left}
          {right}
        </div>
        <div className="grid items-center gap-3 sm:grid-cols-[7rem_minmax(0,1fr)_7rem]">
          <div className="hidden sm:block">{left}</div>
          <div
            className="grid grid-cols-2 overflow-hidden rounded-md ring-1 ring-story-grid"
            role="group"
            aria-label="Four ways to be represented: who chooses your stand-in, against how many you have"
          >
            <QuadrantCell quadrant="representative" className="" />
            <QuadrantCell quadrant="elected" className="" />
            <QuadrantCell quadrant="proxy" className="" />
            <QuadrantCell quadrant="perTopic" className="" />
          </div>
          <div className="hidden sm:block">{right}</div>
        </div>
        <AxisEnd title="You choose" detail="Your own: liquid democracy" />
      </div>

      <div className="mt-5 border-t border-story-grid pt-3 text-[0.75rem] leading-snug text-story-ink-2">
        <p>
          <span className="font-semibold text-story-ink">Direct democracy</span> has no stand-in at all: you vote,
          or the question goes uncounted for you.
        </p>
        <p className="mt-1 text-story-muted">
          Each circle is one of your eight topics, lettered by who casts your ballot on it. R is your
          representative.
        </p>
      </div>
    </EssayFigure>
  );
}
