import type { MeasureTrace } from "@/types/delegation";
import type { ExperimentId } from "./account-session";

type Route = MeasureTrace["routing"];
type Score = MeasureTrace["scores"][number];

// A named example uses a fresh temporary configuration, even if the visitor
// has since voted, changed delegates, or selected a personal proxy.
export const EXAMPLES: { name: string; question: string; setup?: ExperimentId }[] = [
  { name: "Narrower topic", question: "q11" },
  { name: "Two topics", question: "q25" },
  { name: "Long chain", question: "q01", setup: "silent" },
  { name: "No match", question: "q68" },
  { name: "Fallback", question: "q19" },
  { name: "Loop", question: "q60", setup: "loop" },
];

export const SAMPLE_DRAFTS = [
  { title: "Dog park at Cannery Yard", summary: "Turn two acres of Cannery Yard into a fenced off-leash dog park." },
  { title: "Safe routes to school", summary: "Build protected bike lanes and new crossings near every public elementary school." },
  { title: "Wildlife habitat fund", summary: "Set aside one percent of zoo admission revenue to protect tree frog habitats in the Amazon." },
];

/** The service resolves the same voters at every available threshold in a
 * single request. A threshold selection must never resubmit a paid draft. */
export function atThreshold(trace: MeasureTrace, threshold: number): MeasureTrace {
  if (trace.viewer_proxy || threshold === trace.routing.threshold) return trace;
  const row = trace.sweep.find((sample) => sample.threshold === threshold);
  return row ? { ...trace, routing: row.routing } : trace;
}

export function routeChanged(before: Route, after: Route) {
  const a = before.viewer;
  const b = after.viewer;
  return a?.category !== b?.category || a?.representative !== b?.representative ||
    a?.kept_because !== b?.kept_because || a?.resolver !== b?.resolver ||
    a?.choice?.[0] !== b?.choice?.[0] || a?.chain.length !== b?.chain.length ||
    !!a?.chain.some((person, i) => b?.chain[i] !== person ||
      before.steps[i]?.category !== after.steps[i]?.category);
}

export function suggestThreshold(trace: MeasureTrace) {
  const options = trace.sweep.filter((sample) => routeChanged(trace.routing, sample.routing));
  return options.find((sample) => sample.threshold > trace.routing.threshold)?.threshold
    ?? options.at(-1)?.threshold;
}

/** The exercise uses the very same suggestion as the tracer's Try button.
 * Only teach a switch from a narrower topic to a broader one when the
 * recorded routes actually show it, including the reason the chain stops. */
export function traceLesson(trace: MeasureTrace) {
  const threshold = suggestThreshold(trace);
  if (threshold === undefined) return null;
  const before = trace.routing.viewer;
  const after = atThreshold(trace, threshold).routing.viewer;
  const narrow = trace.scores.find((score) => score.text === before?.category);
  const broad = trace.scores.find((score) => score.text === after?.category);
  if (!before?.choice || before.chain.length !== 2 || before.kept_because !== "direct_vote" ||
    !after?.choice || after.chain.length !== 2 || !after.representative || !after.office_voted ||
    after.kept_because !== "none_available" || narrow?.probability == null ||
    broad?.probability == null || !before.set_aside.includes(broad.text) ||
    new Set([before.chain[1], after.chain[1], after.representative]).size !== 3) return null;
  return {
    threshold, narrow: narrow.probability, broad: broad.probability,
    first: before.chain[1], second: after.chain[1], representative: after.representative,
    firstVote: before.choice, finalVote: after.choice,
  };
}

export function scoreReason(score: Score, route: Route, scores: Score[]) {
  const viewer = route.viewer;
  if (score.probability === null) return "No score";
  if (score.probability < route.threshold) return "Below threshold";
  if (!score.held_by_viewer || !viewer) return "Matches";
  if (viewer.abstained) return "Abstained";
  if (viewer.outcome === "direct_vote") return "You voted";
  if (viewer.category === score.text) return "Selected";
  if (viewer.set_aside.includes(score.text)) return "Broader match";
  if (!viewer.category) return "Matches";
  const winner = scores.find((entry) => entry.text === viewer.category);
  return winner?.probability === score.probability ? "Later in tie" : "Lower score";
}

export function draftError(trace: MeasureTrace) {
  if (trace.question.open !== null || trace.viewer_proxy) return;
  if (trace.source === "limited") return "Today’s draft scoring limit has been reached. Try a recorded measure or come back tomorrow.";
  if (trace.failures.some((message) => /HTTP 402\b/.test(message))) {
    return "Sorry, I’ve run out of Jev API credits for this demo, so I can’t score this measure right now. You can still explore recorded measures.";
  }
  if (trace.failures.length) return "Jev couldn’t finish scoring this measure. Your wording is still here. Try again to check the missing scores.";
  if (trace.source === "unavailable" || !trace.judged || trace.scores.some((entry) => entry.probability === null)) {
    return "This draft has incomplete scores. Try a recorded measure or try again when live scoring is available.";
  }
}
