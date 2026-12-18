// node --experimental-strip-types --test components/liquid/categories.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCategoryGroups, suggestCategories } from "./categories.ts";

const groups = buildCategoryGroups({
  categories: [
    { id: "meals", text: "school lunch and breakfast programs", same_as: [] },
    { id: "education", text: "public schools and education", same_as: [] },
    { id: "voting", text: "how elections are run", same_as: ["elections"] },
    { id: "elections", text: "election administration", same_as: ["voting"] },
    { id: "tax", text: "sales tax rates", same_as: [] },
  ],
  delegations: [
    { category: "education", delegator: "one", delegate: "ula" },
    { category: "voting", delegator: "two", delegate: "jia" },
  ],
});

const find = (query, limit) => suggestCategories(groups, query, limit).map(({ text }) => text);

test("a topic nobody delegates yet is discoverable by plural and partial terms", () => {
  assert.deepEqual(find(" School LUNCHES "), ["school lunch and breakfast programs"]);
  assert.deepEqual(find("programs, breakf"), ["school lunch and breakfast programs"]);
  assert.deepEqual(find("sales taxes"), ["sales tax rates"]);
  assert.equal(groups.byKey.has("school lunches"), false);
});

test("matching an alternative wording suggests that exact text without changing the group", () => {
  assert.deepEqual(find("election-admin"), ["election administration"]);
  assert.deepEqual(find("election"), ["how elections are run"]);
  assert.deepEqual(find("election run admin"), []);
});

test("a broad search prioritizes popular topics and respects the limit", () => {
  assert.deepEqual(find("school", 1), ["public schools and education"]);
  assert.deepEqual(find("..."), []);
});
