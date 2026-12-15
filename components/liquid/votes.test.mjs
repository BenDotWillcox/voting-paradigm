// node --experimental-strip-types --test components/liquid/votes.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  OUTCOMES, ballotFilter, ballotHref, delegateIsLate, matchesFilter, needsViewer, outcomeCounts, voteOutcome,
} from "./votes.ts";

const viewer = "you";
const delegated = { outcome: "delegated", choice: ["yes"], resolver: "resident", representative: null };
const fallback = { ...delegated, representative: "your-rep" };

function question(receipt, received = 0, answered = false, days = 3) {
  return {
    paper: { closes_in_days: days },
    result: { receipt, inbox: { votes_for_others: received, answered } },
  };
}

test("returning to an open question keeps the original ballot view and anchor", () => {
  assert.equal(ballotHref("all"), "/liquid/votes");
  assert.equal(ballotHref("all", "q01"), "/liquid/votes?at=q01");
  assert.equal(ballotHref("received", "q60"), "/liquid/votes?show=received&at=q60");
  assert.equal(ballotHref(ballotFilter("invalid"), "q01&show=sent"), "/liquid/votes?at=q01%26show%3Dsent");
});

test("each personal receipt contributes to exactly one projected outcome", () => {
  const entries = [
    question({ ...delegated, outcome: "direct_vote", resolver: viewer }, 2, true),
    question(delegated),
    question({ ...delegated, proxy: "a-personal-proxy" }),
    question(fallback),
    question({ ...fallback, outcome: "none_available", resolver: viewer }),
    question({ ...fallback, choice: null }),
    question({ ...delegated, choice: null, abstained: true }),
    question(null, 3),
  ];
  const counts = outcomeCounts(entries);
  assert.deepEqual(counts, { you: 1, delegate: 2, representative: 2, abstained: 1, uncast: 1 });
  for (const outcome of OUTCOMES) {
    assert.equal(entries.filter((entry) => matchesFilter(entry, outcome, viewer)).length, counts[outcome]);
  }
  assert.equal(Object.values(counts).reduce((a, b) => a + b, 0), entries.length - 1);
});

test("a district fallback on a routed question remains reachable from old Sent links", () => {
  assert.equal(ballotFilter("sent"), "sent");
  assert.equal(ballotFilter("representative"), "representative");
  assert.equal(ballotFilter("made-up-filter"), "all");
  assert.equal(matchesFilter(question(fallback), "sent", viewer), true);
  assert.equal(matchesFilter(question(fallback), "delegate", viewer), false);
  assert.equal(voteOutcome(fallback), "representative");
  assert.equal(voteOutcome({ ...fallback, choice: null }), "uncast");
});

test("incoming responsibilities are separate from personal eligibility and abstention", () => {
  const abstained = { ...delegated, choice: null, abstained: true, resolver: viewer };
  assert.equal(voteOutcome(null), null);
  assert.equal(matchesFilter(question(null), "all", viewer), false);
  assert.equal(matchesFilter(question(abstained), "attention", viewer), false);
  for (const receipt of [null, abstained]) {
    const incoming = question(receipt, 2);
    assert.equal(matchesFilter(incoming, "all", viewer), true);
    assert.equal(matchesFilter(incoming, "received", viewer), true);
    assert.equal(matchesFilter(incoming, "attention", viewer), true);
  }
  assert.equal(matchesFilter(question(null, 1, true), "received", viewer), true);
  assert.equal(matchesFilter(question(null, 1, true), "attention", viewer), false);
});

test("a ballot that has come back to the viewer never produces two alerts", () => {
  const loop = question({ ...fallback, loop: ["resident", viewer] }, 1);
  assert.equal(needsViewer(loop, viewer), true);
  assert.equal(delegateIsLate(loop, viewer), false);
  assert.equal(delegateIsLate(question(fallback, 0, false, 8), viewer), false);
  assert.equal(delegateIsLate(question(fallback, 0, false, 7), viewer), true);
  assert.equal(delegateIsLate(question(delegated), viewer), false);
});
