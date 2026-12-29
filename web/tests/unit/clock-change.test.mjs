// A typed time on the morning the clocks change is saved as the time that was typed (zonedToUtc in lib/care-dates.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, zonedToUtc } from "../../lib/care-dates.ts";

const clocks = new Map();
/** What the clock on the wall shows in a zone at a saved moment: "2027-03-14 07:00". */
function wall(iso, tz) {
  if (!clocks.has(tz)) clocks.set(tz, new Intl.DateTimeFormat("sv-SE", { timeZone: tz, dateStyle: "short", timeStyle: "short" }));
  return clocks.get(tz).format(new Date(iso));
}
const HALF_HOURS = Array.from({ length: 48 }, (_, i) => `${String(i >> 1).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

// zone, the day clocks go forward, the times skipped that day, the day they go back
const ZONES = [
  ["America/New_York", "2027-03-14", ["02:00", "02:30"], "2027-11-07"],
  ["America/Chicago", "2027-03-14", ["02:00", "02:30"], "2027-11-07"],
  ["America/Denver", "2027-03-14", ["02:00", "02:30"], "2027-11-07"],
  ["America/Los_Angeles", "2027-03-14", ["02:00", "02:30"], "2027-11-07"],
  ["Europe/London", "2027-03-28", ["01:00", "01:30"], "2027-10-31"],
  ["Australia/Sydney", "2027-10-03", ["02:00", "02:30"], "2027-04-04"],
  ["Australia/Lord_Howe", "2027-10-03", ["02:00"], "2027-04-04"], // a half-hour change
  ["America/Phoenix", null, [], null],
  ["Asia/Kolkata", null, [], null],
];

test("every typed time is saved as typed, the day before, of and after a clock change", () => {
  for (const [tz, forward, skipped, back] of ZONES) {
    for (const day of [forward ?? "2027-03-14", back ?? "2027-11-07"]) {
      for (const d of [addDays(day, -1), day, addDays(day, 1)]) for (const hm of HALF_HOURS) {
        if (d === forward && skipped.includes(hm)) continue;
        assert.equal(wall(zonedToUtc(d, hm, tz), tz), `${d} ${hm}`, `${tz} ${d} ${hm}`);
      }
    }
  }
});

test("the reported cases: 7:00 AM in Denver on both mornings", () => {
  assert.equal(zonedToUtc("2027-03-14", "07:00", "America/Denver"), "2027-03-14T13:00:00.000Z");
  assert.equal(zonedToUtc("2027-11-07", "07:00", "America/Denver"), "2027-11-07T14:00:00.000Z");
});

test("a time the clocks skip is saved as the same time after the jump", () => {
  assert.equal(wall(zonedToUtc("2027-03-14", "02:30", "America/Denver"), "America/Denver"), "2027-03-14 03:30");
  assert.equal(wall(zonedToUtc("2027-03-28", "01:15", "Europe/London"), "Europe/London"), "2027-03-28 02:15");
  assert.equal(wall(zonedToUtc("2027-10-03", "02:15", "Australia/Lord_Howe"), "Australia/Lord_Howe"), "2027-10-03 02:45");
});

test("a time that comes twice is the first one, and the second only when asked", () => {
  assert.equal(zonedToUtc("2027-11-07", "01:30", "America/Denver"), "2027-11-07T07:30:00.000Z");
  assert.equal(zonedToUtc("2027-11-07", "01:30", "America/Denver", "second"), "2027-11-07T08:30:00.000Z");
  assert.equal(zonedToUtc("2027-04-04", "02:30", "Australia/Sydney"), "2027-04-03T15:30:00.000Z");
  assert.equal(zonedToUtc("2027-04-04", "02:30", "Australia/Sydney", "second"), "2027-04-03T16:30:00.000Z");
});

test("asking for the second changes nothing for a time that comes once or is skipped", () => {
  for (const [d, hm] of [["2027-06-01", "01:30"], ["2027-11-07", "03:00"], ["2027-11-07", "00:59"], ["2027-03-14", "02:30"], ["2027-03-14", "07:00"]]) {
    assert.equal(zonedToUtc(d, hm, "America/Denver", "second"), zonedToUtc(d, hm, "America/Denver"));
  }
});

test("no time given still means noon that day", () => {
  assert.equal(wall(zonedToUtc("2027-03-14", null, "America/Los_Angeles"), "America/Los_Angeles"), "2027-03-14 12:00");
});
