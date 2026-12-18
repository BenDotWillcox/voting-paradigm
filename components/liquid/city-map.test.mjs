import assert from "node:assert/strict";
import { test } from "node:test";
import { mapGroup, mapHoldings } from "./city-map-data.ts";

const delegates = [
  { person: "a", resolver: "rep", how: "delegated", choice: ["yes"], representative_choice: ["no"] },
  { person: "b", resolver: "rep", how: "delegated", choice: ["no"], representative_choice: ["yes"] },
  { person: "c", resolver: "delegate", how: "delegated", choice: ["no"], representative_choice: null },
];
const other = [
  { person: "d", resolver: "rep", how: "representative", choice: ["no"], representative_choice: ["no"] },
  { person: "e", resolver: "absent", how: "abstained", choice: null, representative_choice: null },
  { person: "rep", resolver: "rep", how: "representative", choice: ["no"], representative_choice: ["no"] },
  { person: "delegate", resolver: "delegate", how: "voted", choice: ["no"], representative_choice: ["no"] },
];

test("map changes show both switch directions and newly covered votes relative to representative fallback", () => {
  assert.deepEqual(delegates.map((voter) => mapGroup(voter, "changes")), ["yes", "no", "new"]);
  assert.ok(other.every((voter) => mapGroup(voter, "changes") === "same"));
  assert.deepEqual(other.map((voter) => mapGroup(voter, "votes")), ["no", "uncast", "no", "no"]);
  assert.deepEqual(other.map((voter) => mapGroup(voter, "who")), ["representative", "uncast", "representative", "voted"]);
  assert.equal(mapGroup(delegates[0], "who"), "delegated");
});

test("map totals exclude self and uncast votes and keep delegated ballots separate from office votes", () => {
  const result = mapHoldings([...delegates, ...other]);
  assert.deepEqual([...result.values()], [
    { person: "rep", delegated: 2, representative: 1 },
    { person: "delegate", delegated: 1, representative: 0 },
  ]);
});
