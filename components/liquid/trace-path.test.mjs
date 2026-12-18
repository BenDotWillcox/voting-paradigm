import { test } from "node:test";
import assert from "node:assert/strict";
import { changedHop, stepTopics, viewerPath } from "./trace-path-data.ts";

const route = {
  viewer: { chain: ["you", "alex", "you"], loop: ["you", "alex"], kept_because: "loop", representative: "rep" },
  steps: [
    { person: "you", category: "Tree frogs", set_aside: ["Environment"], topics: [
      { category: "env", probability: 0.96 }, { category: "frog", probability: 0.83 },
      { category: "other", probability: 0.7 }, { category: "low", probability: 0.65 },
    ] },
    { person: "alex", category: "Libraries", set_aside: [], topics: [{ category: "lib", probability: 0.9 }] },
  ],
  threshold: 0.7,
};
const trace = {
  routing: route, viewer_proxy: null,
  scores: [{ category: "env", text: "Environment" }, { category: "frog", text: "Tree frogs" }, { category: "lib", text: "Libraries" }],
};

test("a loop shows its closing link before returning to the original district", () => {
  const path = viewerPath(route);
  assert.deepEqual(path.map((step) => [step.person, step.action]), [
    ["you", "pass"], ["alex", "pass"], ["you", "loop"], ["rep", "office"],
  ]);
  assert.deepEqual(viewerPath({ ...route, viewer: { ...route.viewer, abstained: true } }), []);
  assert.deepEqual(viewerPath({ ...route, viewer: null }), []);
});

test("personal and official roles stay separate and a draft has no official ballot", () => {
  const viewer = { chain: ["you", "alex"], kept_because: "none_available", representative: "alex" };
  const path = viewerPath({ ...route, viewer });
  assert.deepEqual(path.map((step) => step.action), ["pass", "stop", "office"]);
  const draft = viewerPath({ ...route, viewer: { ...viewer, representative: null } });
  assert.deepEqual(draft.map((step) => step.action), ["pass", "stop"]);
  const voted = viewerPath({ ...route, viewer: { chain: ["you", "alex"], kept_because: "direct_vote" } });
  assert.equal(changedHop(voted[0], path[0]), false);
  assert.equal(changedHop(voted[1], path[1]), true);
  assert.equal(stepTopics(voted[1], trace)[0].status, "Voted directly");
});

test("each handoff shows only that person's scores and honors narrower matches", () => {
  const [you, alex] = viewerPath(route);
  assert.deepEqual(stepTopics(you, trace).map((t) => t.status), ["Broader match", "Selected", "Lower score", "Below threshold"]);
  assert.deepEqual(stepTopics(alex, trace).map((t) => t.text), ["Libraries"]);
  assert.deepEqual(stepTopics(alex, { ...trace, viewer_proxy: "alex" }), []);
  assert.equal(changedHop({ ...you, step: { ...you.step, category: "Environment" } }, you), true);
});
