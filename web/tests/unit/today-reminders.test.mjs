// DaySheet mini-app: manifest, doors, reminder parsers, Today grouping, calendar query edges.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STORE } from "../../src/features/catalog.ts";
import { parseDismiss, parseSetReminder, parseMarkDone, parseSnooze, parseOwnReminder } from "../../src/features/today-reminders/domain/reminder-parse.ts";
import { byDayThenTime } from "../../src/features/today-reminders/domain/when.ts";
import { splitTodayItems } from "../../src/features/today-reminders/domain/today-split.ts";
import { parseCalendarView, parseCalendarDay, parseHorseFilter, calendarRange, calendarStep, calendarQuery } from "../../src/features/today-reminders/domain/calendar-params.ts";
import { reminderLeadMinutes, mergeDaysheetRules } from "../../src/features/today-reminders/config/daysheet-defaults.ts";

const root = new URL("../../src/features/today-reminders/", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");

test("manifest is rebuilt DaySheet with real owns, reads and routes", () => {
  const text = read("manifest.ts");
  assert.match(text, /id: "today-reminders"/);
  assert.match(text, /status: "rebuilt"/);
  assert.equal(STORE["today-reminders"].storeName, "Today");
  assert.equal(STORE.daysheet.storeName, "DaySheet");
  for (const name of ["calendar_events", "calendar_range", "event_reminders", "svc_reminder_emails", "svc_reminder_email_result"]) {
    assert.match(text, new RegExp(`"${name}"`));
  }
  assert.match(text, /"system_settings"/);
  for (const route of ["/api/cron/reminders", "/calendar", "/reminders", "/today"]) {
    assert.match(text, new RegExp(`"${route}"`));
  }
});

test("doors: index stays phone-safe and server.ts is the server door", () => {
  const index = read("index.ts");
  const server = read("server.ts");
  assert.match(index, /export \{ manifest \}/);
  assert.match(index, /domain\/due-rules/);
  assert.doesNotMatch(index, /server-only/);
  assert.doesNotMatch(index, /today-page/);
  assert.match(server, /import "server-only"/);
  assert.match(server, /TodayPage/);
  assert.match(server, /RemindersPage/);
  assert.match(server, /CalendarPage/);
  assert.match(server, /remindersCronGet/);
  assert.match(readFileSync(new URL("../../app/(app)/today/page.tsx", import.meta.url), "utf8"), /@features\/today-reminders\/server/);
  assert.match(readFileSync(new URL("../../app/(app)/reminders/page.tsx", import.meta.url), "utf8"), /RemindersPage/);
  assert.match(readFileSync(new URL("../../app/(app)/calendar/page.tsx", import.meta.url), "utf8"), /CalendarPage/);
});

test("reminder lead times follow defaults and overrides", () => {
  assert.deepEqual(reminderLeadMinutes("hour"), [60]);
  assert.deepEqual(reminderLeadMinutes("both"), [10080, 1440]);
  assert.deepEqual(reminderLeadMinutes(""), []);
  assert.equal(reminderLeadMinutes("soon"), null);
  const rules = mergeDaysheetRules([{ key: "daysheet_reminder_hour_min", value: 30 }]);
  assert.deepEqual(reminderLeadMinutes("hour", rules), [30]);
});

test("reminder actions reject bad ids and accept complete ones", () => {
  assert.equal(parseDismiss("nope").ok, false);
  assert.equal(parseSetReminder({ event: "not-a-uuid", when: "day", channel: "app" }).ok, false);
  assert.equal(parseSetReminder({ event: "11111111-1111-1111-1111-111111111111", when: "later", channel: "app" }).ok, false);
  const stop = parseSetReminder({ event: "11111111-1111-1111-1111-111111111111", when: "none", channel: "email" });
  assert.deepEqual(stop.ok && [stop.value.minutes, stop.value.channel], [[], "email"]);
  const set = parseSetReminder({ event: "11111111-1111-1111-1111-111111111111", when: "week", channel: "email" });
  assert.equal(set.ok, true);
  if (set.ok) { assert.deepEqual(set.value.minutes, [10080]); assert.equal(set.value.channel, "email"); }
  assert.equal(parseMarkDone({ category: "spaceship", event: "", occurs: "", horse: "", date: "2026-12-16", days: "", title: "", product: "", note: "", today: "2026-12-16" }).ok, false);
  const done = parseMarkDone({ category: "farrier", event: "", occurs: "", horse: "11111111-1111-1111-1111-111111111111", date: "2026-12-16", days: "42", title: "Trim", product: "", note: "", today: "2026-12-16" });
  assert.equal(done.ok, true);
  if (done.ok) assert.equal(done.value.customDays, 42);
  const snooze = parseSnooze({ category: "dental", event: "", horse: "", occurs: "", starts: "", days: "3", title: "Float", allDay: true, today: "2026-12-16" });
  assert.equal(snooze.ok, true);
  if (snooze.ok) assert.equal(snooze.value.toYmd, "2026-12-19");
  assert.equal(parseOwnReminder({ title: "", date: "2026-12-16", time: "", about: "me", notes: "", when: "day", channel: "app", today: "2026-12-16" }).ok, false);
  const own = parseOwnReminder({ title: "Call the vet", date: "2026-12-18", time: "09:30", about: "me", notes: "", when: "hour", channel: "app", today: "2026-12-16" });
  assert.equal(own.ok, true);
  if (own.ok) { assert.equal(own.value.horseId, null); assert.deepEqual(own.value.minutes, [60]); }
  const allDayHour = parseOwnReminder({ title: "Pack", date: "2026-12-18", time: "", about: "me", notes: "", when: "hour", channel: "app", today: "2026-12-16" });
  assert.equal(allDayHour.ok, true);
  if (allDayHour.ok) assert.deepEqual(allDayHour.value.minutes, []);
});

test("Today splits personal reminders from barn overdue, today and this week", () => {
  const items = [
    { kind: "personal", on: "2026-12-16", title: "Call" },
    { kind: "due", on: "2026-12-14", title: "Trim" },
    { kind: "due", on: "2026-12-16", title: "Vaccine" },
    { kind: "chore", on: "2026-12-20", title: "Sweep" },
    { kind: "due", on: "2026-12-30", title: "Dental" },
  ];
  const split = splitTodayItems(items, "2026-12-16");
  assert.equal(split.mine.length, 1);
  assert.equal(split.overdue[0].title, "Trim");
  assert.equal(split.dueToday[0].title, "Vaccine");
  assert.equal(split.thisWeek[0].title, "Sweep");
  assert.equal(split.later?.title, "Dental");
  const tight = splitTodayItems(items, "2026-12-16", 3);
  assert.equal(tight.thisWeek.length, 0);
  assert.equal(tight.later?.title, "Sweep");
});

test("calendar query parsing falls back and keeps filters in the href", () => {
  assert.equal(parseCalendarView("week"), "week");
  assert.equal(parseCalendarView("nope"), "month");
  assert.equal(parseCalendarDay("2026-02-30", "2026-12-16"), "2026-12-16");
  assert.equal(parseCalendarDay("2026-12-20", "2026-12-16"), "2026-12-20");
  const known = new Set(["h1", "h2"]);
  assert.deepEqual(parseHorseFilter(["h1", "missing"], known), ["h1"]);
  const month = calendarRange("month", "2026-12-16");
  assert.equal(month.weekStart <= "2026-12-16", true);
  assert.equal(calendarStep("week", "2026-12-16", 1), "2026-12-23");
  assert.equal(calendarStep("month", "2026-12-16", -1), "2026-11-01");
  assert.match(calendarQuery("list", "2026-12-16", ["h1"], ["farrier"], { add: "1" }), /view=list/);
  assert.match(calendarQuery("list", "2026-12-16", ["h1"], ["farrier"], { add: "1" }), /horse=h1/);
});

test("a day's list runs in the member's order: all-day first, then morning before late night, though UTC has already turned the page", () => {
  const item = (id, startsAt, allDay = false, on = "2026-12-28") => ({ id, on, allDay, startsAt });
  const late = item("11:43 PM", "2026-12-29T05:43:07+00:00"), early = item("7:00 AM", "2026-12-28T13:00:00+00:00");
  const day = item("all day", "2026-12-28T18:00:00+00:00", true), before = item("day before", "2026-12-28T04:00:00+00:00", false, "2026-12-27");
  assert.deepEqual([late, early, day, before].sort(byDayThenTime).map((i) => i.id), ["day before", "all day", "7:00 AM", "11:43 PM"]);
});
