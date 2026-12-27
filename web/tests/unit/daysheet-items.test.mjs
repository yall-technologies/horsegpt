// Calendar items: the add and change form, repeat and alert words, the same clock time on another day, and missed days folded into one row.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseItemForm, savePayload } from "../../src/features/today-reminders/domain/item-form.ts";
import { planWords, NO_REPEAT, choiceOf } from "../../src/features/today-reminders/domain/repeat-plan.ts";
import { alertChoices, alertWords, waitWords } from "../../src/features/today-reminders/domain/alert-choices.ts";
import { clockIn, firstOn, lastDay, sameTimeOn } from "../../src/features/today-reminders/domain/when.ts";
import { foldMissed } from "../../src/features/today-reminders/domain/missed.ts";
import { mergeDaysheetRules } from "../../src/features/today-reminders/config/daysheet-defaults.ts";
import { intervalsOf, rollNext } from "../../src/features/today-reminders/domain/due-rules.ts";

const TZ = "America/Chicago";
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries({ title: "Farrier visit", date: "2026-12-28", area: "farrier", ...o })) for (const x of [v].flat()) f.append(k, x); return f; };
const good = (o) => { const r = parseItemForm(form(o), TZ); assert.equal(r.ok, true, r.message); return r.value; };
const bad = (o, words) => { const r = parseItemForm(form(o), TZ); assert.equal(r.ok, false); assert.match(r.message, words); };

test("a plain date with no time is all day, once, with no alert", () => {
  const v = good({});
  assert.deepEqual([v.allDay, v.startsAt, v.endsAt, v.repeat, v.alerts.minutes, v.visibility], [true, "2026-12-28T18:00:00.000Z", null, NO_REPEAT, [], "shared"]);
});

test("time, end, several horses, a job for someone, alerts by app and email", () => {
  const v = good({ time: "09:30", end_time: "11:00", horse: [A, B, A, "nope"], barn: A, person: [B], alert: ["60", "1440", "60"], channel: ["app", "email"], until_done: "1", alert_people: "1" });
  assert.deepEqual([v.startsAt, v.endsAt, v.allDay], ["2026-12-28T15:30:00.000Z", "2026-12-28T17:00:00.000Z", false]);
  assert.deepEqual([v.horses, v.barnId, v.people], [[A, B], A, [B]]);
  assert.deepEqual(v.alerts, { minutes: [60, 1440], channels: ["app", "email"], untilDone: true, people: true });
  assert.equal(good({ horse: [A], barn: B }).barnId, null, "the horse decides who sees it");
  assert.deepEqual([good({ who: "private", barn: B, person: [A] }).barnId, good({ who: "private", person: [A] }).people], [null, []], "just me stays just me");
});

test("a weekly plan starts on the first of its days", () => {
  // Dec 28, 2026 is a Monday.
  const v = good({ repeat: "weekly", every: "2", byday: ["4", "3"], ends: "until", until: "2027-03-01" });
  assert.equal(v.date, "2026-12-30");
  assert.equal(planWords(v.repeat, "2026-12-26"), "Every 2 weeks on Wed and Thu, until Mar 1, 2027");
  assert.deepEqual(savePayload(v, TZ).repeat_byday, [3, 4]);
});

test("after it's done, and a set number of times", () => {
  const v = good({ repeat: "after_done", every: "42" });
  assert.deepEqual([v.repeat.freq, v.repeat.afterDoneDays, choiceOf(v.repeat)], ["none", 42, "after_done"]);
  assert.equal(planWords(v.repeat), "Again 42 days after it's done");
  assert.equal(planWords(good({ repeat: "daily", ends: "count", count: "10" }).repeat), "Every day, 10 times");
  assert.equal(planWords(NO_REPEAT), null);
});

test("what doesn't add up is refused in plain words", () => {
  bad({ title: " " }, /Say what it is/);
  bad({ date: "2026-02-30" }, /Pick a day/);
  bad({ time: "09:00", end_time: "08:00" }, /can't end before/);
  bad({ end_time: "08:00" }, /when it starts/);
  bad({ end_date: "2026-12-27" }, /can't end before/);
  bad({ repeat: "daily", every: "0" }, /whole number/);
  bad({ repeat: "daily", ends: "until", until: "2026-12-01" }, /last day/);
  bad({ repeat: "daily", ends: "count" }, /how many times/);
  bad({ repeat: "hourly", every: "12" }, /start time/);
  bad({ alert: ["60"] }, /how to alert you/);
  bad({ alert: ["1", "2", "3", "4", "5", "6"], channel: ["app"] }, /up to 5/);
  bad({ area: "spaceship" }, /Pick an area/);
});

test("the same clock time on another day holds across a clock change, and late evening doesn't slip a day", () => {
  const evening = "2026-10-31T02:30:00.000Z"; // Oct 30, 9:30 PM in Chicago
  assert.equal(clockIn(evening, TZ), "21:30");
  assert.equal(sameTimeOn(evening, "2026-11-02", TZ, false), "2026-11-03T03:30:00.000Z");
  assert.equal(sameTimeOn(evening, "2026-11-02", TZ, true), "2026-11-02T18:00:00.000Z");
  assert.equal(firstOn("2026-12-28", []), "2026-12-28");
  assert.deepEqual([lastDay("2026-12-28T18:00:00Z", null, TZ), lastDay("2026-12-28T18:00:00Z", "2026-12-30T18:00:00Z", TZ)], ["2026-12-28", "2026-12-30"]);
  assert.equal(lastDay("2026-12-28T18:00:00Z", "2026-12-29T06:00:00Z", TZ), "2026-12-28", "ends at midnight");
});

test("alert words, and a time already set stays in the list", () => {
  assert.deepEqual([alertWords(0, true), alertWords(0, false), alertWords(1440, true), alertWords(10080, false), alertWords(120, false), alertWords(45, false)],
    ["That morning", "At the time", "The day before", "A week before", "2 hours before", "45 minutes before"]);
  assert.ok(alertChoices(true, [90]).some((c) => c.minutes === 90));
  assert.deepEqual([waitWords(15), waitWords(60), waitWords(180)], ["15 minutes", "1 hour", "3 hours"]);
});

test("missed days of one repeating item fold into one row; one-time dates stay apart", () => {
  const rows = [{ id: "a", on: "1", repeatRule: "FREQ=DAILY" }, { id: "b", on: "1", repeatRule: null }, { id: "a", on: "2", repeatRule: "FREQ=DAILY" }, { id: "a", on: "3", repeatRule: "FREQ=DAILY" }];
  assert.deepEqual(foldMissed(rows).map((r) => [r.id, r.on, r.missed]), [["a", "1", 3], ["b", "1", 1]]);
});

test("Admin's lists and gaps: read when they make sense, the usual when they don't", () => {
  const r = mergeDaysheetRules([{ key: "daysheet_snooze_minutes", value: "120, 5, 5, no, -3" }, { key: "daysheet_snooze_days", value: "soon" }, { key: "daysheet_dental_months", value: 6 }]);
  assert.deepEqual([r.snoozeMinutes, r.snoozeDays, r.dentalMonths], [[5, 120], [1, 3, 7, 14, 30], 6]);
  assert.equal(rollNext("dental", "2026-01-10", null, r), "2026-07-10");
  assert.equal(intervalsOf(r).dental.words, "Every 6 months");
});
