// Unit tests for the one Due soon list and how due dates roll forward.   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { bucketOf, categoryOf, rollNext, workedOutDue, fromCalendar, buildDueList, groupDue, snoozeTo, INTERVALS, SOURCES, intervalsOf, midSentence } from "../../src/features/today-reminders/domain/due-rules.ts";
import { dayShortFull } from "../../lib/care-dates.ts";
import { DAYSHEET_DEFAULTS, mergeDaysheetRules } from "../../src/features/today-reminders/config/daysheet-defaults.ts";

const T = "2026-12-16";
test("buckets: overdue, today, this week, later", () => {
  assert.equal(bucketOf("2026-12-15", T), "overdue");
  assert.equal(bucketOf("2026-12-16", T), "today");
  assert.equal(bucketOf("2026-12-23", T), "week");
  assert.equal(bucketOf("2026-12-24", T), "later");
});

test("category from area, kind and title", () => {
  assert.equal(categoryOf({ area: "farrier", kind: "due", title: "Trim due" }), "farrier");
  assert.equal(categoryOf({ area: "dental", kind: "due", title: "Dental exam due" }), "dental");
  assert.equal(categoryOf({ area: "travel", kind: "expires", title: "Coggins test expires" }), "coggins");
  assert.equal(categoryOf({ area: "vaccines", kind: "due", title: "Deworming due" }), "deworm");
  assert.equal(categoryOf({ area: "vaccines", kind: "due", title: "Vaccine due" }), "vaccine");
  assert.equal(categoryOf({ area: "health", kind: "medication", title: "Adequan 500 mg" }), "medicine");
  assert.equal(categoryOf({ area: "barn", kind: "chore", title: "Pick stalls" }), "chore");
  assert.equal(categoryOf({ area: "barn", kind: "service", title: "Truck service due", sourceKind: "equipment" }), "gear");
});

test("rolling the next due date", () => {
  assert.equal(rollNext("farrier", "2026-12-16"), "2027-02-10", "8 weeks");
  assert.equal(rollNext("dental", "2026-12-16"), "2027-12-16");
  assert.equal(rollNext("coggins", "2026-12-16"), "2027-12-16");
  assert.equal(rollNext("deworm", "2026-12-16"), "2027-06-16");
  assert.equal(rollNext("farrier", "2026-12-16", 42), "2027-01-27", "custom 6 weeks");
  assert.equal(rollNext("chore", "2026-12-16"), null);
  assert.equal(INTERVALS.farrier.weeks, 8); assert.equal(INTERVALS.farrier.softWeeks, 6);
  for (const s of SOURCES) assert.match(s.url, /^https:\/\//);
});

test("worked-out dates from the last record; farrier flags from 6 weeks", () => {
  const rec = (o) => ({ horseId: "h1", horseName: "Dash", category: "farrier", kind: "trim", on: "2026-11-01", nextDueOn: null, expiresOn: null, title: "Trim", ...o });
  const a = workedOutDue([rec({})], T, new Set());
  assert.equal(a.length, 1);
  assert.equal(a[0].dueOn, T, "6 weeks passed (Dec 13): shows today");
  const b = workedOutDue([rec({ on: "2026-12-10" })], T, new Set());
  assert.equal(b[0].dueOn, "2027-02-04");
  assert.equal(b[0].bucket, "later");
  const c = workedOutDue([rec({ on: "2026-09-01" })], T, new Set());
  assert.equal(c[0].bucket, "overdue");
  assert.equal(workedOutDue([rec({})], T, new Set(["h1:farrier"])).length, 0, "calendar already has it");
  const cog = workedOutDue([rec({ category: "coggins", kind: "coggins", on: "2026-01-20" })], T, new Set());
  assert.equal(cog[0].dueOn, "2027-01-20");
  const newest = workedOutDue([rec({ on: "2026-06-01" }), rec({ on: "2026-12-10" })], T, new Set());
  assert.equal(newest.length, 1);
  assert.equal(workedOutDue([rec({ category: "chore" })], T, new Set()).length, 0);
});

test("one list: calendar items first, worked-out only when not booked", () => {
  const names = new Map([["h1", "Dash"]]);
  const cal = [
    { id: "e1", animalId: "h1", area: "farrier", kind: "due", title: "Trim due", on: "2026-12-14", startsAt: "2026-12-14T06:00:00Z", occursAt: "2026-12-14T06:00:00Z", next: true },
    { id: "e2", animalId: "h1", area: "health", kind: "medication", title: "Adequan", on: "2026-12-16", startsAt: "2026-12-16T13:00:00Z", occursAt: "2026-12-16T13:00:00Z", next: true },
    { id: "e2", animalId: "h1", area: "health", kind: "medication", title: "Adequan", on: "2026-12-20", startsAt: "2026-12-20T13:00:00Z", occursAt: "2026-12-20T13:00:00Z", next: false },
  ];
  const last = [{ horseId: "h1", horseName: "Dash", category: "farrier", kind: "trim", on: "2026-10-01", nextDueOn: null, expiresOn: null, title: "Trim" },
    { horseId: "h1", horseName: "Dash", category: "dental", kind: "float", on: "2025-12-01", nextDueOn: null, expiresOn: null, title: "Float" }];
  const list = buildDueList(cal, last, names, T);
  assert.equal(list.length, 3, "2 calendar (only next of the medicine) + dental");
  assert.deepEqual(list.map((i) => i.category).sort(), ["dental", "farrier", "medicine"]);
  const groups = groupDue(list);
  assert.equal(groups[0].bucket, "overdue");
  assert.equal(groups[0].items[0].category, "dental", "oldest first");
  assert.equal(fromCalendar(cal, names, T).find((i) => i.category === "medicine").horseName, "Dash");
});

test("snooze days are 1 to 60", () => {
  assert.equal(snoozeTo(T, 1), "2026-12-17");
  assert.equal(snoozeTo(T, 7), "2026-12-23");
  assert.equal(snoozeTo(T, 0), "2026-12-17");
  assert.equal(snoozeTo(T, 500), "2027-02-14");
});

test("due-window and farrier overrides change buckets and roll dates", () => {
  const rules = mergeDaysheetRules([
    { key: "daysheet_due_week_days", value: 3 },
    { key: "daysheet_farrier_weeks", value: 10 },
    { key: "daysheet_farrier_soft_weeks", value: 4 },
    { key: "daysheet_snooze_max_days", value: 14 },
  ]);
  assert.equal(bucketOf("2026-12-20", T, rules.dueWeekDays), "later");
  assert.equal(rollNext("farrier", "2026-12-16", null, rules), "2027-02-24");
  assert.equal(intervalsOf(rules).farrier.weeks, 10);
  assert.equal(snoozeTo(T, 30, rules.snoozeMaxDays), "2026-12-30");
  const rec = { horseId: "h1", horseName: "Dash", category: "farrier", kind: "trim", on: "2026-11-01", nextDueOn: null, expiresOn: null, title: "Trim" };
  const flagged = workedOutDue([rec], T, new Set(), rules);
  assert.equal(flagged[0].dueOn, T, "soft window of 4 weeks has passed");
});

test("missing or out-of-bounds settings keep DaySheet defaults", () => {
  assert.deepEqual(mergeDaysheetRules([]), DAYSHEET_DEFAULTS);
  const bad = mergeDaysheetRules([{ key: "daysheet_due_week_days", value: 99 }, { key: "daysheet_horses_shown", value: "nope" }]);
  assert.equal(bad.dueWeekDays, DAYSHEET_DEFAULTS.dueWeekDays);
  assert.equal(bad.horsesShown, DAYSHEET_DEFAULTS.horsesShown);
});

test("worked-out lines read as plain words: real dates, and names keep their capitals", () => {
  const [r] = workedOutDue([{ horseId: "h1", horseName: "Dobe", category: "vaccine", kind: "vaccine", on: "2026-12-14", nextDueOn: null, expiresOn: null, title: "" }], T, new Set());
  assert.match(r.why, /^Last done Dec 14\. /);
  const [old] = workedOutDue([{ horseId: "h1", horseName: "Dobe", category: "dental", kind: "dental", on: "2025-11-02", nextDueOn: null, expiresOn: null, title: "" }], T, new Set());
  assert.match(old.why, /^Last done Nov 2, 2025\. /);
  assert.equal(midSentence(INTERVALS.farrier.words), "every 6 to 8 weeks (University of Minnesota Extension)");
  assert.equal(midSentence(INTERVALS.dental.words), "once a year (AAEP)");
  assert.equal(dayShortFull("2027-12-19", T), "Sun, Dec 19, 2027");
  assert.equal(dayShortFull("2026-12-20", T), "Sun, Dec 20");
});
