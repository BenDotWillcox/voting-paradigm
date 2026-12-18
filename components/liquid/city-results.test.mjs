import { test } from "node:test";
import assert from "node:assert/strict";
import { changedResult, cityMeasures, citySummary, margin, measurePage, votesFor } from "./city-results.ts";

const park = {
  title: "Park", jurisdiction: "city", voters: 10, cast_direct: 4,
  delegated_count: 3, representative_count: 2, cast_delegated: 9, liquid_yes: 4,
  direct_winners: ["no"], representative_winners: ["yes"], winners: ["no"],
  winner_changed: false, flipped_votes: 2, newly_cast: 1, closed_days_ago: 4,
};
const trees = {
  ...park, title: "Trees", jurisdiction: "district-1", voters: 21, cast_direct: 12,
  cast_delegated: 21, liquid_yes: 7, representative_count: 8, delegated_count: 1,
  direct_winners: ["yes"], representative_winners: ["no"], winner_changed: true,
  flipped_votes: 0, newly_cast: 0, closed_days_ago: 10,
};
const all = [park, trees];
const query = { place: "", impact: null, search: "", sort: "newest", descending: false };

test("outcomes use direct plus rep as the baseline, independent of the direct-only comparison", () => {
  assert.equal(changedResult(park), true);
  assert.equal(changedResult(trees), false);
  assert.deepEqual(cityMeasures(all, { ...query, impact: "changed" }), [park]);
  assert.deepEqual(cityMeasures(all, { ...query, impact: "directOnly" }), [trees]);
  assert.deepEqual(cityMeasures(all, { ...query, impact: "close" }), [park]);
  assert.equal(margin(park), 1);
});

test("coverage uses every eligible vote and each changed vote counts once", () => {
  assert.deepEqual(citySummary(all), {
    issued: 31, counts: { direct: 16, delegate: 4, representative: 10, uncast: 1 },
    affected: 3, switched: 2, newlyCast: 1, changed: [park],
  });
  for (const source of ["direct", "delegate", "representative", "uncast", "covered", "switched", "affected"]) {
    const rows = cityMeasures(all, { ...query, impact: source, sort: "impact", descending: true });
    assert.ok(rows.every((q) => votesFor(q, source) > 0));
    assert.equal(rows.reduce((n, q) => n + votesFor(q, source), 0), all.reduce((n, q) => n + votesFor(q, source), 0));
  }
});

test("scope, search and impact combine without mutating the history", () => {
  assert.deepEqual(cityMeasures(all, { ...query, place: "district-1", impact: "affected" }), []);
  assert.deepEqual(cityMeasures(all, { ...query, search: "TREE", place: "district-1" }), [trees]);
  assert.deepEqual(cityMeasures(all, { ...query, sort: "margin", descending: true }), [trees, park]);
  assert.deepEqual(cityMeasures(all, { ...query, sort: "impact", impact: "representative", descending: true }), [trees, park]);
  assert.deepEqual(all, [park, trees]);
});

test("jumping to a late measure opens just its page and keeps it in view on close", () => {
  assert.deepEqual(measurePage(47, 38, 1, 6), { start: 36, end: 42, page: 7 });
  assert.deepEqual(measurePage(47, -1, 7, 6), { start: 36, end: 42, page: 7 });
  assert.deepEqual(measurePage(47, -1, 100, 6), { start: 42, end: 47, page: 8 });
  assert.deepEqual(measurePage(0, -1, NaN, 6), { start: 0, end: 0, page: 1 });
});
