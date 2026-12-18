import { test } from "node:test";
import assert from "node:assert/strict";
import { EXPERIMENT_IDS } from "./account-session.ts";
import { additionalExercises, lessons, nextLesson, readProgress, resumeLesson } from "./training-lessons.ts";

test("an empty list means skipped, missing or damaged storage means first visit", () => {
  for (const value of [null, "oops", "{}", "null"]) assert.equal(readProgress(value), null);
  assert.deepEqual(readProgress("[]"), []);
  assert.deepEqual(readProgress('["vote", "unknown", "vote", 12]'), ["vote"]);
});

test("repeat attempts and out-of-order exercises leave the next unfinished lesson available", () => {
  assert.equal(nextLesson(["record"])?.id, "vote");
  assert.equal(nextLesson(["record", "vote", "vote"])?.id, "trace");
  assert.equal(nextLesson(["trace", "vote"])?.id, "delegate");
  assert.equal(nextLesson(lessons.map(({ id }) => id)), undefined);
});

test("a page reload can restore the correct practice lesson without hijacking another screen", () => {
  for (const lesson of lessons) {
    assert.equal(resumeLesson(lesson.id, lesson.path, ""), lesson.id);
    assert.equal(resumeLesson(lesson.id, "/liquid/training", ""), undefined);
    assert.equal(resumeLesson(lesson.id, lesson.path, "?show=delegate"), undefined);
  }
  assert.equal(resumeLesson("vote", "/liquid/votes/q01", "?show=all"), "vote");
  assert.equal(resumeLesson("vote", "/liquid/votes/q02", ""), undefined);
  assert.equal(resumeLesson(null, "/liquid/votes", ""), undefined);
});

test("the exercise grid keeps the additional scenarios distinct from the introductions", () => {
  const legacy = ["override", "compare", "frogs"];
  assert.deepEqual([...additionalExercises, ...legacy].sort(), [...EXPERIMENT_IDS].sort());
  const progress = readProgress('["loop","vote","loop","frogs"]');
  assert.deepEqual(progress, ["vote", "loop"]);
  assert.equal(nextLesson(progress)?.id, "trace");
  assert.equal(nextLesson([...additionalExercises]), lessons[0]);
});
