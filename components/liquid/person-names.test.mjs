// node --experimental-strip-types --test components/liquid/person-names.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPersonDirectory, personLabel, personName, profileHref, searchPeople } from "./person-names.ts";

const city = {
  viewer: "v",
  jurisdictions: [{ id: "n", name: "Northside" }, { id: "h", name: "Harbor" }],
  persons: [
    { id: "v", name: "You", home: "n", username: "viewer" },
    { id: "1", name: "Ula Silva", home: "n", username: "ula.silva" },
    { id: "2", name: "Ula Silva", home: "h", username: "ula.silva2" },
    { id: "4", name: "Ben Abara", home: "n", username: "ben.abara2" },
    { id: "3", name: "Ben Abara", home: "n", username: "ben.abara" },
    { id: "5", name: "Luis Uribe", home: "h", username: "luis.uribe" },
  ],
};
const directory = buildPersonDirectory(city);

test("only namesakes need a district when their names appear alone", () => {
  assert.equal(personLabel(directory, "5"), "Luis Uribe");
  assert.equal(personName(directory, "1"), "Ula Silva");
  assert.equal(personLabel(directory, "1"), "Ula Silva (Northside)");
  assert.equal(personLabel(directory, "2"), "Ula Silva (Harbor)");
  assert.equal(profileHref(directory, "2"), "/liquid/people/ula.silva2");
});

test("same-district namesakes get stable initials without changing the scenario", () => {
  const reversed = buildPersonDirectory({ ...city, persons: [...city.persons].reverse() });
  assert.equal(personLabel(directory, "3"), "Ben A. Abara");
  assert.equal(personLabel(reversed, "3"), personLabel(directory, "3"));
  assert.equal(personLabel(directory, "4"), "Ben B. Abara");
  assert.equal(city.persons.find((p) => p.id === "3").name, "Ben Abara");
  assert.equal(profileHref(directory, "4"), "/liquid/people/ben.abara2");
});

test("name search accepts omitted initials and excludes handles and the viewer", () => {
  const find = (query) => searchPeople(directory, query).map((p) => p.id);
  assert.deepEqual(find("  ben ABARA "), ["3", "4"]);
  assert.deepEqual(find("Ben B."), ["4"]);
  assert.deepEqual(find("Silv"), ["1", "2"]);
  assert.deepEqual(find("ula.silva2"), []);
  assert.deepEqual(find("@ula.silva2"), []);
  assert.deepEqual(find("You"), []);
});
