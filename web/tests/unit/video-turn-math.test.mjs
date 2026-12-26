// Estimates made from taps on a paused picture of a run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { angleOf, entryDegrees, MAX_FIGURES, mergeFigure, mergeTurn, pocketFeet } from "../../src/features/video-ai/domain/turn-math.ts";

test("pocket distance is measured in barrel heights", () => {
  // The barrel is 0.2 of the picture tall; the horse is two barrel heights away on a 2:1 picture.
  assert.equal(pocketFeet({ x: 0.5, y: 0.4 }, { x: 0.5, y: 0.6 }, { x: 0.7, y: 0.6 }, 2), 5.8);
  assert.equal(pocketFeet({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }, { x: 0.7, y: 0.6 }, 2), null);
});

test("angles follow the picture's shape", () => {
  assert.equal(angleOf({ x: 0.5, y: 0.2 }, { x: 0.5, y: 0.8 }, { x: 0.5, y: 0.3 }, 1.5), 0);
  assert.equal(angleOf({ x: 0.75, y: 0.3 }, { x: 0.5, y: 0.8 }, { x: 0.5, y: 0.3 }, 2), 45);
  // Straight on at the barrel is 0; the barrel off to the side is 90.
  assert.equal(entryDegrees({ x: 0.1, y: 0.5 }, { x: 0.5, y: 0.5 }, { x: 0.9, y: 0.5 }, 1), 0);
  assert.equal(entryDegrees({ x: 0.1, y: 0.5 }, { x: 0.5, y: 0.5 }, { x: 0.5, y: 0.9 }, 1), 90);
});

test("new turn numbers keep the old ones", () => {
  const out = mergeTurn([{ turn: 2, strides: 5 }, { turn: 3, lead: "left" }], { turn: 2, pocket_ft: 4.5 });
  assert.deepEqual(out, [{ turn: 2, strides: 5, pocket_ft: 4.5 }, { turn: 3, lead: "left" }]);
  assert.deepEqual(mergeTurn(undefined, { turn: 1, lean_deg: 10 }), [{ turn: 1, lean_deg: 10 }]);
});

test("a figure replaces the one at its spot, up to the limit", () => {
  const full = Array.from({ length: MAX_FIGURES }, (_, i) => ({ spot: `b${i + 1}`, at_ms: i, points: {} }));
  assert.equal(mergeFigure(full, { spot: "start", at_ms: 9, points: {} }), null);
  const out = mergeFigure(full, { spot: "b1", at_ms: 9, points: {} });
  assert.equal(out.length, MAX_FIGURES);
  assert.equal(out.find((f) => f.spot === "b1").at_ms, 9);
});
