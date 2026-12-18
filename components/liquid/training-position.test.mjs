import { test } from "node:test";
import assert from "node:assert/strict";
import { besideSheet, besideTarget, constrain, gap, inset } from "./training-position.ts";

const rect = (left, top, width, height) => ({
  left, top, width, height, right: left + width, bottom: top + height,
});
const frame = rect(120, 80, 1000, 720);
const card = { width: 300, height: 160 };

test("the coach centers in the gutter beside the actual dialog inside an offset app", () => {
  const dialog = rect(720, 280, 400, 300);
  assert.deepEqual(besideSheet(frame, card, dialog), { left: 150, top: 270 });
});

test("a narrow target prefers the right side and switches to the left near the edge", () => {
  assert.deepEqual(besideTarget(frame, card, rect(500, 260, 100, 40)), { left: 480 + gap, top: 120 });
  assert.deepEqual(besideTarget(frame, card, rect(940, 340, 100, 40)), { left: 520 - gap, top: 200 });
});

test("a wide target leaves the coach centered in the clearer space above or below", () => {
  assert.deepEqual(besideTarget(frame, card, rect(170, 240, 900, 80)), { left: 350, top: 240 + gap });
  assert.deepEqual(besideTarget(frame, card, rect(170, 600, 900, 80)), { left: 350, top: 360 - gap });
});

test("a phone with no clear space needs a fallback for both dialogs and tall targets", () => {
  const phone = rect(0, 0, 360, 640);
  assert.equal(besideSheet(phone, card, rect(10, 40, 350, 560)), null);
  assert.equal(besideTarget(phone, card, rect(12, 120, 336, 400)), null);
});

test("dragging keeps the whole coach inside the app and preserves valid positions", () => {
  assert.deepEqual(constrain(frame, card, { left: -30, top: -70 }), { left: inset, top: inset });
  assert.deepEqual(constrain(frame, card, { left: 920, top: 700 }), { left: 700 - inset, top: 560 - inset });
  const middle = { left: 320, top: 210 };
  assert.deepEqual(constrain(frame, card, middle), middle);
});
