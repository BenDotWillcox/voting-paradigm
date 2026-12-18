// node --experimental-strip-types --test components/liquid/person-roles.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { personRole } from "./person-roles.ts";

const account = {
  scenario: {
    viewer: "me",
    viewer_representative: "rep",
    delegations: [{ delegator: "incoming", delegate: "me" }],
  },
  delegations: [{ delegate: "first" }, { delegate: "other" }],
  proxy: null,
};

test("only the viewer’s own choices determine who has a delegate icon", () => {
  assert.equal(personRole("me", account), "viewer");
  assert.equal(personRole("rep", account), "representative");
  assert.equal(personRole("incoming", account), "resident");
  assert.equal(personRole("other", account), "delegate");
  const edited = { ...account, delegations: [{ delegate: "incoming" }] };
  assert.equal(personRole("incoming", edited), "delegate");
  assert.equal(personRole("other", edited), "resident");
});

test("the proxy takes priority over saved topics while other delegates keep their color", () => {
  const paused = { ...account, proxy: "first" };
  assert.equal(personRole("first", paused), "proxy");
  assert.equal(personRole("other", paused), "delegate");
  assert.equal(personRole("first", account), "delegate");
  assert.equal(personRole("rep", { ...paused, proxy: "rep" }), "representative");
});
