"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, RotateCcw, Scale } from "lucide-react";
import type { MeasureTrace } from "@/types/delegation";
import { cn } from "@/lib/utils";
import { useAccount } from "./account-provider";
import { choiceLabel } from "./ballots";
import { useExerciseStep, type ExerciseStep } from "./exercise-bridge";
import { percent, personLabel } from "./people";
import { routeChanged, suggestThreshold } from "./trace-data";
import { thresholdStage, votesSent } from "./trace-exercise-data";

type Route = MeasureTrace["routing"];
type Props = {
  trace: MeasureTrace;
  original: MeasureTrace;
  onChange: (value: number) => void;
  exercise: boolean;
  pinned: boolean;
};

const smallButton = "inline-flex min-h-8 items-center justify-center gap-1 whitespace-nowrap rounded-md px-2 text-xs font-medium text-liquid-outgoing hover:bg-accent disabled:text-muted-foreground disabled:hover:bg-transparent";

export function TraceThreshold({ trace, original, onChange, exercise, pinned }: Props) {
  const id = useId();
  const { practice, directory } = useAccount();
  const bar = useRef<HTMLDivElement>(null);
  const details = useRef<HTMLDivElement>(null);
  const [compare, setCompare] = useState(false);
  const [reviewed, setReviewed] = useState<number>();
  const current = trace.routing.threshold;
  const normal = original.routing.threshold;
  const changed = current !== normal;
  const comparing = changed && compare && (!exercise || reviewed === current);
  const initial = original.routing.viewer;
  const topic = exercise ? original.scores.find((s) => s.text === initial?.category) : undefined;
  const score = topic?.probability;
  const suggested = score == null ? suggestThreshold(original) : original.sweep.find((s) => s.threshold > score)?.threshold;
  const min = trace.sweep[0].threshold;
  const max = trace.sweep[trace.sweep.length - 1].threshold;

  function step(): ExerciseStep {
    const before = original.routing.outcomes;
    const after = trace.routing.outcomes;
    const viewer = trace.routing.viewer;
    if (!topic || score == null || suggested === undefined || !initial?.choice || initial.representative ||
      !viewer || !before || !after) return {
      current: 1, total: 3,
      instruction: <><strong>Select Restart</strong> to restore the sample tax delegation.</>,
    };
    const stage = thresholdStage(normal, current, score, reviewed);
    const first = personLabel(directory, initial.resolver);
    if (stage === "complete") return {
      current: 3, total: 3, complete: true,
      evidence: `At ${percent(normal)}, ${first}’s ${voteLabel(original.routing)} counts for you again.`,
      instruction: "The trial left your saved ballot unchanged.",
    };
    if (stage === "raise") return {
      current: 1, total: 3,
      evidence: `“${topic.text}” scores ${percent(score)} on the senior property tax freeze.`,
      instruction: changed
        ? <><strong>Move the slider above {percent(score)}</strong> to rule out this match.</>
        : <><strong>Select Try {percent(suggested)}</strong> to see who votes instead.</>,
    };
    if (stage === "compare") {
      const person = viewer.representative ?? viewer.resolver;
      const next = (viewer.representative ? "Your representative " : "") + personLabel(directory, person);
      const result = voteLabel(trace.routing);
      const vote = result === voteLabel(original.routing) ? `Your vote stays ${result}.` : `Your vote changes to ${result}.`;
      return {
        current: 2, total: 3,
        evidence: !viewer.choice ? "No ballot covers your vote at this threshold."
          : person === initial.resolver ? `${next} still votes for you.`
          : `${next} takes over from ${first}. ${vote}`,
        instruction: <><strong>Select Compare</strong> to check the citywide totals.</>,
      };
    }
    const extra = after.representative - before.representative;
    return {
      current: 3, total: 3,
      evidence: `Delegates decide ${after.delegate} of ${votesSent(trace.voters, trace.routing)} votes sent to them.` +
        (extra > 0 ? ` District reps cover ${extra} more ${extra === 1 ? "vote" : "votes"}.` : ""),
      instruction: <><strong>Select Reset</strong> to restore the {percent(normal)} threshold.</>,
    };
  }
  useExerciseStep("threshold", exercise ? step() : null);

  // The bar is sticky. Use the top of Results to bring the evidence back
  // even when changing the threshold from farther down the page.
  useLayoutEffect(() => {
    const slider = bar.current;
    const start = slider?.parentElement;
    const panel = start?.closest('[aria-label="Account content"]');
    if (!exercise || !slider || !start || !panel) return;
    const reveal = () => {
      // The sticky slider sits below the account's padding. Align its
      // normal position there too, or it covers the comparison headings.
      const top = panel.getBoundingClientRect().top + parseFloat(getComputedStyle(panel).paddingTop);
      panel.scrollTop += start.getBoundingClientRect().top - top;
    };
    reveal();
    const resize = new ResizeObserver(reveal);
    resize.observe(panel);
    resize.observe(slider);
    return () => resize.disconnect();
  }, [exercise, comparing, current]);

  function toggleComparison() {
    // The controls stay visible while the reader is further down the page.
    // Reveal the comparison inside the app without scrolling the outer page.
    if (!exercise && !compare && bar.current && details.current) {
      const panel = bar.current.closest('[aria-label="Account content"]');
      const offset = details.current.getBoundingClientRect().top - bar.current.getBoundingClientRect().bottom;
      if (panel && offset < 0) panel.scrollTop += offset - 12;
    }
    if (exercise) setReviewed(current);
    setCompare(!comparing);
  }

  function selectThreshold(next: number) {
    if (exercise) {
      // Count only the trial the reader actually opened with Compare.
      if (next !== normal || reviewed !== current) setReviewed(undefined);
      setCompare(false);
    } else if (next === normal) {
      setCompare(false);
    }
    onChange(next);
  }
  return (
    <>
      <div ref={bar} data-exercise-focus={exercise ? "threshold" : undefined}
        className={cn(!pinned || practice === "trace" ? "relative" : "sticky top-0", "z-10 -mx-0.5 border-y border-story-rule bg-background px-0.5 py-1.5 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-4 before:border-b before:border-story-rule before:bg-background sm:before:h-5",
          exercise && "py-0.5", exercise && comparing && "!mb-1")}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0">
          <label htmlFor={id} className="inline-flex min-h-8 items-center gap-2 text-[0.8125rem] font-medium">
            Threshold <strong className="text-base font-semibold tabular-nums">{percent(current)}</strong>
          </label>
          <div className="relative order-last mx-1 flex h-8 min-w-0 basis-full items-center @min-[36rem]:order-none @min-[36rem]:mx-3 @min-[36rem]:flex-1">
            <span aria-hidden className="pointer-events-none absolute inset-x-2">
              <span className="absolute -top-3 h-6 w-px bg-story-ink/60" style={{ left: percent((normal - min) / (max - min)) }} />
            </span>
            <input id={id} type="range" min={min} max={max} step={0.05} value={current}
              aria-label="Routing threshold" aria-valuetext={percent(current)} aria-describedby={id + "-help"}
              onChange={(event) => selectThreshold(Number(event.target.value))} className="relative h-7 w-full cursor-pointer accent-story-ink" />
          </div>
          <div className={cn("ml-auto flex items-center justify-end gap-1",
            exercise ? "@max-[18rem]:[&_svg]:hidden @max-[18rem]:[&_button]:w-auto @max-[18rem]:[&_button]:px-1" : "min-w-[10rem]")}>
            {changed ? (
              <button type="button" className={cn(smallButton, "w-[5.5rem] bg-accent")} aria-expanded={comparing}
                onClick={toggleComparison}>
                <Scale aria-hidden className="size-3.5" />Compare
              </button>
            ) : suggested !== undefined && (
              <button type="button" className={cn(smallButton, "w-[5.5rem] bg-accent")} data-training="threshold" onClick={() => selectThreshold(suggested)}>Try {percent(suggested)}</button>
            )}
            <button type="button" disabled={!changed} className={smallButton}
              aria-label={"Reset threshold to " + percent(normal)} onClick={() => selectThreshold(normal)}>
              <RotateCcw aria-hidden className="size-3" />Reset
            </button>
          </div>
        </div>
        <p id={id + "-help"} className={cn("text-xs leading-relaxed text-muted-foreground", exercise && comparing && "sr-only")}>
          {changed ? <>Testing {percent(current)} · Your ballot stays at {percent(normal)}</>
            : <>Topics scoring {percent(normal)} or higher qualify.</>}
        </p>
      </div>
      {changed && (
        <div ref={details} className={cn("space-y-3", exercise && comparing && "!mt-0")}>
          {(!exercise || !comparing) && <ChangeSummary trace={trace} before={original.routing} />}
          {comparing && <Comparison trace={trace} before={original.routing} exercise={exercise} />}
        </div>
      )}
    </>
  );
}

function voteLabel(route: Route) {
  return route.viewer?.abstained ? "Abstained" : route.viewer?.choice ? choiceLabel(undefined, route.viewer.choice) : "Uncast";
}

function ChangeSummary({ trace, before }: { trace: MeasureTrace; before: Route }) {
  const { viewer } = trace.routing;
  const initial = before.viewer;
  const old = trace.scores.find((s) => s.text === initial?.category);
  const gained = trace.scores.find((s) => s.text === viewer?.category);
  const changed = routeChanged(before, trace.routing);
  let message = "Your route stays the same at this threshold.";
  if (!viewer) message = "This measure is outside your district. You can compare its routing below.";
  else if (viewer.abstained || viewer.outcome === "direct_vote") message = "Your own decision takes priority at every threshold.";
  else if (changed && old?.probability != null && old.probability < trace.routing.threshold) {
    message = "“" + old.text + "” scored " + percent(old.probability) + " and no longer qualifies.";
  } else if (changed && gained?.probability != null && gained.probability < before.threshold) {
    message = "“" + gained.text + "” now qualifies at " + percent(gained.probability) + ".";
  } else if (changed) message = "The threshold changed which matches qualify further along your chain.";
  return (
    <p role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] text-story-ink-2 [overflow-wrap:anywhere]">
      <span>{message}</span>
      {initial && viewer && trace.question.open !== null && voteLabel(before) !== voteLabel(trace.routing) && (
        <strong className="inline-flex items-center gap-1 font-semibold text-foreground">
          {voteLabel(before)} <ArrowRight className="size-3.5" aria-label="changes to" /> {voteLabel(trace.routing)}
        </strong>
      )}
    </p>
  );
}

function Comparison({ trace, before, exercise }: { trace: MeasureTrace; before: Route; exercise: boolean }) {
  const { directory } = useAccount();
  const routes = [before, trace.routing];
  const draft = trace.question.open === null;
  const who = (route: Route) => {
    const voter = route.viewer;
    if (!voter || voter.abstained || (!draft && !voter.choice)) return "—";
    if (draft && voter.loop) return "Loop";
    const person = voter.representative ?? voter.resolver;
    return person === directory.viewer ? "You" : personLabel(directory, person);
  };
  const rows: [string, (route: Route) => string][] = [];
  if (before.viewer) {
    if (!exercise) rows.push(
      ["Topic", (r) => r.viewer?.category ?? "—"],
      ["First delegate", (r) => r.viewer?.chain[1] ? personLabel(directory, r.viewer.chain[1]) : "—"],
    );
    rows.push([draft ? "Route ends with" : "Ballot used", who]);
    if (!draft) rows.push(["Your vote", voteLabel]);
  }
  if (exercise && before.outcomes) rows.push(["In a chain", (r) => String(votesSent(trace.voters, r))]);
  if (before.outcomes) rows.push(
    [exercise ? "Delegates" : "Via delegates", (r) => String(r.outcomes?.delegate)],
    [exercise ? "District reps" : "Via district reps", (r) => String(r.outcomes?.representative)],
  );
  else rows.push(["Votes passed on", (r) => String(r.by_category.reduce((n, c) => n + c.votes, 0))]);
  if (exercise && before.outcomes) rows.push(["Counted", (r) => r.outcomes ? `${trace.voters - r.outcomes.uncast} of ${trace.voters}` : "—"]);
  const cell = exercise ? "px-1 py-0.5 leading-tight @min-[36rem]:px-2" : "p-2";
  return (
    <div className="liquid-panel overflow-hidden">
      <table aria-label="Compare thresholds" className="w-full table-fixed text-left text-xs tabular-nums [overflow-wrap:anywhere] @min-[36rem]:text-[0.8125rem]">
        <thead className="bg-story-page/80">
          <tr>
            <th scope="col" className={cn(cell, "font-medium", exercise ? "w-1/3 @max-[18rem]:w-[37%]" : "w-[28%]")}>Threshold</th>
            {routes.map((route, i) => <th key={i} scope="col" className={cn(cell, "font-semibold")}>{percent(route.threshold)}<span className={cn(exercise && "@max-[19rem]:sr-only")}> · {i ? "Trial" : "Default"}</span></th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, get]) => (
            <tr key={name} className="border-t border-story-rule">
              <th scope="row" className={cn(cell, "font-medium text-story-ink-2")}>{name}</th>
              <td className={cell}>{get(before)}</td>
              <td className={cn(cell, get(before) !== get(trace.routing) && "bg-[var(--ice)]/30 font-semibold")}>{get(trace.routing)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
