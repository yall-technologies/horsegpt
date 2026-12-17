// Unit tests for stock use totals, rest warnings and ages.   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { ageText, daysInARow, runsByDay, runsInLast, restWarnings, labelOf, STOCK_SEXES } from "../../lib/stock-use.ts";

const T = "2026-12-16";
const log = [
  { usedOn: "2026-12-16", runs: 5 }, { usedOn: "2026-12-16", runs: 2 },
  { usedOn: "2026-12-15", runs: 6 }, { usedOn: "2026-12-14", runs: 4 }, { usedOn: "2026-12-10", runs: 3 },
];

test("runs per day add up, newest first", () => {
  assert.deepEqual(runsByDay(log).slice(0, 2), [{ day: "2026-12-16", runs: 7 }, { day: "2026-12-15", runs: 6 }]);
  assert.equal(runsInLast(log, 7, T), 20);
  assert.equal(runsInLast(log, 1, T), 7);
});

test("days in a row, counted from today or yesterday", () => {
  assert.equal(daysInARow(log, T), 3);
  assert.equal(daysInARow(log, "2026-12-17"), 3, "today not used yet: count from yesterday");
  assert.equal(daysInARow(log, "2026-12-19"), 0);
  assert.equal(daysInARow([], T), 0);
});

test("warnings: over, at, near the limit, and rest day", () => {
  assert.deepEqual(restWarnings(log, 8, T).map((w) => w.level), ["near", "rest"]);
  assert.deepEqual(restWarnings(log, 7, T)[0], { level: "over", text: "7 runs today: that's its limit of 7." });
  assert.match(restWarnings(log, 6, T)[0].text, /7 runs today, over its limit of 6/);
  assert.deepEqual(restWarnings([{ usedOn: T, runs: 1 }], 8, T), []);
  assert.equal(restWarnings([{ usedOn: T, runs: 9 }], 0, T)[0].level, "over", "bad limit falls back to 8");
});

test("age from birth date or month", () => {
  assert.equal(ageText("2025-12-01", T), "1 year");
  assert.equal(ageText("2025-04", T), "1 year 8 months");
  assert.equal(ageText("2026-12-10", T), "under a month");
  assert.equal(ageText("2026-04-20", T), "7 months");
  assert.equal(ageText("2027-01-01", T), null);
  assert.equal(ageText(null, T), null);
});

test("labels", () => {
  assert.equal(labelOf(STOCK_SEXES, "steer"), "Steer");
  assert.equal(labelOf(STOCK_SEXES, "x"), null);
});
