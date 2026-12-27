// The small rules behind Today and Reminders: repeats shown once, search words, the usual alert, what Done says, and one plan moved from any of its days.
import { test } from "node:test";
import assert from "node:assert/strict";
import { foldList, foldRepeats, isFolded } from "../../src/features/today-reminders/domain/missed.ts";
import { likeWords } from "../../src/features/today-reminders/domain/like-words.ts";
import { usualAlert } from "../../src/features/today-reminders/domain/usual-alert.ts";
import { doneWords } from "../../src/features/today-reminders/domain/done-words.ts";
import { splitTodayItems } from "../../src/features/today-reminders/domain/today-split.ts";
import { onSeriesStart } from "../../src/features/today-reminders/domain/when.ts";
import { callNames } from "../../src/features/today-reminders/domain/call-names.ts";
import { targetOf } from "../../src/features/today-reminders/domain/action-result.ts";
import { clockWords, parseAlertTimes, snoozeUntil } from "../../src/features/today-reminders/domain/alert-times.ts";
import { DAYSHEET_DEFAULTS } from "../../src/features/today-reminders/config/daysheet-defaults.ts";

const TODAY = "2026-12-26", ID = "11111111-1111-4111-8111-111111111111";
const on = (id, day, o = {}) => ({ id, on: day, endsOn: day, repeatRule: null, kind: "farrier", title: id, ...o });

test("a daily job shows once before today and once after, and one-time dates all show", () => {
  const daily = { repeatRule: "daily" };
  const list = foldList([on("feed", "2026-12-24", daily), on("feed", "2026-12-25", daily), on("feed", TODAY, daily), on("feed", "2026-12-27", daily), on("vet", "2026-12-25"), on("shoe", "2026-12-28")], TODAY);
  assert.deepEqual(list.map((o) => [o.id, o.on, o.missed]), [["feed", "2026-12-24", 2], ["vet", "2026-12-25", 1], ["feed", TODAY, undefined], ["shoe", "2026-12-28", undefined]]);
  assert.deepEqual(list.map(isFolded), [true, false, false, false]);
  assert.equal(foldRepeats([on("a", TODAY), on("a", "2026-12-27")]).length, 2);
});

test("a show that started yesterday and ends tomorrow is on today, not overdue", () => {
  const s = splitTodayItems([on("show", "2026-12-25", { endsOn: "2026-12-27" }), on("late", "2026-12-25"), on("soon", "2026-12-27"), on("mine", "2026-12-25", { kind: "personal" }), on("far", "2027-02-01")], TODAY);
  assert.deepEqual([s.dueToday, s.overdue, s.thisWeek, s.mine].map((l) => l.map((o) => o.id)), [["show"], ["late"], ["soon"], ["mine"]]);
  assert.equal(s.later.id, "far");
});

test("search words: spaces tidied, signs match any one letter, signs alone find nothing", () => {
  assert.deepEqual(["  vet   visit ", "100%", "a_b", "%%", "", "Smith, Jo"].map(likeWords), ["%vet visit%", "%100_%", "%a_b%", "", "", "%Smith_ Jo%"]);
});

test("the usual alert: asked for, still ahead, and never on chores, doses or repeating plans", () => {
  const now = Date.parse("2026-12-26T12:00:00Z");
  const one = (o) => usualAlert({ kind: "vet", repeats: false, allDay: false, startsAt: "2026-12-27T12:00:00Z", wanted: true, ...o }, DAYSHEET_DEFAULTS, now);
  assert.equal(one({}), DAYSHEET_DEFAULTS.defaultAlertMinutes);
  assert.equal(one({ allDay: true }), DAYSHEET_DEFAULTS.defaultAlertDayMinutes);
  assert.deepEqual([one({ wanted: false }), one({ kind: "chore" }), one({ kind: "medication" }), one({ repeats: true }), one({ startsAt: "2026-12-26T11:00:00Z" })], [null, null, null, null, null]);
  assert.equal(one({ kind: "reminder", repeats: true, startsAt: "2026-12-20T12:00:00Z" }), DAYSHEET_DEFAULTS.defaultAlertMinutes);
});

test("what Done says matches what was written", () => {
  const day = (d) => `<${d}>`;
  assert.equal(doneWords({}, day), "Done.");
  assert.equal(doneWords({ duplicate: true, record_ids: [ID] }, day), "Already marked done.");
  assert.equal(doneWords({ record_ids: [ID], next_event_id: ID, next_on: "2027-02-06" }, day), "Done. Logged on the horse's record. Next one is due <2027-02-06>.");
  assert.equal(doneWords({ record_ids: [ID, ID], rest_event_id: ID }, day), "Done. Logged for 2 horses. The other horses are still due.");
});

test("every date changed from its third day keeps the plan's first day, and the clock time across the time change", () => {
  const tz = "America/Chicago";
  const v = { startsAt: "2026-03-11T14:00:00.000Z", endsAt: "2026-03-11T15:00:00.000Z", allDay: false, date: "2026-03-11" };
  const r = onSeriesStart(v, "2026-03-10T13:00:00.000Z", "2026-03-03T14:00:00.000Z", tz);
  assert.deepEqual(r, { startsAt: "2026-03-04T15:00:00.000Z", endsAt: "2026-03-04T16:00:00.000Z" });
});

test("a tap has to name a real item and a real day", () => {
  const f = (o) => { const d = new FormData(); for (const [k, v] of Object.entries(o)) d.append(k, v); return d; };
  assert.deepEqual(targetOf(f({ id: ID })), { id: ID, at: null });
  assert.equal(targetOf(f({ id: ID, at: "2026-12-26T18:00:00Z" })).at, "2026-12-26T18:00:00Z");
  assert.deepEqual([targetOf(f({ id: "1" })), targetOf(f({ id: ID, at: "soon" })), targetOf(f({}))], [null, null, null]);
});

test("quiet hours: real times, two different ends, off unless ticked", () => {
  const f = (o) => { const d = new FormData(); for (const [k, v] of Object.entries({ quiet_from: "21:00", quiet_to: "06:00", morning_at: "06:00", ...o })) d.append(k, v); return d; };
  const r = parseAlertTimes(f({ morning_on: "1" }));
  assert.deepEqual(r.value, { quietOn: false, quietFrom: "21:00", quietTo: "06:00", morningOn: true, morningAt: "06:00", morningEmail: false });
  assert.match(parseAlertTimes(f({ quiet_to: "25:00" })).message, /Pick a time/);
  assert.match(parseAlertTimes(f({ quiet_to: "21:00" })).message, /different/);
  assert.deepEqual(["21:00", "00:05", "12:30"].map(clockWords), ["9:00 PM", "12:05 AM", "12:30 PM"]);
});

test("snooze: minutes from now, tomorrow or next week in the morning, nothing else", () => {
  const now = Date.parse("2026-12-26T12:00:00Z"), morning = (d) => `morning+${d}`;
  assert.deepEqual(["15", "tomorrow", "week", "-5", "0", "1.5", "x"].map((w) => snoozeUntil(w, now, morning)), ["2026-12-26T12:15:00.000Z", "morning+1", "morning+7", null, null, null, null]);
});

test("two horses with one barn name show which is which", () => {
  const names = callNames([{ id: "a", name: "First Of Two", barnName: "Sample" }, { id: "b", name: "Second Of Two", barnName: "sample " }, { id: "c", name: "On Its Own", barnName: null }]);
  assert.deepEqual([...names.values()], ["Sample (First Of Two)", "sample (Second Of Two)", "On Its Own"]);
});
