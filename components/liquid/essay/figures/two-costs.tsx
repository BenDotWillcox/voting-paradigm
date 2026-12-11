import * as React from "react";

import { EssayFigure } from "@/components/liquid/essay/essay-figure";
import { ESSAY_FIGURES } from "@/lib/liquid/essay/figures";
import { seriesColor } from "@/lib/story/palette";

/**
 * Figure 2: the two costs of a representative as a two-by-two. Rows: who
 * chooses your stand-in (your district, or you). Columns: how many you have
 * (one for everything, or one per topic). Representative democracy, the
 * personal proxy and liquid democracy are the three the model compares; the
 * fourth cell exists in real life but is not modelled. A drawing: no data.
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

interface Cell {
  name: string;
  text: string;
  people: Strip;
  stripLabel: string;
  note?: string;
  muted?: boolean;
}

const CELLS: Record<"representative" | "elected" | "proxy" | "liquid", Cell> = {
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
  liquid: {
    name: "Liquid democracy, topic by topic",
    text: "You choose a different person for each topic, or keep a topic with your representative.",
    people: PER_TOPIC,
    stripLabel: "Topics go to different people you chose, one kept with your representative",
  },
};

function CellCard({ cell }: { cell: Cell }) {
  return (
    <section
      className={`flex h-full flex-col rounded-md p-4 ${
        cell.muted ? "border border-dashed border-story-axis" : "ring-1 ring-story-grid"
      }`}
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

function AxisHeader({ title, cost }: { title: string; cost: string }) {
  return (
    <div>
      <p className="text-[0.8125rem] font-semibold leading-snug text-story-ink">{title}</p>
      <p className="font-story-mono text-[0.625rem] tracking-[0.08em] text-story-muted uppercase">{cost}</p>
    </div>
  );
}

function Step({ label, detail, direction }: { label: string; detail: string; direction: "down" | "right" }) {
  return (
    <div
      className={`flex items-center justify-center gap-1.5 text-center ${direction === "right" ? "flex-col" : ""}`}
    >
      <span aria-hidden="true" className="text-sm leading-none text-story-ink-2">
        {direction === "down" ? "↓" : "→"}
      </span>
      <span className="text-[0.6875rem] leading-tight text-story-ink-2">
        <span className="font-semibold text-story-ink">{label}</span>
        <span className="block text-story-muted">{detail}</span>
      </span>
    </div>
  );
}

const STEP_ONE = { label: "Step 1", detail: "you choose: no dilution" };
const STEP_TWO = { label: "Step 2", detail: "one per topic: no bundling" };

export function TwoCostsFigure({ number }: { number: number }) {
  return (
    <EssayFigure number={number} caption={ESSAY_FIGURES["two-costs"].caption}>
      {/* Wide screens: the two-by-two, with the model's two steps drawn between cells. */}
      <div
        className="hidden gap-x-3 gap-y-2 sm:grid"
        style={{ gridTemplateColumns: "7.5rem minmax(0,1fr) 5.5rem minmax(0,1fr)" }}
      >
        <div />
        <AxisHeader title="One stand-in for everything" cost="Bundled" />
        <div />
        <AxisHeader title="A stand-in for each topic" cost="Unbundled" />

        <div className="self-center">
          <AxisHeader title="Your district chooses" cost="Shared: diluted" />
        </div>
        <CellCard cell={CELLS.representative} />
        <div />
        <CellCard cell={CELLS.elected} />

        <div />
        <Step {...STEP_ONE} direction="down" />
        <div />
        <div />

        <div className="self-center">
          <AxisHeader title="You choose" cost="Your own" />
        </div>
        <CellCard cell={CELLS.proxy} />
        <Step {...STEP_TWO} direction="right" />
        <CellCard cell={CELLS.liquid} />
      </div>

      {/* Narrow screens: the model's path in order, then the cell it leaves out. */}
      <div className="space-y-2 sm:hidden">
        <CellCard cell={CELLS.representative} />
        <Step {...STEP_ONE} direction="down" />
        <CellCard cell={CELLS.proxy} />
        <Step {...STEP_TWO} direction="down" />
        <CellCard cell={CELLS.liquid} />
        <div className="pt-2">
          <CellCard cell={CELLS.elected} />
        </div>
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
