// node --experimental-strip-types --test components/liquid/representation.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { compareReplay, comparisonSetups, filterForSetup, filterReplay, replayInputs, segmentCounts } from "./representation.ts";

const scenario = {
  ballot_papers: [
    { questions: [{ id: "poll" }] },
    { questions: [{ id: "parks" }, { id: "station" }] },
  ],
};
const setups = ["own", "proxy", "representative"].map((key) => ({ key, kind: key }));
const ballot = (choice, agrees, via_representative = false) => ({
  choice, agrees, via_representative,
});
const absent = ballot(null, null, true);
const entry = (question_id, own, proxy, representative = absent) => ({
  question_id,
  own_choice: ["yes"],
  outcomes: { own, proxy, representative },
});
const saved = {
  replay: [
    entry("poll", absent, ballot(["yes"], true)),
    entry("parks", ballot(["yes"], true, true), ballot(["no"], false)),
    entry("station", ballot(["no"], false), absent),
  ],
};

test("differences in any visible setup count, including an uncast vote", () => {
  const yes = ballot(["yes"], true);
  const no = ballot(["no"], false);
  const card = { replay: [
    entry("poll", yes, yes, no),
    entry("parks", no, no, absent),
    entry("station", no, no, no),
  ] };
  for (const columns of [setups, [...setups].reverse()]) {
    const rows = compareReplay(scenario, card, null, columns);
    const ids = (filter) => filterReplay(rows, columns, filter).map((row) => row.id);
    assert.deepEqual(ids("changed"), ["poll", "parks"]);
    assert.deepEqual(ids("same"), ["station"]);
  }
  const pair = setups.slice(0, 2);
  assert.deepEqual(filterReplay(compareReplay(scenario, card, null, pair), pair, "changed"), []);
});

test("switching setups keeps the same comparison button and changes its reference", () => {
  const rows = compareReplay(scenario, saved, null, setups);
  for (const key of ["own", "proxy", "representative", "preview"]) {
    for (const [button, group] of [["all", "all"], ["changed", "differed"], ["same", "matched"]]) {
      assert.equal(filterForSetup(button, key), `${key}:${group}`);
      assert.equal(filterForSetup(`own:${group}`, key), `${key}:${group}`);
      assert.equal(filterForSetup(`${key}:${group}`), button);
    }
  }
  const votes = (filter, key) => filterReplay(rows, setups, filterForSetup(filter, key));
  assert.deepEqual(votes("changed"), rows);
  assert.deepEqual(votes("changed", "own"), [rows[2]]);
  assert.deepEqual(votes("own:differed", "proxy"), [rows[1]]);
  assert.deepEqual(votes("same", "proxy"), [rows[0]]);
  assert.deepEqual(votes("same", "representative"), []);
  assert.deepEqual(votes("changed", "representative"), []);
  assert.deepEqual(votes("all", "representative"), rows);
});

test("coverage filters belong to the selected bar and clear when switching setups", () => {
  const rows = compareReplay(scenario, saved, null, setups);
  for (const group of ["representative", "chain", "direct", "uncast"]) {
    assert.equal(filterForSetup(`own:${group}`, "proxy"), "proxy:all");
    assert.equal(filterForSetup(`own:${group}`), "all");
  }
  assert.deepEqual(filterReplay(rows, setups, "proxy:all"), rows);
  assert.deepEqual(filterReplay(rows, setups, "preview:all"), []);
});

test("a representative must cast a ballot for a skipped vote to be covered", () => {
  const rows = compareReplay(scenario, saved, null, setups);
  const ids = (filter) => filterReplay(rows, setups, filter).map((row) => row.id);
  assert.deepEqual(ids("own:representative"), ["parks"]);
  assert.deepEqual(ids("own:uncast"), ["poll"]);
  assert.deepEqual(ids("own:matched"), ["parks"]);
  assert.deepEqual(ids("own:differed"), ["station"]);
  assert.deepEqual(ids("proxy:uncast"), ["station"]);
  assert.deepEqual(ids("proxy:representative"), []);
  assert.deepEqual(ids("preview:direct"), []);
  assert.equal(segmentCounts(rows, setups, "representative").uncast, 3);
  assert.equal(segmentCounts([], setups, "own").matched, 0);
});

test("the chart segments partition the same skipped votes that their filters show", () => {
  const first = { ...ballot(["no"], false), chain: ["viewer", "one"] };
  const later = { ...ballot(["yes"], true), chain: ["viewer", "one", "two"] };
  const fallback = { ...later, via_representative: true };
  const card = { replay: [
    entry("poll", first, later, absent),
    entry("parks", later, absent, ballot(["no"], false)),
    entry("station", fallback, first, ballot(["yes"], true, true)),
  ] };
  const rows = compareReplay(scenario, card, null, setups);
  assert.deepEqual(segmentCounts(rows, setups, "own"), {
    direct: 1, chain: 1, representative: 1, uncast: 0, matched: 2, differed: 1,
  });
  assert.deepEqual(segmentCounts(rows, setups, "representative"), {
    direct: 0, chain: 0, representative: 2, uncast: 1, matched: 1, differed: 1,
  });
  assert.deepEqual(filterReplay(rows, setups, "proxy:chain"), [rows[0]]);
  assert.deepEqual(filterReplay(rows, setups, "own:direct"), [rows[0]]);
  assert.deepEqual(filterReplay(rows, setups, "own:chain"), [rows[1]]);
  assert.deepEqual(filterReplay(rows, setups, "own:representative"), [rows[2]]);
  for (const { key } of setups) {
    const counts = segmentCounts(rows, setups, key);
    assert.equal(counts.direct + counts.chain + counts.representative + counts.uncast, rows.length);
    assert.equal(counts.matched + counts.differed + counts.uncast, rows.length);
    for (const [group, count] of Object.entries(counts)) {
      assert.equal(filterReplay(rows, setups, `${key}:${group}`).length, count);
    }
  }
});

test("matching outcomes are unchanged regardless of route or the simulated voter's choice", () => {
  const no = ballot(["no"], false);
  const yes = ballot(["yes"], true);
  const card = {
    replay: [
      entry("poll", absent, absent),
      entry("parks", no, ballot(["no"], false, true), no),
      entry("station", yes, yes, yes),
    ],
  };
  const rows = compareReplay(scenario, card, null, setups);
  assert.equal(rows.length, 3);
  assert.deepEqual(filterReplay(rows, setups, "changed"), []);
  assert.deepEqual(filterReplay(rows, setups, "same"), rows);
  assert.deepEqual(filterReplay(rows, setups, "all"), rows);
});

test("preview uses the selected arrangement and joins by question id in saved order", () => {
  const columns = [{ key: "preview", kind: "proxy" }, ...setups];
  const card = { replay: scenario.ballot_papers.flatMap((paper) =>
    paper.questions.map(({ id }) => entry(id, absent, absent))) };
  const preview = {
    replay: [
      entry("station", absent, ballot(["yes"], true)),
      entry("poll", ballot(["yes"], true), absent),
    ],
  };
  const rows = compareReplay(scenario, card, preview, columns);
  assert.deepEqual(rows.map((row) => row.id), ["poll", "station"]);
  assert.deepEqual(filterReplay(rows, columns, "changed"), [rows[1]]);
  assert.deepEqual(rows[1].outcomes, [preview.replay[0].outcomes.proxy, absent, absent, absent]);
  assert.deepEqual(rows[0].ownChoice, card.replay[0].own_choice);
  assert.equal(rows[0].question.id, "poll");
  assert.deepEqual(filterReplay(rows, columns, "preview:uncast"), [rows[0]]);
  assert.deepEqual(filterReplay(rows, columns, "preview:direct"), [rows[1]]);
  assert.deepEqual(filterReplay(rows, columns, "proxy:uncast"), rows);
  assert.equal(segmentCounts(rows, columns, "preview").matched, 1);
  assert.equal(segmentCounts(rows, columns, "proxy").matched, 0);
  assert.deepEqual(compareReplay(scenario, card, null, columns), []);
});

test("unknown questions drop out and one visible setup cannot change a vote", () => {
  const card = { replay: [entry("unknown", absent, absent), saved.replay[0]] };
  const rows = compareReplay(scenario, card, null, [setups[0]]);
  assert.deepEqual(rows.map((row) => row.id), ["poll"]);
  assert.equal(rows[0].changed, false);
});

test("a proxy preview replaces only an unsaved suggestion, including a newcomer picked by name", () => {
  const saved = card("suggestion");
  const preview = { kind: "proxy", person: "candidate" };
  const keys = (proxy) => comparisonSetups(saved, proxy, preview, card(null)).map(({ key, person }) => [key, person]);
  assert.deepEqual(keys(null), [["own", undefined], ["preview", "candidate"], ["representative", "rep"]]);
  assert.deepEqual(keys("current"), [
    ["proxy", "current"], ["preview", "candidate"], ["own", undefined], ["representative", "rep"],
  ]);
  assert.deepEqual(comparisonSetups(card(null), null, null, null).map(({ key }) => key), ["own", "representative"]);
  assert.equal(comparisonSetups(card(null), "manual", null, null)[0].person, "manual");
  assert.deepEqual(replayInputs([], "current", preview), { viewer_proxy: "candidate", delegations: [] });
});

test("changing one paused topic preserves all other choices and uses its own replay totals", () => {
  const held = [{ category: "tax", delegate: "a" }, { category: "parks", delegate: "b" }];
  const choice = { kind: "own", category: "tax", person: "c" };
  assert.deepEqual(replayInputs(held, "proxy", choice), {
    viewer_proxy: "proxy", delegations: [{ category: "tax", delegate: "c" }, held[1]],
  });
  assert.equal(held[0].delegate, "a");
  const saved = card("proxy");
  const proposal = card("proxy");
  const setups = comparisonSetups(saved, "proxy", choice, proposal);
  assert.deepEqual(setups.map(({ key }) => key), ["proxy", "preview", "own", "representative"]);
  assert.equal(setups[1].row, proposal.rows[0]);
  assert.equal(setups[2].row, saved.rows[0]);
  proposal.unjudged_categories = ["tax"];
  assert.ok(!comparisonSetups(saved, "proxy", choice, proposal).some(({ key }) => key === "preview"));
  saved.unjudged_categories = ["tax"];
  assert.deepEqual(comparisonSetups(saved, null, null, null).map(({ key }) => key), ["proxy", "representative"]);
});

function card(person) {
  return {
    proxy: person && { person }, election: { elected: "rep" }, unjudged_categories: [],
    rows: ["own", "proxy", "representative"].map((arrangement) => ({ arrangement })),
  };
}
