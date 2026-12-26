// Unit tests for the Learn program helpers (days, arena spots, moving lines, what gets saved, certificate words).
//   node --test tests/unit/learn-program.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { arenaLabel, blankRow, byDay, certificateLeft, clampSpot, dayWords, itemsFrom, moved, rowsFrom, spots } from "../../src/features/learn/domain/program.ts";

test("lines are grouped by day, Monday first, and keep their numbers", () => {
  const groups = byDay([{ day: 6, minutes: 5, exercise: "walk" }, { day: 0, minutes: 10, exercise: "trot" }]);
  assert.deepEqual(groups.map((g) => [g.day, g.lines.map((l) => l.n)]), [["Monday", [2]], ["Sunday", [1]]]);
});

test("spots skip lines with no place and stay inside the arena", () => {
  const items = [{ gait: "walk" }, { x: 140, y: -3, gait: "trot", letter: "A" }];
  assert.deepEqual(spots(items), [{ n: 2, x: 100, y: 0 }]);
  assert.equal(arenaLabel(items), "Arena drawing with 1 spot, in order: 2 trot at A");
  assert.equal(arenaLabel([]), "Arena drawing with no spots marked yet");
  assert.equal(clampSpot(33.6), 34);
});

test("moving a line swaps it and does nothing past either end", () => {
  assert.deepEqual(moved([1, 2, 3], 1, -1), [2, 1, 3]);
  assert.deepEqual(moved([1, 2, 3], 2, 1), [1, 2, 3]);
  assert.deepEqual(moved([1, 2, 3], 0, -1), [1, 2, 3]);
});

test("saved lines leave out empty boxes, and conditioning lines carry no arena details", () => {
  const row = { ...blankRow(0), minutes: "15", exercise: " Trot ", gait: "trot", letter: "C", x: 50, y: 10 };
  assert.deepEqual(itemsFrom([row], "conditioning"), [{ day: 0, minutes: 15, exercise: "Trot" }]);
  assert.deepEqual(itemsFrom([row], "routine"), [{ day: 0, minutes: 15, exercise: "Trot", gait: "trot", letter: "C", x: 50, y: 10 }]);
  assert.deepEqual(itemsFrom(rowsFrom(itemsFrom([row], "routine")), "routine"), itemsFrom([row], "routine"));
});

test("certificate words say what is left, and dates do not shift with the time zone", () => {
  assert.deepEqual(certificateLeft({ lessons: 3, done: 2, quiz: true, best_percent: null, need_percent: 80 }), ["Finish 1 more lesson.", "Take the quiz and get at least 80% right."]);
  assert.deepEqual(certificateLeft({ lessons: 3, done: 3, quiz: true, best_percent: 90, need_percent: 80 }), []);
  assert.equal(dayWords("2027-01-05"), "January 5, 2027");
});
