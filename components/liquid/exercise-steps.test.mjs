import { test } from "node:test";
import assert from "node:assert/strict";
import { exercisePrompt, routePrompt } from "./exercise-steps.ts";

const nameOf = (id) => id;
const sample = {
  directory: { viewer: "me" }, delegations: [], proxy: null,
  votes: {}, abstentions: [], openVotes: [],
};
const trace = (id, chain, resolver) => ({
  question: { id }, routing: { viewer: { chain, resolver, choice: ["yes"] } },
});

test("a tax switch counts only after the actual replacement’s trace loads", () => {
  const start = "/liquid/people/daria";
  const account = {
    ...sample, experiment: "silent", preset: { silent: "Daria" },
    delegations: [{ category: "all things taxes", delegate: "Daria" }],
  };
  const old = trace("q01", ["me", "Daria", "May"], "May");
  assert.equal(exercisePrompt(account, { start, path: start }).current, 1);
  assert.equal(routePrompt(account, old, nameOf), null);
  account.delegations[0].delegate = "Jo";
  let href;
  const step = exercisePrompt(account, { start, path: "/liquid/hub", nameOf, navigate: url => { href = url; } });
  step.action.onClick();
  assert.equal(href, "/liquid/trace?question=q01");
  assert.equal(routePrompt(account, old, nameOf), null);
  const next = trace("q01", ["me", "Jo"], "Jo");
  assert.equal(routePrompt(account, next, nameOf).complete, true);
  assert.equal(routePrompt(account, next, nameOf, () => {}).action.label, "Reset threshold");
});

test("newcomers can reopen the proxy chooser and see a vote cast farther down the chain", () => {
  const account = { ...sample, experiment: "newcomer" };
  const route = trace("q01", ["me", "Jo", "Bo"], "Bo");
  assert.equal(exercisePrompt(account, { path: "/liquid/hub" }).action.label, "Choose a proxy");
  assert.equal(routePrompt(account, route, nameOf), null);
  const step = routePrompt({ ...account, proxy: "Jo" }, route, nameOf);
  assert.ok(step.complete);
  assert.match(step.instruction, /^Bo /);
});

const library = {
  ...sample, experiment: "loop", delegations: [{ category: "public libraries", delegate: "Gus" }],
  openVotes: [{ question: { id: "q60" }, result: {
    receipt: { loop: ["me", "Gus", "me"] },
    inbox: { answered: false, votes_for_others: 1, held: [{ voter: "Gus" }] },
  } }],
};
const librarySource = { path: "/liquid/trace", question: "q60", targetReady: true };

test("the library loop needs a confirmed personal vote and the updated route", () => {
  const account = {
    ...library, votes: { q60: ["no"] },
    openVotes: [{ question: { id: "q60" }, result: {
      receipt: {}, inbox: { ...library.openVotes[0].result.inbox, answered: true },
    } }],
  };
  const route = trace("q60", ["me"], "me");
  assert.equal(routePrompt({ ...account, resolving: true }, route, nameOf), null);
  assert.equal(routePrompt({ ...account, votes: {} }, route, nameOf), null);
  assert.equal(routePrompt(account, route, nameOf), null, "previous choice is still on screen");
  route.routing.viewer.choice = ["no"];
  assert.equal(routePrompt({ ...account, delegations: [] }, route, nameOf), null);
  const step = routePrompt(account, route, nameOf);
  assert.ok(step.complete);
  assert.match(step.instruction, /Gus/);
  assert.match(step.evidence, /you and one other person/);
});

test("the popular delegate sees the count on Voting for others, including after voting", () => {
  const account = {
    ...sample, experiment: "popular", votes: { q45: ["yes"] },
    openVotes: [{ question: { id: "q45" }, result: { receipt: {}, inbox: { answered: true, votes_for_others: 2 } } }],
  };
  const source = { path: "/liquid/votes", show: "received" };
  assert.equal(exercisePrompt({ ...account, votes: {} }, source).current, 1);
  assert.equal(exercisePrompt(account, { path: "/liquid/votes/q45" }).current, 2);
  const done = exercisePrompt(account, source);
  assert.ok(done.complete);
  assert.match(done.evidence, /you and 2 other people/);
  assert.match(done.instruction, /3 now count as Yes/);
  assert.ok(!exercisePrompt({ ...account, error: "Offline" }, source).complete);
});

test("an example route cannot finish the live fallback or threshold exercise", () => {
  for (const experiment of ["fallback", "threshold"]) {
    const reported = { complete: true };
    const source = { path: "/liquid/trace", reported };
    assert.equal(exercisePrompt({ ...sample, experiment }, source), reported);
    assert.ok(!exercisePrompt({ ...sample, experiment }, { ...source, example: true }).complete);
  }
});

test("training waits for the exercise page and its evidence without hiding recovery actions", () => {
  const account = { ...sample, experiment: "fallback" };
  const source = { start: "/liquid/trace?question=q19", path: "/liquid/trace", question: "q19", targetReady: false };
  assert.equal(exercisePrompt(account, source).pending, true);
  const reported = { current: 1, total: 2, instruction: "Follow the chain" };
  assert.equal(exercisePrompt(account, { ...source, targetReady: true, reported }), reported);
  assert.equal(exercisePrompt(account, { ...source, question: "q01" }).action.label, "Return to trace");
});

test("the library exercise waits for the chain and for a recounted vote, but shows an error immediately", () => {
  const account = library;
  const source = librarySource;
  assert.equal(exercisePrompt(account, { ...source, targetReady: false }).pending, true);
  assert.equal(exercisePrompt(account, source).action.label, "Vote on the library");
  assert.equal(exercisePrompt({ ...account, resolving: true }, source).pending, true);
  const failed = exercisePrompt({ ...account, error: "Offline" }, source);
  assert.equal(failed.pending, false);
  assert.equal(failed.instruction, "Offline");
});

test("Back after abstaining offers a route to the ballot even when the library chain is absent", () => {
  const account = { ...library, abstentions: ["q60"] };
  let href;
  const back = exercisePrompt(account, { ...librarySource, targetReady: false, navigate: to => { href = to; } });
  assert.ok(!back.pending);
  back.action.onClick();
  assert.equal(href, "/liquid/votes/q60");
  const vote = exercisePrompt(account, { path: href });
  assert.ok(vote.instruction.some(part => part?.props?.children === "select Update vote"));
});

test("direct votes and abstentions take precedence over a stale comparison and have a way back", () => {
  for (const experiment of ["threshold", "fallback", "newcomer", "silent"]) {
    const question = experiment === "fallback" ? "q19" : "q01";
    for (const abstain of [true, false]) {
      const account = { ...sample, experiment, ...(abstain ? { abstentions: [question] } : { votes: { [question]: ["no"] } }) };
      let href;
      const step = exercisePrompt(account, { path: "/liquid/trace", question, reported: { complete: true },
        targetReady: false, navigate: to => { href = to; } });
      assert.ok(!step.complete && !step.pending);
      step.action.onClick();
      assert.equal(href, "/liquid/votes/" + question);
      const onBallot = exercisePrompt(account, { path: href });
      assert.equal(onBallot.action, undefined);
      assert.equal(onBallot.instruction[0].props.children, abstain ? "Select Undo abstention" : "Select Clear vote");
    }
  }
});

test("a changed setup cannot strand a learner waiting for evidence that no longer exists", () => {
  const cases = [
    { ...library, delegations: [] },
    { ...library, proxy: "another" },
    { ...sample, experiment: "silent", delegations: [] },
    { ...sample, experiment: "popular",
      openVotes: [{ question: { id: "q45" }, result: { inbox: { votes_for_others: 0 } } }] },
  ];
  for (const account of cases) {
    const step = exercisePrompt(account, { ...librarySource, targetReady: false });
    assert.ok(!step.pending && !step.complete);
    assert.equal(step.instruction[0].props.children, "Select Restart");
  }
});

test("a fallback trial can be reset even if the trial route no longer has a representative", () => {
  const account = { ...sample, experiment: "fallback" };
  const route = trace("q19", ["me", "Jo"], "Jo");
  assert.equal(routePrompt(account, route, nameOf).instruction[0].props.children, "Select Restart");
  assert.equal(routePrompt(account, route, nameOf, () => {}).action.label, "Reset threshold");
});
