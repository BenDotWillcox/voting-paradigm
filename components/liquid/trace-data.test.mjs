import { test } from "node:test";
import assert from "node:assert/strict";
import { atThreshold, draftError, routeChanged, scoreReason, suggestThreshold, traceLesson } from "./trace-data.ts";

const scores = [
  { text: "Environment", probability: 0.96, held_by_viewer: true },
  { text: "Tree frogs", probability: 0.83, held_by_viewer: true },
  { text: "Wildlife", probability: 0.70, held_by_viewer: true },
  { text: "Wildlife fund", probability: 0.99, held_by_viewer: false },
];
const normal = {
  threshold: 0.7,
  viewer: { chain: ["you", "daria"], category: "Tree frogs", set_aside: ["Environment"], choice: ["yes"], representative: null },
  steps: [{ category: "Tree frogs" }, { category: null }],
};
const trial = {
  threshold: 0.85,
  viewer: { chain: ["you", "ula"], category: "Environment", set_aside: [], choice: ["no"], representative: "wei" },
  steps: [{ category: "Environment" }, { category: null }],
};
const trace = {
  question: { open: false }, scores, routing: normal,
  sweep: [0.65, 0.7, 0.8, 0.85, 0.9].map((threshold) => ({
    threshold, routing: { ...(threshold < 0.85 ? normal : trial), threshold },
  })),
};

test("a narrower topic can win at a lower score and a topic at the threshold still qualifies", () => {
  assert.deepEqual(scores.map((s) => scoreReason(s, normal, scores)), ["Broader match", "Selected", "Lower score", "Matches"]);
  assert.deepEqual(scores.map((s) => scoreReason(s, trial, scores)), ["Selected", "Below threshold", "Below threshold", "Matches"]);
  const tied = { ...scores[2], probability: 0.83 };
  assert.equal(scoreReason(tied, normal, scores), "Later in tie");
  assert.equal(scoreReason({ ...tied, probability: null }, normal, scores), "No score");
});

test("the suggested threshold actually changes the route, and comparing never edits the original", () => {
  assert.equal(suggestThreshold(trace), 0.85);
  const selected = atThreshold(trace, 0.85);
  assert.deepEqual(selected.routing, trial);
  assert.equal(selected.scores, scores);
  assert.equal(trace.routing, normal);
  assert.equal(atThreshold(trace, 0.7), trace);
  assert.equal(atThreshold(trace, 0.73), trace);
  const proxy = { ...trace, viewer_proxy: "daria" };
  assert.equal(atThreshold(proxy, 0.85), proxy);
});

test("detect changes downstream even when the delegate and outcome stay the same", () => {
  assert.equal(routeChanged(normal, { ...normal, threshold: 0.8 }), false);
  assert.equal(routeChanged(normal, { ...normal, steps: [normal.steps[0], { category: "Housing" }] }), true);
  const otherDistrict = { ...normal, viewer: null };
  assert.equal(routeChanged(otherDistrict, otherDistrict), false);
});

test("training distinguishes the first delegate from the representative whose ballot counts", () => {
  const source = structuredClone(trace);
  source.routing.viewer.kept_because = "direct_vote";
  const fallback = source.sweep.find((row) => row.threshold === 0.85).routing.viewer;
  fallback.kept_because = "none_available";
  fallback.office_voted = true;
  assert.deepEqual(traceLesson(source), {
    threshold: 0.85, narrow: 0.83, broad: 0.96, first: "daria", second: "ula",
    representative: "wei", firstVote: ["yes"], finalVote: ["no"],
  });
  fallback.office_voted = false;
  assert.equal(traceLesson(source), null);
  fallback.office_voted = true;
  fallback.kept_because = "loop";
  assert.equal(traceLesson(source), null);
  fallback.kept_because = "none_available";
  source.routing.viewer.set_aside = [];
  assert.equal(traceLesson(source), null);
});

test("draft scoring failures never masquerade as a valid no-match result", () => {
  const draft = { ...trace, question: { open: null }, source: "fetched", failures: [], judged: true };
  assert.equal(draftError(draft), undefined);
  assert.match(draftError({ ...draft, failures: ["draft: HTTP 402"] }), /out of Jev API credits/);
  assert.match(draftError({ ...draft, source: "limited" }), /limit/);
  assert.match(draftError({ ...draft, scores: [{ probability: null }] }), /incomplete/);
  assert.equal(draftError({ ...draft, source: "proxy", viewer_proxy: "daria", judged: false }), undefined);
});
