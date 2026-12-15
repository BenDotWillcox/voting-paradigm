// node --experimental-strip-types --test components/liquid/account-session.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { editSession, newSession, refreshStarterTaxes, switchExperiment } from "./account-session.ts";

const account = {
  votes: { q01: ["yes"] }, abstentions: ["q45"], proxy: "d1-002",
  delegations: [{ category: "Housing", delegate: "d2-016" }],
  log: [{ kind: "voted", question: "q01" }], preset: null,
};
const trial = { ...account, votes: {}, abstentions: [], proxy: null, log: [], preset: "loop-back" };

test("trying, restarting and switching examples cannot change the saved account", () => {
  const original = newSession(structuredClone(account));
  let current = switchExperiment(original, { id: "loop", data: trial });
  assert.equal(current.main, original.main);
  current = editSession(current, current.revision, () => ({ votes: { q60: ["pier"] } }), [{ kind: "voted" }], "ballot");
  assert.deepEqual(current.trial.data.votes.q60, ["pier"]);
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
