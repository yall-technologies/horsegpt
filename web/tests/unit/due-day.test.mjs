// An all-day date (a shot due, papers running out) is the same day for everyone who looks, whatever clock saved it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { eventDay } from "../../src/features/today-reminders/domain/event-day.ts";
import { zonedToUtc } from "../../lib/care-dates.ts";

const DUE = "2027-12-22";
const ZONES = ["UTC", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "Pacific/Honolulu", "Europe/Paris", "Australia/Sydney"];

test("a due date saved at midnight in one zone is the same day in every other", () => {
  for (const saved of ZONES) for (const viewer of ZONES)
    for (const time of ["00:00", null]) assert.equal(eventDay(zonedToUtc(DUE, time, saved), true, saved, viewer), DUE, `${saved} seen from ${viewer}`);
});

test("a date with a time still follows the viewer's own clock", () => {
  const at = zonedToUtc(DUE, "00:30", "America/New_York");
  assert.equal(eventDay(at, false, "America/New_York", "America/Chicago"), "2027-12-21");
  assert.equal(eventDay(at, false, "America/New_York", "America/New_York"), DUE);
});

test("a missing or unknown zone falls back to the viewer's", () => {
  for (const tz of [null, undefined, "", "Not/AZone"]) assert.equal(eventDay("2027-12-22T18:00:00Z", true, tz, "America/Chicago"), DUE);
});

test("no calendar loader reads an all-day date on the viewer's clock", () => {
  const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
  for (const p of ["src/features/today-reminders/data/calendar-read.ts", "src/features/today-reminders/data/reminders-data.ts",
    "src/features/today-reminders/components/reminders-page.tsx", "src/features/today-reminders/components/me-today.tsx", "app/(app)/barn/team/page.tsx"])
    assert.doesNotMatch(read(p), /ymdIn\([^)]*(occurs_at|occursAt|startsAt)/, p);
});
