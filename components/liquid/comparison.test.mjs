// node --experimental-strip-types --test components/liquid/comparison.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { compareBallots, metricValue, sortCandidates, toggleCandidate, trainingComparison } from "./comparison.ts";

test("the delegate lesson follows the chosen candidate and separates agreement from voting rate", () => {
  const carmen = { name: "Carmen Underhill", match: { agreed: 14, cast: 21, votes: 23 } };
  const marco = { name: "Marco Novak", match: { agreed: 6, cast: 8, votes: 23 } };
  const text = trainingComparison(carmen, marco);
  assert.match(text, /Marco agreed with you more often than Carmen/);
  assert.match(text, /75% vs 67%/);
  assert.match(text, /voted less often \(35% vs 91%\)/);
  assert.match(trainingComparison(marco, carmen), /less often than Marco.*voted more often/);
  const other = { name: "Carmen Hayes", match: { agreed: 1, cast: 2, votes: 23 } };
  assert.match(trainingComparison(carmen, other), /Carmen Hayes.*50% of 2 shared votes.*Carmen Underhill/);
  assert.match(trainingComparison(carmen, { name: "Visitor" }), /no comparable record/);
  assert.match(trainingComparison(carmen, { name: "Sam", match: { agreed: 0, cast: 0, votes: 23 } }), /no direct agreement/);
});

test("voting rate and direct agreement use different sets of questions", () => {
  const match = { votes: 24, cast: 8, agreed: 6, estimate: 0.5452 };
  assert.equal(metricValue(match, "estimate"), 0.5452);
  assert.equal(metricValue(match, "direct"), 0.75);
  assert.equal(metricValue(match, "rate"), 8 / 24);
  assert.equal(metricValue({ ...match, cast: 0 }, "direct"), null);
  assert.equal(metricValue({ ...match, cast: 0 }, "rate"), 0);
  assert.equal(metricValue(null, "rate"), null);
});

test("candidate sorting retains ties, handles missing records and uses raw precision", () => {
  const list = [
    { name: "D", match: { votes: 10, cast: 4, agreed: 3, estimate: 0.5611 } },
    { name: "A", match: { votes: 10, cast: 0, agreed: 0, estimate: 0.5611 } },
    { name: "C", match: { votes: 10, cast: 6, agreed: 3, estimate: 0.5612 } },
    { name: "B" },
  ];
  const sorted = (by, descending = true) =>
    sortCandidates(list, { by, descending }).map(({ name }) => name).join("");
  assert.equal(sorted("name", false), "ABCD");
  assert.equal(sorted("estimate"), "CDAB");
  assert.equal(sorted("direct"), "DCAB");
  assert.equal(sorted("direct", false), "CDAB");
  assert.equal(sorted("shared"), "CDAB");
  assert.equal(sorted("rate", false), "ADCB");
  assert.equal(list[0].name, "D");
});

test("three optional people fit alongside the baseline and retain their colors", () => {
  const full = ["first", "second", "third"].reduce(toggleCandidate, []);
  assert.equal(toggleCandidate(full, "fourth"), full);
  const changed = toggleCandidate(toggleCandidate(full, "second"), "fourth");
  assert.deepEqual(changed, [full[0], full[2], { id: "fourth", slot: 2 }]);
  assert.deepEqual(full.map((row) => row.slot), [1, 2, 3]);
});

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
