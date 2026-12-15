"use client";

import * as React from "react";

import { FigureSelect } from "@/components/liquid/essay/charts/level-toggle";
import { useReducedMotion } from "@/components/story/chart";
import { formatLevel, formatValue } from "@/lib/liquid/essay/arrangements";
import type { FollowExample, FollowOutcome } from "@/lib/liquid/essay/follow-vote";
import { seriesColor } from "@/lib/story/palette";
import { cn } from "@/lib/utils";

export interface FollowQuestion {
  question: number;
  topic: string;
  examples: Partial<Record<FollowOutcome, FollowExample[]>>;
}

const labels: Record<FollowOutcome, string> = {
  own: "Resident votes",
  delegate: "First delegate votes",
  chain: "A later delegate votes",
  fallback: "Representative steps in",
  kept: "Kept with representative",
  none: "No ballot counted",
};
const routes = ["delegate", "chain", "fallback"] as const;
export type RouteCounts = Record<typeof routes[number], number>;

const word = (ballot: FollowExample["ballot"]) => ballot === "y" ? "Yes" : "No";

function VotePath({ example }: { example: FollowExample }) {
  const reduced = useReducedMotion();
  const [step, setStep] = React.useState<number | null>(null);
  const { chain, resident, ballot, wants, end, loopsTo, representative, voted } = example;
  const needsRep = !voted[voted.length - 1];
  const path = [...chain];
  if (loopsTo !== null) path.push(loopsTo);
  if (needsRep) path.push(representative);
  const last = path.length - 1;
  const choice = word(wants);
  const decided = path[last];
  const playing = step !== null && !reduced;

  React.useEffect(() => {
    if (step === null || reduced) return;
    const timer = window.setTimeout(() => setStep(step < last ? step + 1 : null), 1150);
    return () => window.clearTimeout(timer);
  }, [step, last, reduced]);

  const ending = end === "loop"
    ? `Resident ${chain[chain.length - 1]} chose ${loopsTo}, closing the loop. The vote goes back to ${resident}’s representative.`
    : end === "kept"
      ? `Resident ${chain[chain.length - 1]} chose no further delegate. The vote goes back to ${resident}’s representative.`
      : example.outcome === "own"
        ? "A resident’s own vote always comes first."
        : needsRep
          ? `Resident ${resident} kept this topic with their representative.`
          : `Resident ${decided} is the first person in the chain to vote. Their ballot counts for ${resident}.`;

  return (
    <div className="@container">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-story-ink">
          Resident {resident} {example.outcome === "own" ? "votes" : "would vote"} “{choice}”
        </p>
        {last > 0 && !reduced && (
          <button
            type="button"
            className="rounded-full px-3 py-1 text-xs text-story-ink-2 ring-1 ring-story-grid hover:ring-story-axis"
            onClick={() => setStep(playing ? null : 0)}
          >
            {playing ? "Show full path" : "Replay"}
          </button>
        )}
      </div>
      <ol
        aria-label="Whose ballot counts"
        className={cn("mt-4 flex flex-col", path.length <= 4 && "@xl:flex-row")}
      >
        {path.map((id, i) => {
          const rep = i === last && needsRep;
          const loop = loopsTo !== null && i === chain.length;
          const role = loop ? "Loop back to" : rep ? `${resident}’s representative` :
            i === 0 ? "Original voter" : i === 1 ? "First delegate" : `Delegate ${i}`;
          const casts = i === last && ballot !== null;
          const active = playing && step === i;
          const horizontal = path.length <= 4;
          return (
            <li key={i} className={cn("flex flex-col", horizontal && "@xl:flex-1 @xl:flex-row @xl:items-stretch")}>
              {i > 0 && (
                <span aria-hidden="true" className={cn("pl-4 text-sm text-story-muted", horizontal && "@xl:flex @xl:items-center @xl:px-2")}>
                  <span className={horizontal ? "@xl:hidden" : ""}>↓</span>
                  {horizontal && <span className="hidden @xl:inline">→</span>}
                </span>
              )}
              <div
                className={cn(
                  "flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2 rounded-md px-3 py-2 text-[0.8125rem] ring-1 motion-safe:transition-all",
                  horizontal && "@xl:flex-col @xl:items-start @xl:justify-center @xl:gap-1 @xl:py-3",
                  casts ? "bg-story-ink text-story-surface ring-story-ink" : "text-story-ink ring-story-grid",
                  active && "outline-2 outline-offset-2 outline-story-ink",
                  playing && i > step && "opacity-30 dark:opacity-65"
                )}
                style={!casts && i > 0 && !rep ? { background: `color-mix(in srgb, ${seriesColor(0)} 8%, transparent)` } : undefined}
              >
                <span><span className="block text-xs">{role}</span><strong className="font-semibold">Resident {id}</strong></span>
                <span>{casts ? `Votes ${word(ballot)}` : rep ? "Absent" : loop ? "Already skipped" : "Skips"}</span>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 space-y-1 text-sm leading-relaxed text-story-ink-2" aria-live="polite">
        <p>{ending}</p>
        <p className="font-semibold text-story-ink">
          {ballot === null ? `No ballot counts for resident ${resident}.` :
            `The “${word(ballot)}” ballot ${ballot === wants ? "matches" : "goes against"} resident ${resident}’s choice.`}
        </p>
      </div>
    </div>
  );
}

/** Start with a complete chain. The three shortcuts always return to the same question. */
export function FollowVote({ questions, counts, turnout }: {
  questions: FollowQuestion[];
  counts: RouteCounts;
  turnout: number;
}) {
  const total = counts.delegate + counts.chain + counts.fallback;
  const [questionIndex, setQuestion] = React.useState(0);
  const [outcome, setOutcome] = React.useState<FollowOutcome>("chain");
  const [pick, setPick] = React.useState(0);
  const question = questions[questionIndex];
  const options = (Object.keys(labels) as FollowOutcome[]).filter((key) => question.examples[key]?.length);
  const pool = question.examples[outcome]!;
  const example = pool[pick];

  function show(next: number, route: FollowOutcome) {
    const examples = questions[next].examples;
    setQuestion(next);
    setOutcome(examples[route]?.length ? route : "chain");
    setPick(0);
  }

  return (
    <div>
      <h3 className="text-base font-semibold text-story-ink">Where do delegated votes go?</h3>
      <p className="mt-1 text-xs text-story-muted">
        {total.toLocaleString("en-US")} delegated votes across the example city · {formatLevel(turnout)} turnout
      </p>
      <div className="mt-4 grid grid-cols-3 gap-1.5" role="group" aria-label="Follow a vote on the civil rights question">
        {routes.map((key, i) => (
          <button
            key={key} type="button" aria-pressed={outcome === key && questionIndex === 0}
            onClick={() => show(0, key)}
            className="flex flex-col items-center gap-1 rounded-md px-1 py-2 text-center text-xs text-story-ink-2 ring-1 ring-story-grid hover:ring-story-axis aria-pressed:bg-story-ink aria-pressed:text-story-surface aria-pressed:ring-story-ink"
          >
            <span className="text-base font-semibold tabular-nums">{formatValue(counts[key] / total, "percent")}</span>
            {["First delegate", "Further along", "No delegate votes"][i]}
          </button>
        ))}
      </div>
      <div className="mt-5 border-t border-story-grid pt-4">
        <p className="mb-2 text-xs text-story-muted">
          {question.topic} · Question {question.question + 1}{example.end === "loop" ? " · A loop" : ""}
        </p>
        <VotePath example={example} key={`${question.question}-${example.resident}`} />
      </div>
      <details className="mt-4 border-t border-story-grid pt-3 text-[0.8125rem] text-story-ink-2">
        <summary className="cursor-pointer font-medium hover:text-story-ink">Explore other votes</summary>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <FigureSelect label="Topic" options={questions.map((_, i) => i)} format={(i) => questions[i].topic}
            value={questionIndex} onChange={(next) => show(next, outcome)} />
          <FigureSelect label="Outcome" options={options} format={(key) => labels[key]}
            value={outcome} onChange={(next) => show(questionIndex, next)} />
          {pool.length > 1 && (
            <button type="button" onClick={() => setPick((pick + 1) % pool.length)}
              className="rounded-full px-3 py-1.5 ring-1 ring-story-grid hover:ring-story-axis">
              Another resident
            </button>
          )}
        </div>
      </details>
    </div>
  );
}
