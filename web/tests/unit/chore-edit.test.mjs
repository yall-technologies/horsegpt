import test from "node:test";
import assert from "node:assert/strict";
import { planChoice, startOf } from "../../lib/chore-edit.ts";

const first = { date: "2026-12-25", time: "09:00" }, planned = { date: "2026-12-29", time: "09:00" }, shown = { date: "2026-12-30", time: "10:00" };
const day = { repeating: true, done: false, shown, planned, first };

test("a plan that goes on repeating keeps its own first day", () => {
  for (const choice of ["daily", "weekly", "keep"]) assert.deepEqual(startOf(day, "series", choice), first);
});
test("a plan made into a single day goes on the day in front of the member, and a done one keeps its planned day", () => {
  assert.deepEqual(startOf(day, "series", "none"), shown);
  assert.deepEqual(startOf({ ...day, done: true }, "series", "none"), planned);
});
test("one day only, and a chore that comes up once, start where they are", () => {
  assert.deepEqual(startOf(day, "once", "daily"), shown);
  assert.deepEqual(startOf({ ...day, repeating: false, first: undefined }, "series", "daily"), shown);
});
test("a plan the form has no choice for is kept, never shown as not repeating", () => {
  assert.deepEqual(["daily", "weekly", "none", undefined].map((r) => planChoice(r)), ["daily", "weekly", "none", "none"]);
  assert.deepEqual([planChoice("daily", 2), planChoice("weekly", 2), planChoice("monthly"), planChoice("hourly", 6), planChoice("yearly")], Array(5).fill("keep"));
});
