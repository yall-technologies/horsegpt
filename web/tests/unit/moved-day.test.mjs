// Changing a repeating item on a day that was moved: what the member left alone in the form means the planned date, so no day of the plan is lost.
import { test } from "node:test";
import assert from "node:assert/strict";
import { onPlannedDate } from "../../src/features/today-reminders/domain/moved-day.ts";
import { parseItemForm } from "../../src/features/today-reminders/domain/item-form.ts";
import { onSeriesStart } from "../../src/features/today-reminders/domain/when.ts";
import { fromCalendar } from "../../lib/due-rules.ts";

const TZ = "America/Chicago";
const form = (o) => ({ get: (k) => o[k] ?? null, getAll: (k) => (o[k] === undefined ? [] : [o[k]].flat()) });
// Planned Wednesday Dec 9 at 9 AM, moved to Thursday Dec 10 at 3 PM.
const item = { moved: true, status: "open", occursAt: "2026-12-09T15:00:00Z", at: "2026-12-10T21:00:00Z", allDay: false, repeat: { freq: "daily" } };
const shown = { title: "Clean stalls", date: "2026-12-10", time: "15:00", repeat: "daily", every: "1" };
const when = (o, scope = "from", i = item) => { const p = parseItemForm(onPlannedDate(form({ ...shown, ...o }), i, scope, TZ), TZ); assert.ok(p.ok, p.message); return [p.value.startsAt, p.value.endsAt].map((x) => x && new Date(x).toISOString()); };

test("nothing about the date changed: the plan stays on its planned day and time", () => {
  for (const scope of ["from", "all"]) assert.deepEqual(when({}, scope), ["2026-12-09T15:00:00.000Z", null]);
});

test("only the time or only the day changed: the other one stays as planned", () => {
  assert.deepEqual(when({ time: "16:00" }), ["2026-12-09T22:00:00.000Z", null]);
  assert.deepEqual(when({ date: "2026-12-11" }), ["2026-12-11T15:00:00.000Z", null]);
  assert.deepEqual(when({ time: "" }), ["2026-12-09T18:00:00.000Z", null]); // An all-day date is kept at noon.
});

test("it lasts as long as the form says, also over midnight", () => {
  assert.deepEqual(when({ end_time: "17:00" }), ["2026-12-09T15:00:00.000Z", "2026-12-09T17:00:00.000Z"]);
  assert.deepEqual(when({ end_date: "2026-12-11", end_time: "01:00" }), ["2026-12-09T15:00:00.000Z", "2026-12-10T01:00:00.000Z"]);
  const late = { ...item, occursAt: "2026-12-10T04:30:00Z" };
  assert.deepEqual(when({ end_time: "17:00" }, "from", late), ["2026-12-10T04:30:00.000Z", "2026-12-10T06:30:00.000Z"]);
});

test("a weekly plan on set days doesn't jump a week, and every date keeps its first day", () => {
  const i = { ...item, repeat: { freq: "weekly" } }, week = { repeat: "weekly", byday: ["3"] };
  assert.deepEqual(when(week, "from", i), ["2026-12-09T15:00:00.000Z", null]);
  const p = parseItemForm(onPlannedDate(form({ ...shown, ...week }), i, "all", TZ), TZ);
  assert.equal(new Date(onSeriesStart(p.value, i.occursAt, "2026-12-02T15:00:00Z", TZ).startsAt).toISOString(), "2026-12-02T15:00:00.000Z");
});

test("one day on its own, the rest made into a single date, and a day that wasn't moved are taken as typed", () => {
  const typed = ["2026-12-10T21:00:00.000Z", null];
  assert.deepEqual(when({}, "one"), typed);
  for (const scope of ["from", "all"]) assert.deepEqual(when({ repeat: "none" }, scope), typed);
  const done = { ...item, status: "done" };
  assert.deepEqual(when({ repeat: "none" }, "from", done), typed);
  assert.deepEqual(when({ repeat: "none" }, "all", done), ["2026-12-09T15:00:00.000Z", null], "a done day keeps its planned date");
  assert.deepEqual(when({ repeat: "none", date: "2026-12-12", time: "15:00" }, "all", done), ["2026-12-12T15:00:00.000Z", null], "another day is as typed");
  assert.deepEqual(when({}, "from", { ...item, moved: false }), typed);
});

test("a date or time that can't be read goes on as typed, so the form says what is wrong", () => {
  for (const bad of [{ date: "soon" }, { time: "9" }, { end_time: "x" }]) { const f = form({ ...shown, ...bad }); assert.equal(onPlannedDate(f, item, "from", TZ), f); }
});

test("two days of one item on the same day are two rows of the due list, each with its own planned date", () => {
  const o = { id: "x", animalId: null, area: "barn", kind: "chore", title: "Clean stalls", on: "2026-12-10", startsAt: "2026-12-10T15:00:00Z", next: true };
  const keys = fromCalendar([{ ...o, occursAt: "2026-12-09T15:00:00Z" }, { ...o, occursAt: "2026-12-10T15:00:00Z" }], new Map(), "2026-12-10").map((i) => i.key);
  assert.equal(new Set(keys).size, 2);
});
