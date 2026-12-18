import { test } from "node:test";
import assert from "node:assert/strict";
import { thresholdStage, votesSent } from "./trace-exercise-data.ts";

test("resetting without seeing a comparison above the topic score cannot finish", () => {
  const stage = (current, reviewed) => thresholdStage(0.7, current, 0.82, reviewed);
  assert.equal(stage(0.7), "raise");
  assert.equal(stage(0.82), "raise");
  assert.equal(stage(0.7, 0.8), "raise");
  assert.equal(stage(0.85), "compare");
  assert.equal(stage(0.85, 0.85), "reset");
  assert.equal(stage(0.7, 0.85), "complete");
});

test("changing the trial after comparing it updates the next action", () => {
  assert.equal(thresholdStage(0.7, 0.9, 0.82, 0.85), "compare");
  assert.equal(thresholdStage(0.7, 0.8, 0.82, 0.85), "raise");
  assert.equal(thresholdStage(0.7, 0.9, 0.82, 0.9), "reset");
});

test("votes sent include failed chains but exclude retained and abstained votes", () => {
  const route = {
    kept: [{ votes: 87 }, { votes: 131 }],
    outcomes: { delegate: 14, representative: 140 },
    viewer: { abstained: false },
  };
  assert.equal(votesSent(241, route), 23);
  route.viewer.abstained = true;
  assert.equal(votesSent(241, route), 22);
});
