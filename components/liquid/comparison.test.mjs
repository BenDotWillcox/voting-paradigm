// node --experimental-strip-types --test components/liquid/comparison.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { compareBallots } from "./comparison.ts";

const record = {
  elected: "wei",
  comparison: { person: "ula" },
  chosen: { person: "jia" },
};

function ballot(viewer, comparison, chosen, representative) {
  return { question_id: "h068", title: "School technology levy", summary: "Fund school technology.",
    viewer, comparison, chosen, representative };
}

test("direct ballots take precedence and fallback can gain or lose a match", () => {
  const ballots = [
    ballot("yes", null, "yes", "no"),
    ballot("no", "no", null, "yes"),
    ballot("no", null, "no", "no"),
    ballot("yes", "yes", "yes", "no"),
  ];
  const rows = compareBallots({ ...record, ballots });
  assert.deepEqual(rows.map(row => row.change), ["gained", "lost", "same", "same"]);
  assert.deepEqual(rows[0], {
    question_id: "h068",
    title: "School technology levy",
    summary: "Fund school technology.",
    viewer: "yes",
    before: { vote: "no", source: "fallback" },
    after: { vote: "yes", source: "direct" },
    change: "gained",
  });
  assert.deepEqual(rows[1].after, { vote: "yes", source: "fallback" });
});

test("the representative can be compared directly on either side", () => {
  const representative = { person: record.elected };
  const [before] = compareBallots({
    ...record, comparison: representative, ballots: [ballot("yes", "yes", null, "yes")],
  });
  assert.deepEqual(before.before, { vote: "yes", source: "representative" });
  assert.equal(before.after.source, "fallback");
  assert.equal(before.change, "same");
  const [after] = compareBallots({
    ...record, chosen: representative, ballots: [ballot("no", "yes", "no", "no")],
  });
  assert.deepEqual(after.after, { vote: "no", source: "representative" });
  assert.equal(after.change, "gained");
});

test("an uncast ballot differs from a disagreement even though both miss", () => {
  const rows = compareBallots({
    ...record,
    ballots: [
      ballot("yes", null, "no", null),
      ballot("yes", "no", null, null),
      ballot("yes", "yes", null, null),
      ballot("yes", null, "yes", null),
      ballot("yes", null, null, null),
    ],
  });
  assert.deepEqual(rows[0].before, { vote: null, source: "uncast" });
  assert.deepEqual(rows.map(row => row.change), ["different", "different", "lost", "gained", "same"]);
});

test("a missing record never inherits a vote or implies a change", () => {
  const ballots = [ballot("yes", null, null, "yes")];
  for (const missing of ["comparison", "chosen"]) {
    const [row] = compareBallots({ ...record, [missing]: null, ballots });
    const unknown = missing === "comparison" ? "before" : "after";
    const known = missing === "comparison" ? "after" : "before";
    assert.equal(row.change, "unknown");
    assert.deepEqual(row[unknown], { vote: null, source: "unknown" });
    assert.deepEqual(row[known], { vote: "yes", source: "fallback" });
  }
  assert.deepEqual(compareBallots({ ...record, ballots: [] }), []);
});
