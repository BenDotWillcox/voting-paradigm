"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, ChevronDown, FlaskConical } from "lucide-react";
import { useSearchParams } from "next/navigation";
import type { MeasureTrace } from "@/types/delegation";
import { AppLink } from "./app-link";
import { initialAccount, useAccount, type HeldDelegation } from "./account-provider";
import type { ExperimentId } from "./account-session";
import { findQuestion } from "./ballots";
import { updateView } from "./list-view";
import { ballotFilter, ballotHref, hubReturnHref } from "./votes";
import { useBallotTrace } from "./use-ballot-trace";
import { TraceCity } from "./trace-city";
import { atThreshold, EXAMPLES } from "./trace-data";
import { DraftEditor } from "./trace-draft";
import { TracePath } from "./trace-path";
import { TraceThreshold } from "./trace-threshold";
import { TraceTopics } from "./trace-topics";
import { useExerciseStep } from "./exercise-bridge";
import { routePrompt } from "./exercise-steps";
import { personLabel } from "./people";
import { useTraceTraining } from "./training-trace";

const action = "inline-flex min-h-8 items-center gap-1 text-xs font-medium text-liquid-outgoing hover:underline";

export function RoutingTracer() {
  const { scenario, directory, delegations, experiment, practice } = useAccount();
  const training = practice === "trace";
  const params = useSearchParams();
  const from = params.get("at");
  const hub = hubReturnHref(params.get("from"), params.get("open"), from);
  const example = training ? undefined : EXAMPLES.find((entry) => entry.question === params.get("example"));
  const requested = training ? null : params.get("question");
  const original = requested && findQuestion(scenario, requested) ? requested : "q11";
  const questionId = example?.question ?? original;
  const temporary = example && initialAccount(scenario, example.setup);
  const [draft, setDraft] = useState(false);
  const { trace, retry, error } = useBallotTrace(draft ? null : questionId, temporary);
  useExerciseStep(experiment, experiment && !example && (draft || error) ? {
    current: 1, total: experiment === "fallback" || experiment === "newcomer" ? 2 : 3,
    instruction: draft ? "Return to the ballot to continue the exercise." : error,
    action: draft ? { label: "On the ballot", onClick: () => setDraft(false) }
      : { label: "Try again", onClick: retry },
  } : null);
  const paper = scenario.ballot_papers.find((entry) => entry.questions.some((q) => q.id === questionId))!;
  const question = paper.questions.find((q) => q.id === questionId)!;
  const open = paper.status === "open";

  return (
    <section aria-labelledby="tracer-heading" className="@container min-w-0 space-y-3 text-sm @min-[36rem]:space-y-4">
      <header>
        {(hub || from) && (
          <AppLink className={action} href={hub ?? ballotHref(ballotFilter(params.get("show")), from)}>
            <ArrowLeft className="size-4" aria-hidden /> Back to {hub ? "Delegation Hub" : "My Ballot"}
          </AppLink>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="tracer-heading">Explore vote tracing</h2>
          <div role="group" aria-label="What to trace" className="grid flex-auto grid-cols-2 gap-1 rounded-lg bg-muted p-1 @min-[34rem]:flex-none">
            {[false, true].map((write) => (
              <button key={String(write)} type="button" disabled={training} aria-pressed={draft === write} onClick={() => setDraft(write)}
                className="min-h-9 rounded-md px-3 text-[0.8125rem] font-medium hover:bg-background aria-pressed:bg-primary aria-pressed:text-primary-foreground">
                {write ? "Write your own" : "On the ballot"}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Keep unsent wording in memory when switching tabs, out of URLs and browser storage. */}
      <div hidden={!draft} className="space-y-4">
        <DraftEditor>{(result) => <Results original={result} delegations={delegations} />}</DraftEditor>
      </div>
      {!draft && (
        <>
          <div className="space-y-2">
            <div className="grid grid-cols-[1.18fr_1fr_1fr] items-stretch gap-1.5 @min-[36rem]:flex @min-[36rem]:flex-wrap @min-[36rem]:items-center" role="group" aria-label="Try an example">
              <span className="mr-1 hidden text-xs text-muted-foreground @min-[36rem]:inline">Try</span>
              {EXAMPLES.map(({ question: id, name }) => (
                <button key={id} type="button" disabled={training} aria-pressed={example?.question === id}
                  onClick={() => updateView({ example: id === example?.question ? null : id })}
                  className="min-h-8 rounded-md border border-story-grid px-1 text-xs font-medium text-liquid-outgoing hover:bg-accent aria-pressed:border-story-accent aria-pressed:bg-accent @min-[36rem]:px-2.5">
                  {name}
                </button>
              ))}
            </div>
            {example && (
              <div className="flex flex-wrap items-center justify-between gap-x-2 rounded-md bg-[var(--sand)]/30 px-2.5 py-1 text-xs">
                <span className="inline-flex items-center gap-1.5"><FlaskConical aria-hidden className="size-3.5" />Example account · Your choices stay saved.</span>
                <button type="button" className={action} onClick={() => updateView({ example: null })}>
                  <ArrowLeft className="size-3.5" aria-hidden /> {experiment ? "Back to experiment" : "Back to my setup"}
                </button>
              </div>
            )}
            <div data-training="trace-measure" className="space-y-2">
              <div className="relative min-w-0 rounded-lg border border-story-axis/70 hover:border-story-accent focus-within:ring-2 focus-within:ring-ring">
                <div aria-hidden className="flex min-h-11 items-center justify-between gap-2 px-3 py-2">
                  <span className="font-story-serif text-xl font-medium leading-tight tracking-tight @min-[36rem]:text-2xl">{question.title}</span>
                  <ChevronDown className="size-4 shrink-0 text-story-accent" />
                </div>
                <select aria-label="Measure" disabled={training} className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  value={questionId} onChange={(event) => updateView({ question: event.target.value, example: null })}>
                  {[...scenario.ballot_papers].reverse().map((item) => (
                    <optgroup key={item.id} label={item.title + (item.status === "open" ? " (open)" : " (closed)")}>
                      {item.questions.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}
                    </optgroup>
                  ))}
                </select>
              </div>
              <p className="text-[0.8125rem] leading-snug text-story-ink-2 @min-[36rem]:text-sm @min-[36rem]:leading-relaxed">{question.summary}</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 text-xs text-muted-foreground">
              <span>{directory.jurisdictions.get(paper.jurisdiction)} · {open
                ? "Open · Ballots cast so far"
                : "Closed · Replay as if you skipped it"}</span>
              <AppLink className={action} href={"/liquid/votes/" + questionId}>
                {open ? example ? "Open in my account" : "Open measure" : "View recorded result"} <ArrowUpRight className="size-3.5" aria-hidden />
              </AppLink>
            </div>
          </div>
          {error ? (
            <p role="alert" className="text-destructive">{error} <button type="button" className={action} onClick={retry}>Try again</button></p>
          ) : trace ? (
            <Results key={example ? "example-" + questionId : questionId} original={trace}
              experiment={example ? null : experiment} delegations={temporary?.delegations ?? delegations} />
          ) : <p role="status" className="min-h-64 text-muted-foreground">Following your vote…</p>}
        </>
      )}
    </section>
  );
}

function Results({ original, delegations, experiment }: {
  original: MeasureTrace;
  delegations: HeldDelegation[];
  experiment?: ExperimentId | null;
}) {
  const results = useRef<HTMLDivElement>(null);
  const [threshold, setThreshold] = useState(original.routing.threshold);
  const trace = atThreshold(original, threshold);
  const baseline = trace === original ? undefined : original.routing;
  const quiz = useTraceTraining({ original, threshold, reset: () => setThreshold(original.routing.threshold) });
  const account = useAccount();
  useExerciseStep(experiment ?? null, experiment ? routePrompt(account, trace,
    (id) => personLabel(account.directory, id), baseline ? () => setThreshold(original.routing.threshold) : undefined) : null);
  const fallbackExercise = experiment === "fallback" && original.question.id === "q19";
  const thresholdExercise = experiment === "threshold" && original.question.id === "q01";
  const focusChain = fallbackExercise || (experiment === "loop" && original.question.id === "q60") ||
    ((experiment === "silent" || experiment === "newcomer") && original.question.id === "q01");

  // Start at the evidence once the recorded trace arrives. Keep the measure
  // picker and slider available above it without moving the enclosing essay.
  useLayoutEffect(() => {
    const root = results.current;
    const panel = root?.closest('[aria-label="Account content"]');
    if (!root || !panel || !focusChain) return;
    const frame = requestAnimationFrame(() => {
      const chain = root.querySelector('[data-training="trace-chain"]');
      const section = chain?.closest("section") ?? root;
      let top = section.getBoundingClientRect().top - 12;
      if (chain) {
        // On short screens the last person is the answer. Keep the whole
        // chain in view when possible, even if the section heading scrolls.
        const rect = chain.getBoundingClientRect();
        if (rect.bottom - top > panel.clientHeight - 10) {
          top = Math.max(rect.top - 10, rect.bottom - panel.clientHeight + 10);
        }
      }
      panel.scrollTop += top - panel.getBoundingClientRect().top;
    });
    return () => cancelAnimationFrame(frame);
  }, [focusChain]);

  return (
    <div ref={results} className="min-w-0 space-y-4">
      {!trace.viewer_proxy && trace.sweep.length > 1 && (
        <TraceThreshold trace={trace} original={original} onChange={setThreshold}
          exercise={thresholdExercise} pinned={!focusChain} />
      )}
      <TracePath trace={trace} baseline={baseline} delegations={delegations} quiz={quiz} compact={focusChain || thresholdExercise} />
      {!trace.viewer_proxy && <TraceTopics trace={trace} delegations={delegations} baseline={baseline} />}
      <TraceCity trace={trace} onThreshold={setThreshold} exercise={fallbackExercise && !baseline} />
    </div>
  );
}
