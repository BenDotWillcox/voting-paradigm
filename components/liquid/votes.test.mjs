// node --experimental-strip-types --test components/liquid/votes.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  OUTCOMES, badgePath, ballotFilter, ballotHref, delegateIsLate, hubReturnHref, matchesFilter, needsViewer, outcomeCounts, voteOutcome,
} from "./votes.ts";
import { questionsForTopic } from "./categories.ts";
import { choiceLabel, choiceShort, outcomeLabel } from "./ballots.ts";

test("ballot labels and results stay consistent with or without the full measure", () => {
  const measure = { options: [{ id: "yes", name: "Yes" }, { id: "no", name: "No" }] };
  for (const question of [measure, undefined]) {
    assert.equal(choiceLabel(question, ["yes"]), "Yes");
    assert.equal(choiceShort(question, ["no"]), "No");
    assert.equal(choiceLabel(question, []), "");
    assert.equal(outcomeLabel(question, ["yes"]), "passed");
    assert.equal(outcomeLabel(question, ["no"]), "did not pass");
  }
});

const viewer = "you";
const delegated = { outcome: "delegated", choice: ["yes"], resolver: "resident", representative: null };
const fallback = { ...delegated, representative: "your-rep" };

test("badge names follow the trace, including loops and the final district fallback", () => {
  const loop = [viewer, "friend", viewer];
  assert.deepEqual(badgePath({ chain: loop, representative: "rep" }), [viewer, "friend", viewer, "rep"]);
  assert.deepEqual(loop, [viewer, "friend", viewer]);
  assert.deepEqual(badgePath({ chain: [viewer, "friend", "voter"] }), [viewer, "friend", "voter"]);
  assert.deepEqual(badgePath({ chain: ["candidate"], representative: "rep" }), ["candidate", "rep"]);
  assert.deepEqual(badgePath({ chain: [viewer, "rep"], representative: "rep" }), [viewer, "rep"]);
  assert.deepEqual(badgePath({ representative: "rep" }), ["rep"]);
  assert.equal(badgePath({ chain: [viewer, "delegate"] }), null);
});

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

test("Hub links restore the originating view and row, without accepting arbitrary return URLs", () => {
  assert.equal(hubReturnHref("delegates", "4", "q10"), "/liquid/hub?open=4&at=q10");
  assert.equal(hubReturnHref("delegates", "proxy", "q1&x"), "/liquid/hub?open=proxy&at=q1%26x");
  assert.equal(hubReturnHref("delegates", "1&view=network", "q10"), "/liquid/hub");
  assert.equal(hubReturnHref("network", null, null), "/liquid/hub?view=network");
  assert.equal(hubReturnHref("received", null, "q45"), "/liquid/hub?view=received");
  assert.equal(hubReturnHref("other", null, "q10"), null);
});

test("the Hub shows a question only under the selected topic even when another topic scores higher or ties", () => {
  const entry = question({
    ...delegated, category: "tree frogs", threshold: 0.7, set_aside: ["Environment"],
    scores: [
      { text: "Environment", probability: 0.95 },
      { text: "tree frogs", probability: 0.81 },
      { text: "parks", probability: 0.7 },
      { text: "gardens", probability: 0.69 },
      { text: "wildlife", probability: 0.81 },
    ],
  });
  assert.deepEqual(questionsForTopic([entry], " Tree   frogs "), [entry]);
  for (const other of ["environment", "parks", "wildlife", "gardens", null]) {
    assert.deepEqual(questionsForTopic([entry], other), []);
  }
});

test("topic rows retain representative fallback but exclude direct votes, abstentions and other districts", () => {
  const school = { ...fallback, category: "schools", scores: [], set_aside: [] };
  const covered = question(school);
  const uncast = question({ ...school, choice: null });
  const proxy = question({ ...fallback, proxy: "resident", category: null });
  const entries = [
    covered, uncast, proxy, question(null, 1),
    question({ ...school, abstained: true }), question({ ...school, outcome: "direct_vote" }),
  ];
  assert.deepEqual(questionsForTopic(entries, "schools"), [covered, uncast]);
  assert.deepEqual(questionsForTopic(entries, null), [proxy]);
  assert.deepEqual(outcomeCounts([covered, uncast]), { you: 0, delegate: 0, representative: 1, abstained: 0, uncast: 1 });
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
