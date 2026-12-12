"use client";

import * as React from "react";

import { EssayFigure } from "@/components/liquid/essay/essay-figure";
import type { DataTableProps } from "@/components/story/story-figure";
import { ARRANGEMENTS } from "@/lib/liquid/essay/arrangements";
import { ESSAY_FIGURES } from "@/lib/liquid/essay/figures";
import { cn } from "@/lib/utils";

const STANDS = [
  { key: "representative", label: "Representative", short: "Rep.", color: ARRANGEMENTS.representative_with_direct.color },
  { key: "proxy", label: "Personal proxy", short: "Proxy", color: ARRANGEMENTS.proxy_representative_fallback.color },
  { key: "delegate", label: "One per topic", short: "Per topic", color: ARRANGEMENTS.liquid_representative_fallback.color },
] as const;
const TICKS = [0, 25, 50, 75, 100];

export type Agreement = Record<(typeof STANDS)[number]["key"], number[]>;

interface Results {
  /** Sums of agreement in thousandths, by topic. */
  agreement: Agreement;
  /** Counts of matches on the separate scored questions, by topic. */
  scored: Agreement;
}

export interface ResidentProfile extends Results {
  id: number;
  district: number;
  representative: number;
  /** Null means the resident kept their representative under this arrangement. */
  proxy: number | null;
  delegate: Array<number | null>;
}

interface ChartProps {
  number: number;
  topics: string[];
  questions: number;
  scoredPerTopic: number;
  turnout: string;
  residents: ResidentProfile[];
  aggregate: Results & { count: number };
}

const percent = (digits: number) =>
  new Intl.NumberFormat("en-US", { style: "percent", minimumFractionDigits: digits, maximumFractionDigits: digits });
const tenths = percent(1);
const hundredths = percent(2);

function comparisonRows(
  topics: string[],
  scoredPerTopic: number,
  aggregate: ChartProps["aggregate"],
  resident: ResidentProfile | null
) {
  const { agreement, scored } = resident ?? aggregate;
  const people = resident ? 1 : aggregate.count;
  return ["All eight topics", ...topics].map((label, index) => {
    const topic = index - 1;
    const overall = index === 0;
    const count = people * (overall ? topics.length : 1);
    const value = (values: number[]) => overall ? values.reduce((a, b) => a + b, 0) : values[topic];
    const totals = STANDS.map(({ key }) => value(agreement[key]));
    const best = Math.max(...totals);
    const shares = totals.map((total) => total / (1000 * count));
    // A small overall lead can disappear at one decimal place. Only show
    // the extra digit when a lower score would look tied for first.
    const leading = tenths.format(best / (1000 * count));
    const nearTie = shares.some((share, i) => totals[i] < best && tenths.format(share) === leading);
    const format = nearTie ? hundredths : tenths;
    const kept = !overall && resident?.delegate[topic] === null;
    const standIn = !resident || overall ? null : resident.delegate[topic] ?? resident.representative;
    const scores = STANDS.map((stand, i) => {
      const id = resident && (stand.key === "delegate" ? standIn : resident[stand.key] ?? resident.representative);
      const name = id === null ? stand.label : `${stand.label} · Resident ${id}`;
      return {
        ...stand,
        name,
        share: shares[i],
        text: format.format(shares[i]),
        highest: totals[i] === best,
        matches: value(scored[stand.key]),
      };
    });
    return { label, overall, kept, standIn, scores, scoredTotal: count * scoredPerTopic };
  });
}

type ComparisonRow = ReturnType<typeof comparisonRows>[number];

function Percentage({ score }: { score: ComparisonRow["scores"][number] }) {
  return (
    <span
      className={cn("inline-block rounded px-1.5 py-0.5 tabular-nums", score.highest && "font-semibold")}
      style={score.highest ? { backgroundColor: `color-mix(in srgb, ${score.color} 15%, transparent)` } : undefined}
    >
      {score.text}
      {score.highest && <span className="sr-only"> (highest agreement)</span>}
    </span>
  );
}

function dataTable(rows: ComparisonRow[], resident: ResidentProfile | null, subject: string): DataTableProps {
  return {
    caption: `${subject} — agreement on new questions and matches on the scored questions`,
    columns: [
      { key: "topic", label: "Topic" },
      { key: "representative", label: resident ? `Representative (${resident.representative})` : "Representative", numeric: true },
      {
        key: "proxy",
        label: !resident ? "Personal proxy" : resident.proxy === null ? "Proxy (kept representative)" : `Personal proxy (${resident.proxy})`,
        numeric: true,
      },
      ...(resident ? [{ key: "person", label: "Topic choice" }] : []),
      { key: "delegate", label: "One per topic", numeric: true },
      ...STANDS.map(({ key, label }) => ({ key: `scored_${key}`, label: `Scored · ${label}`, numeric: true })),
    ],
    rows: rows.map(({ label, standIn, kept, scores, scoredTotal }) => {
      const row: DataTableProps["rows"][number] = {
        topic: label,
        person: standIn === null ? "—" : kept ? `Kept with representative ${standIn}` : `Resident ${standIn}`,
      };
      for (const score of scores) {
        row[score.key] = <Percentage score={score} />;
        row[`scored_${score.key}`] = `${score.matches.toLocaleString("en-US")} of ${scoredTotal.toLocaleString("en-US")}`;
      }
      return row;
    }),
  };
}

// On small screens give the dots a full-width track below the numbers.
const ROW = "grid items-center gap-x-3 grid-cols-1 @sm:grid-cols-[minmax(0,1fr)_12rem] @xl:grid-cols-[10.5rem_minmax(0,1fr)_12rem]";
const TRACK = "relative col-span-full row-start-3 @sm:row-start-2 @xl:col-span-1 @xl:col-start-2 @xl:row-start-1";
const VALUES = "grid grid-cols-3 text-right @max-sm:text-left";

function AgreementPlot({ rows, subject }: { rows: ComparisonRow[]; subject: string }) {
  return (
    <div className="mt-4 @container">
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] text-story-ink-2" aria-label="Dots from top to bottom">
        {STANDS.map((stand) => (
          <li key={stand.key} className="flex items-center gap-2">
            <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: stand.color }} />
            {stand.label}
          </li>
        ))}
      </ul>
      <div className={cn(ROW, "mt-3 text-[0.6875rem] text-story-muted")} aria-hidden="true">
        <span className="hidden @sm:block">Topic</span>
        <div className={cn(TRACK, "h-6 tabular-nums")}>
          {TICKS.map((tick) => (
            <span
              key={tick}
              className="absolute top-1/2 -translate-y-1/2"
              style={{ left: `${tick}%`, transform: `translateX(-${tick === 0 || tick === 100 ? tick : 50}%)` }}
            >
              {tick}%
            </span>
          ))}
        </div>
        <div className={VALUES}>
          {STANDS.map(({ key, short }) => <span key={key} className="px-1.5">{short}</span>)}
        </div>
      </div>
      <ul aria-label={`Agreement for ${subject}`} className="text-[0.8125rem] text-story-ink">
        {rows.map(({ label, overall, kept, standIn, scores }) => (
          <li
            key={label}
            className={cn(
              ROW, "border-t border-story-grid/60 pt-2 last:border-b @xl:py-0",
              overall && "font-semibold [&+li]:border-story-axis"
            )}
          >
            <span className="leading-tight">
              {label}
              {kept && <span className="block text-[0.6875rem] text-story-muted">Kept with representative {standIn}</span>}
            </span>
            <span className={cn(TRACK, "h-11 @xl:h-12")} aria-hidden="true">
              {TICKS.map((tick) => (
                <span key={tick} className="absolute inset-y-0 w-px bg-story-grid/80" style={{ left: `${tick}%` }} />
              ))}
              {scores.map((score, i) => (
                <span
                  key={score.key}
                  title={`${score.name} · ${score.text}`}
                  className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full motion-safe:transition-[left] motion-safe:duration-300"
                  style={{ left: `${score.share * 100}%`, top: `calc(50% + ${(i - 1) * 12}px)`, background: score.color }}
                />
              ))}
            </span>
            <span className={VALUES}>
              {scores.map((score) => (
                <span key={score.key} className="whitespace-nowrap">
                  <span className="sr-only">{score.name} </span>
                  <span aria-hidden="true" className="inline-block size-2 rounded-full @sm:hidden" style={{ background: score.color }} />
                  <Percentage score={score} />
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-story-muted">Shading marks the highest agreement in each row, including ties.</p>
    </div>
  );
}

export function OneResidentChart({ number, topics, questions, scoredPerTopic, turnout, residents, aggregate }: ChartProps) {
  const [index, setIndex] = React.useState<number | null>(0);
  const resident = index === null ? null : residents[index];
  const subject = resident ? `Resident ${resident.id}` : `${aggregate.count}-resident average`;
  // The first retained topic in the deterministic browsing order illustrates
  // how one person can fill two roles. Keep the full set browsable as well.
  const example = residents.findIndex((r, i) => i > 0 && r.delegate.includes(null));
  const choices = example > 0 ? [0, example, null] : [0, null];
  const delegated = resident?.delegate.filter((id) => id !== null) ?? [];
  const people = new Set(delegated).size;
  const rows = comparisonRows(topics, scoredPerTopic, aggregate, resident);
  const [rep, proxy, split] = rows[0].scores;
  return (
    <EssayFigure
      number={number}
      caption={
        <>
          {resident?.proxy === null ? (
            <>Resident {resident.id} keeps their representative instead of choosing a personal proxy.
              Both give {rep.text} agreement, compared with {split.text} when choosing by topic.</>
          ) : (
            <>{resident ? `For resident ${resident.id}` : `Across these ${aggregate.count} residents`}, agreement averages{" "}
              {rep.text} with the district representative, {proxy.text} with one personal proxy and{" "}
              {split.text} when choosing by topic.</>
          )}{" "}
          Each dot shows how often the stand-in and resident would vote alike on new questions.
          A topic kept with the representative counts at the representative’s rate.
        </>
      }
      table={dataTable(rows, resident, subject)}
      method={
        <>
          <p>
            At {turnout} turnout, residents compare past voting records. They keep their representative if nobody
            scores higher, or if they have no record to compare. The model tests agreement on{" "}
            {questions.toLocaleString("en-US")} new questions per topic. Each topic counts equally in the top row.
          </p>
          <p>
            The average includes the {aggregate.count} residents who chose a personal proxy and at least one topic
            delegate. Among them, resident {residents[0].id} was closest to the middle across four measures taken
            together. These were agreement with their representative, the change from choosing a proxy, the further
            change from choosing by topic, and the number of past votes they cast. “Another resident” cycles through
            all {residents.length} residents who delegated at least one topic.
          </p>
          <p>
            The dots compare how the two people would vote on the same new questions. Later figures follow whose
            ballot actually counted when a resident skipped a vote. The data table also shows matches on the
            city’s {scoredPerTopic} scored questions per topic. Those questions were held out of the choice, and
            their smaller sample makes the results more sensitive to chance.
          </p>
        </>
      }
    >
      <h3 className="text-base font-semibold text-story-ink">{ESSAY_FIGURES["one-resident"].caption}</h3>
      <p className="mt-1 text-xs text-story-muted">{questions.toLocaleString("en-US")} new questions per topic · {turnout} turnout</p>
      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Choose a resident or the average">
        {choices.map((choice) => (
          <button
            key={choice ?? "average"}
            type="button"
            aria-pressed={index === choice}
            onClick={() => setIndex(choice)}
            className={cn(
              "rounded-full px-3 py-1 text-[0.8125rem] tabular-nums ring-1 transition-colors",
              index === choice
                ? "bg-story-ink text-story-surface ring-story-ink"
                : "text-story-ink-2 ring-story-grid hover:text-story-ink hover:ring-story-axis"
            )}
          >
            {choice === null ? `${aggregate.count}-resident average` : `Resident ${residents[choice].id}`}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setIndex(((index ?? 0) + 1) % residents.length)}
          className="rounded-full px-3 py-1 text-[0.8125rem] text-story-ink-2 ring-1 ring-story-grid hover:text-story-ink hover:ring-story-axis sm:ml-auto"
        >
          Another resident
        </button>
      </div>
      <p className="mt-3 text-[0.8125rem] text-story-ink-2" aria-live="polite" aria-atomic="true">
        {resident ? (
          <>
            <span className="font-semibold text-story-ink">{subject}</span> · District {resident.district} · Representative {resident.representative}
            {resident.proxy === null ? " · Kept representative instead of a proxy" : ` · Proxy ${resident.proxy}`}
            {" · "}{delegated.length} of {topics.length} topics delegated to {people} {people === 1 ? "person" : "people"}
          </>
        ) : (
          <>Average for the {aggregate.count} residents who chose a personal proxy and delegated at least one topic.</>
        )}
      </p>
      <AgreementPlot rows={rows} subject={subject} />
    </EssayFigure>
  );
}
