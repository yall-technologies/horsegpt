// Math for playing two runs together (video-ai domain/compare.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { drifted, gaps, gapsSoFar, runClockMs, sharedTurns, sideAt, syncChoices, timeline } from "../../src/features/video-ai/domain/compare.ts";

const mark = (spot, at_ms, part = "nose") => ({ part, spot, at_ms, plus_minus_ms: null, x: null, y: null, how: "hand" });
const a = { start_ms: 2000, finish_ms: 19000, marks: [mark("start", 2000), mark("b1", 6000), mark("b2", 11000), mark("b3", 15000, "leg")] };
const b = { start_ms: 3000, finish_ms: 20500, marks: [mark("b1", 7200), mark("b3", 16000, "nose")] };

test("only turns both runs marked with the same part are shared", () => {
  assert.deepEqual(sharedTurns(a.marks, b.marks), [{ spot: "b1", aMs: 6000, bMs: 7200 }]);
  assert.deepEqual(syncChoices(a, b).map((c) => c.spot), ["start", "b1"]);
  assert.deepEqual(syncChoices({ ...a, start_ms: null }, b).map((c) => c.spot), ["b1"]);
});

test("the timeline covers both videos and each holds at its ends", () => {
  const range = timeline({ a: 2000, b: 3000 }, 22000, 21000);
  assert.deepEqual(range, { from: -3000, to: 20000 });
  assert.deepEqual(sideAt(-3000, 2000, 22000), { ms: 0, inside: false });
  assert.deepEqual(sideAt(0, 3000, 21000), { ms: 3000, inside: true });
  assert.deepEqual(sideAt(19000, 3000, 21000), { ms: 21000, inside: false });
});

test("drift over 40 ms is corrected", () => {
  assert.equal(drifted(1000, 1040), false);
  assert.equal(drifted(1000, 1041), true);
});

test("gaps appear once both runs have reached the mark", () => {
  const all = gaps(a, b, { a: 2000, b: 3000 });
  assert.deepEqual(all.map((g) => [g.spot, g.diffMs]), [["b1", -200], ["finish", -500]]);
  assert.deepEqual(gapsSoFar(all, 4100).map((g) => g.spot), []);
  assert.deepEqual(gapsSoFar(all, 4200).map((g) => g.spot), ["b1"]);
  assert.deepEqual(gaps({ ...a, start_ms: null }, b, { a: 0, b: 0 }), []);
});

test("the clock counts from the start line", () => {
  assert.equal(runClockMs(0, 6000, 2000), 4000);
  assert.equal(runClockMs(-500, 0, null), -500);
});
