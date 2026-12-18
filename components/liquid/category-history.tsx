"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getCategoryHistoryAction } from "@/actions/delegation-actions";
import { Button } from "@/components/ui/button";
import type { CategoryHistoryResponse } from "@/types/delegation";
import { JEV_CREDITS_MESSAGE, useAccount } from "./account-provider";
import { percent } from "./people";

function scoringProblem({ failures, limited, live }: CategoryHistoryResponse) {
  if (failures.some((failure) => /HTTP 402\b/.test(failure))) {
    return JEV_CREDITS_MESSAGE;
  }
  if (failures.some((failure) => failure.includes("Another review"))) {
    return "Another review is running. Try again in a moment.";
  }
  if (limited) return "Today’s scoring limit has been reached. You can resume tomorrow.";
  if (!live) return "Live scoring is off. You can check for saved scores again later.";
  if (failures.some((failure) => /HTTP 429\b/.test(failure))) {
    return "Jev received too many requests. Wait a little before trying again.";
  }
  if (failures.some((failure) => /timed?\s*out/i.test(failure))) {
    return "Jev took too long to respond. Try again to check the remaining questions.";
  }
  return failures.length ? "Jev couldn’t finish scoring these questions. Try again later." : null;
}

type HistoryProps = {
  category: string;
  scope: CategoryHistoryResponse["scope"];
  disabled?: boolean;
};

export function CategoryHistory({ category, scope, disabled }: HistoryProps) {
  const { historyUpdated } = useAccount();
  const [review, setReview] = useState<CategoryHistoryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<"checking" | "idle" | "scoring" | "pausing">("checking");
  const pending = useRef<{ live: boolean; paused: boolean } | null>(null);

  // Only an explicit click starts a run. Finish the current batch on pause and
  // ignore late responses after a category change or an unmount.
  const run = useCallback(async (live: boolean, previousMissing = 0) => {
    if (pending.current) return;
    const request = { live, paused: false };
    pending.current = request;
    setPhase(live ? "scoring" : "checking");
    setError(null);
    try {
      while (pending.current === request && !request.paused) {
        const result = await getCategoryHistoryAction({ category, scope, allow_live: live });
        if (pending.current !== request) return;
        if (!result.isSuccess || !result.data) {
          setError("Couldn’t load the category history. Please try again.");
          break;
        }
        const next = result.data;
        setReview(next);
        const { missing } = next.judgments;
        if (!missing) {
          if (previousMissing > 0) historyUpdated(scope);
          break;
        }
        const problem = scoringProblem(next);
        if (problem || !live) {
          setError(problem);
          break;
        }
        if (missing >= previousMissing) {
          setError("No new scores were saved. Please try again later.");
          break;
        }
        previousMissing = missing;
      }
    } catch {
      if (pending.current === request) setError("Couldn’t reach the scoring service. Please try again.");
    } finally {
      if (pending.current === request) {
        pending.current = null;
        setPhase("idle");
      }
    }
  }, [category, scope, historyUpdated]);

  useEffect(() => {
    setReview(null);
    void run(false);
    return () => { pending.current = null; };
  }, [run]);

  function pause() {
    if (!pending.current?.live) return;
    pending.current.paused = true;
    setPhase("pausing");
  }

  useEffect(() => {
    if (disabled) pause();
  }, [disabled]);

  const { recorded, fetched, missing } = review?.judgments ?? { recorded: 0, fetched: 0, missing: 0 };
  const saved = recorded + fetched;
  const total = saved + missing;
  const canScore = !!review?.live && !review.limited;
  const running = phase === "scoring" || phase === "pausing";
  const label = scope === "record" ? "Before delegation" : "Closed votes";
  const startLabel = scope === "record" ? "Score past questions" : "Score closed votes";

  return (
    <section className="liquid-panel space-y-2 p-3 text-sm text-muted-foreground [overflow-wrap:anywhere]">
      <p className="font-medium text-foreground">
        {label}{scope === "replay" && ` · “${category}”`}
      </p>
      {review && !missing ? (
        review.matches.length ? (
          <details>
            <summary className="cursor-pointer text-foreground">
              {review.matches.length} of {total} questions matched
            </summary>
            <p className="my-1 text-xs">Scores of {percent(review.threshold)} or higher count as matches.</p>
            <ul className="max-h-60 divide-y overflow-y-auto text-xs">
              {review.matches.map(({ question_id, title, probability }) => (
                <li key={question_id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-1.5">
                  <span>{title}</span>
                  <span className="tabular-nums text-foreground">{percent(probability)}</span>
                </li>
              ))}
            </ul>
          </details>
        ) : (
          <p>None of the {total} questions reached the {percent(review.threshold)} match threshold.</p>
        )
      ) : (
        <>
          <p>
            {scope === "record"
              ? "Score earlier questions to see whose voting record best matches yours on this topic."
              : "Score closed questions to see how this category would have routed past votes."}
          </p>
          <p role="status" className="text-xs tabular-nums">
            {phase === "checking" ? "Checking saved scores…" : review && (
              <>{saved} of {total} scores saved{phase === "pausing" && " · Pausing after this batch…"}</>
            )}
          </p>
          {review && (running || saved > 0) && (
            <progress aria-label={`${label} scores saved`} className="block h-1.5 w-full accent-primary" value={saved} max={total} />
          )}
          {error && <p role="alert" className="text-foreground">{error}</p>}
          {canScore && (
            <p className="text-xs leading-relaxed">
              This uses the demo’s Jev credits. Jev sees only the category and question wording.
              You can pause after any batch and resume later.
            </p>
          )}
          {running ? (
            <Button type="button" size="sm" variant="outline" disabled={phase === "pausing"} onClick={pause}>
              {phase === "pausing" ? "Pausing…" : "Pause scoring"}
            </Button>
          ) : phase === "idle" && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => void run(canScore, missing)}
            >
              {!canScore ? "Check saved scores" : error ? "Retry scoring" : saved ? "Resume scoring" : startLabel}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
