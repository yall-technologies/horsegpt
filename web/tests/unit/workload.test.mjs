// Lesson horse workload limits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { limitsSummary, weekStart, workload, wouldExceed } from "../../lib/workload.ts";

const L = { ridesDay: 3, minutesDay: 120, ridesWeek: 12, minutesWeek: null };
const uses = (...xs) => xs.map(([on, minutes]) => ({ on, minutes }));

test("weeks start on Monday", () => {
  assert.equal(weekStart("2026-12-16"), "2026-12-14");
  assert.equal(weekStart("2026-12-20"), "2026-12-14");
});

test("no uses: OK to ride", () => {
  const w = workload([], L, "2026-12-16");
  assert.equal(w.level, "ok");
  assert.equal(w.ridesLeftToday, 3);
});

test("no limits: no level", () => {
  assert.equal(workload(uses(["2026-12-16", 60]), null, "2026-12-16").level, "none");
});

test("close, at and over the daily ride limit", () => {
  const d = "2026-12-16";
  assert.equal(workload(uses([d, 30], [d, 30]), L, d).level, "near");
  const at = workload(uses([d, 30], [d, 30], [d, 30]), L, d);
  assert.equal(at.level, "at");
  assert.equal(at.ridesLeftToday, 0);
  assert.match(at.reasons[0], /At the limit: 3 of 3 rides today/);
  const over = workload(uses([d, 30], [d, 30], [d, 30], [d, 30]), L, d);
  assert.equal(over.level, "over");
});

test("minutes add up across the day", () => {
  const d = "2026-12-16";
  const w = workload(uses([d, 60], [d, 75]), L, d);
  assert.equal(w.minutesToday, 135);
  assert.equal(w.level, "over");
  assert.ok(w.reasons.some((r) => /135 of 120 minutes today/.test(r)));
});

test("the week only counts Monday to today", () => {
  const w = workload(uses(["2026-12-13", 30], ["2026-12-14", 30], ["2026-12-15", 30]), L, "2026-12-16");
  assert.equal(w.ridesWeek, 2);
  assert.equal(w.ridesToday, 0);
});

test("warn before a ride that would go over", () => {
  const d = "2026-12-16";
  assert.equal(wouldExceed(uses([d, 30], [d, 30]), L, d, 30), null);
  assert.match(wouldExceed(uses([d, 30], [d, 30], [d, 30]), L, d, 30), /Over the limit/);
});

test("limits in words", () => {
  assert.equal(limitsSummary(L), "3 rides a day · 120 min a day · 12 rides a week");
  assert.equal(limitsSummary({ ridesDay: 1, minutesDay: null, ridesWeek: null, minutesWeek: null }), "1 ride a day");
});
