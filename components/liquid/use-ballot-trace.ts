"use client";

import { useEffect, useState } from "react";
import { traceMeasureAction } from "@/actions/delegation-actions";
import type { MeasureTrace } from "@/types/delegation";
import { useAccount } from "./account-provider";

export type TraceResult = { key: string; trace?: MeasureTrace; error?: string };

export async function loadTrace(key: string): Promise<TraceResult> {
  try {
    const result = await traceMeasureAction(JSON.parse(key));
    return result.isSuccess && result.data
      ? { key, trace: result.data }
      : { key, error: result.message || "Couldn’t load this trace." };
  } catch {
    return { key, error: "Couldn’t load this trace. Try again in a moment." };
  }
}

/** Both trace views use the same vote and active delegations. Only recorded
 * ballot questions load automatically. Drafts require an explicit submission. */
export function useBallotTrace(questionId: string | null, threshold?: number, delay = 0) {
  const { scenario, delegations, proxy, votes, abstentions, preset, ready, historyRevision } = useAccount();
  const [result, setResult] = useState<TraceResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const request = questionId ? {
    question_id: questionId,
    viewer_vote: votes[questionId] ?? null,
    viewer_abstained: abstentions.includes(questionId),
    preset: preset?.id ?? null,
    viewer_proxy: proxy,
    viewer_delegations: proxy ? [] : delegations.map(({ category, delegate }) => ({ category, delegate })),
    threshold: proxy ? scenario.threshold : threshold ?? scenario.threshold,
  } : null;
  const key = request && JSON.stringify(request);

  useEffect(() => {
    if (!ready || !key) return;
    let stale = false;
    const timer = window.setTimeout(async () => {
      const next = await loadTrace(key);
      if (!stale) setResult(next);
    }, delay);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [ready, key, delay, attempt, historyRevision.replay]);

  const retry = () => {
    setResult(null);
    setAttempt((count) => count + 1);
  };
  // Keep the chart mounted while moving its slider. Reuse a previous trace
  // only when the threshold alone changed, never across questions or voters.
  const updatingThreshold = !!key && !!result?.trace && result.key !== key &&
    result.key === JSON.stringify({ ...request, threshold: result.trace.routing.threshold });
  return { ...(result?.key === key || updatingThreshold ? result : null), updatingThreshold, retry };
}
