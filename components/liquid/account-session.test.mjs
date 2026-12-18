// node --experimental-strip-types --test components/liquid/account-session.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { editSession, newSession, refreshStarterTaxes, restoreBallots, switchExperiment, switchPractice } from "./account-session.ts";

const account = {
  votes: { q01: ["yes"] }, abstentions: ["q45"], proxy: "d1-002",
  delegations: [{ category: "Housing", delegate: "d2-016" }],
  log: [{ kind: "voted", question: "q01", choice: ["yes"] }], preset: null,
};
const trial = { ...account, votes: {}, abstentions: [], proxy: null, log: [], preset: "loop-back" };

test("trying, restarting and switching examples cannot change the saved account", () => {
  const original = newSession(structuredClone(account));
  let current = switchExperiment(original, { id: "loop", data: trial });
  assert.equal(current.main, original.main);
  current = editSession(current, current.revision, () => ({ votes: { q60: ["yes"] } }), [{ kind: "voted" }], "ballot");
  assert.deepEqual(current.trial.data.votes.q60, ["yes"]);
  const stale = current.revision;
  current = switchExperiment(current, { id: "loop", data: trial });
  assert.deepEqual(current.trial.data.votes, {});
  current = switchExperiment(current, { id: "newcomer", data: { ...trial, delegations: [], preset: "never-voted" } });
  assert.equal(current.trial.data.preset, "never-voted");
  current = switchExperiment(current);
  assert.equal(current.trial, null);
  assert.equal(current.main, original.main);
  assert.deepEqual(current.main.data, account);
  assert.equal(editSession(current, stale, () => ({ proxy: "late" }), [], "edit"), current);
});

test("practice isolates votes, activity and delegate edits, even across retries and late responses", () => {
  const main = editSession(newSession(account), 0, () => ({ proxy: null }), [], "edit");
  const original = switchExperiment(main, { id: "loop", data: trial });
  const starter = { ...trial, preset: null };
  let state = switchPractice(original, { id: "vote", data: starter });
  const first = state.revision;
  state = editSession(state, first, () => ({ votes: { q01: ["no"] } }), [{ kind: "voted" }], "ballot");
  state = editSession(state, first, () => ({ delegations: [] }), [{ kind: "moved" }], "edit");
  assert.deepEqual(state.practice.data.votes.q01, ["no"]);
  assert.equal(state.practice.data.log.length, 2);
  assert.equal(state.practice.undo.delegations, starter.delegations);
  state = switchPractice(state, { id: "delegate", data: starter });
  assert.deepEqual(state.practice, { id: "delegate", data: starter, undo: null });
  assert.equal(editSession(state, first, () => ({ proxy: "late" }), [], "edit"), state);
  const last = state.revision;
  state = switchPractice(state);
  assert.equal(editSession(state, last, () => ({ proxy: "late" }), [], "edit"), state);
  assert.equal(state.practice, null);
  assert.equal(state.main, original.main);
  assert.equal(state.trial, original.trial);
  assert.deepEqual(state.main.undo.delegations, account.delegations);
});

test("undo changes the latest delegation only and survives a trip to an example", () => {
  let state = newSession(account);
  state = editSession(state, 0, () => ({ proxy: null }), [], "edit");
  state = editSession(state, 0, () => ({ delegations: [] }), [], "edit");
  state = editSession(state, 0, () => ({ votes: { q01: ["no"] } }), [], "ballot");
  state = switchExperiment(switchExperiment(state, { id: "loop", data: trial }));
  state = editSession(state, state.revision, () => ({}), [{ kind: "undo" }], "undo");
  assert.deepEqual(state.main.data.delegations, account.delegations);
  assert.equal(state.main.data.proxy, null);
  assert.deepEqual(state.main.data.votes.q01, ["no"]);
  assert.deepEqual(state.main.data.abstentions, ["q45"]);
  assert.equal(state.main.undo, null);
  assert.equal(state.main.data.log[0].kind, "undo");
});

test("refresh the old tax example without overwriting a voter’s choices", () => {
  const category = "all things taxes";
  const previous = { category, delegate: "out-16" };
  const starter = { category, delegate: "d3-024" };
  const saved = { ...account, delegations: [...account.delegations, previous] };
  const updated = refreshStarterTaxes(saved, [starter]);
  assert.deepEqual(updated, { ...saved, delegations: [...account.delegations, starter] });
  assert.equal(refreshStarterTaxes(updated, [starter]), updated);
  for (const untouched of [
    account, trial, { ...saved, preset: "loop-back" },
    { ...saved, log: [{ kind: "moved", category, delegate: "out-16" }] },
    { ...saved, log: Array(100).fill({ kind: "voted" }) },
    { ...saved, delegations: [{ category, delegate: "d2-001" }] },
  ]) {
    assert.equal(refreshStarterTaxes(untouched, [starter]), untouched);
  }
});

const papers = [
  { status: "open", questions: ["q01", "q45", "q60", "q66"].map((id) => ({ id })) },
  { status: "closed", questions: [{ id: "q41" }] },
];

test("restoring an old ballot drops obsolete choices without inferring votes or resetting the account", () => {
  const votes = { q01: ["yes"], q60: ["pier"], q66: ["waves", "leaf", "current", "lighthouse"] };
  const log = [{ kind: "moved", category: "Housing" }, ...account.log, { kind: "voted", question: "q41", choice: ["no"] }];
  const saved = {
    ...account, votes,
    log: [...log, { kind: "voted", question: "q60", choice: votes.q60 }, { kind: "voted", question: "q66", choice: votes.q66 }],
  };
  const restored = restoreBallots(saved, papers);
  assert.deepEqual(restored, { ...account, log });
  assert.equal(restoreBallots(restored, papers), restored);
  assert.deepEqual(saved.votes.q60, ["pier"]);
});

test("experiments keep new answers and abstentions on rewritten questions", () => {
  const saved = {
    ...trial, votes: { q60: ["no"], q66: [], q01: "yes", q41: ["yes"] },
    abstentions: ["q60", "q66", "removed"],
    log: [{ kind: "abstained", question: "q66" }, { kind: "voted", question: "q60", choice: ["no"] }],
  };
  assert.deepEqual(restoreBallots(saved, papers), { ...saved, votes: { q60: ["no"] }, abstentions: ["q66"] });
});
