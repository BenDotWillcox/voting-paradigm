// node --experimental-strip-types --test components/liquid/city-power.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { concentration, rankDecisions } from "./city-power-data.ts";

const questions = [
  {
    question_id: "city",
    voters: 200,
    largest_share: 0.1,
    representative_largest_share: 0.18,
    direct_largest_share: 0.005,
    decisions: [
      { person: "a", representative: 12, delegated: 2 },
      { person: "b", representative: 0, delegated: 4 },
    ],
  },
  {
    question_id: "district",
    voters: 50,
    largest_share: 0.4,
    representative_largest_share: 0.34,
    direct_largest_share: 0.02,
    decisions: [
      { person: "b", representative: 0, delegated: 2 },
      { person: "c", representative: 15, delegated: 0 },
      { person: "a", representative: 2, delegated: 0 },
    ],
  },
];

test("concentration averages per measure and finds the peak for the chosen setup and scope", () => {
  const total = concentration(questions, "largest_share");
  assert.equal(total.average, 0.25);
  assert.equal(total.peak, 0.4);
  assert.equal(total.highest, questions[1]);
  assert.equal(concentration(questions, "representative_largest_share").peak, 0.34);
  assert.equal(concentration(questions, "direct_largest_share").peak, 0.02);
  assert.equal(concentration(questions.slice(0, 1), "largest_share").peak, 0.1);
  assert.equal(concentration([], "largest_share"), null);
});

test("an elected person's delegated votes keep their own rank and per-measure breakdown", () => {
  const { representative, delegated } = rankDecisions(questions);
  assert.deepEqual(representative.map((p) => [p.person, p.representative]), [["c", 15], ["a", 14]]);
  assert.deepEqual(delegated.map((p) => [p.person, p.delegated]), [["b", 6], ["a", 2]]);
  assert.deepEqual(delegated[1].measures.map((entry) =>
    [entry.question.question_id, entry.representative, entry.delegated]),
  [["city", 12, 2], ["district", 2, 0]]);
  assert.equal(rankDecisions(questions.slice(0, 1)).representative[0].representative, 12);
  assert.deepEqual(rankDecisions([]), { representative: [], delegated: [] });
});
