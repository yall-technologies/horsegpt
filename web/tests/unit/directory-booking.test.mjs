// Directory and Services: moving a booking at the cut-off, the rule sentences, and the "later days" link.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canMove, dayOrNone, laterDay, ruleLines } from "../../src/features/directory-services/domain/booking.ts";

const HOUR = 3_600_000;
const at = (iso) => Date.parse(iso);
const booking = (starts_at, status = "confirmed") => ({ starts_at, status });

test("a booking can move only while more than the cancel time is left", () => {
  const b = booking("2026-06-10T15:00:00Z");
  const cutoff = at("2026-06-09T15:00:00Z"); // 24 hours before
  assert.equal(canMove(b, 24, cutoff - 1), true);
  assert.equal(canMove(b, 24, cutoff), false); // the database also refuses at exactly the cut-off
  assert.equal(canMove(b, 24, cutoff + 1), false);
});

test("with no cancel time it can move right up to the start, never after", () => {
  const b = booking("2026-06-10T15:00:00Z", "requested");
  const start = at(b.starts_at);
  assert.equal(canMove(b, 0, start - 1), true);
  assert.equal(canMove(b, 0, start), false);
  assert.equal(canMove(b, 0, start + HOUR), false);
});

test("closed or unknown bookings never move, and a broken start time doesn't open the button", () => {
  const early = at("2026-01-01T00:00:00Z");
  for (const status of ["declined", "cancelled", "done", ""]) assert.equal(canMove(booking("2026-06-10T15:00:00Z", status), 0, early), false, status);
  assert.equal(canMove(booking("soon"), 0, early), false);
  assert.equal(canMove(booking(""), 0, early), false);
});

test("the cut-off is counted in real hours across a daylight saving change", () => {
  // Denver springs forward on 2026-03-08: 9:00 that morning is only 24 real hours after 8:00 the day before.
  const spring = booking("2026-03-08T09:00:00-06:00");
  assert.equal(canMove(spring, 24, at("2026-03-07T07:59:59-07:00")), true);
  assert.equal(canMove(spring, 24, at("2026-03-07T08:00:00-07:00")), false);
  // Chicago falls back on 2026-11-01: 9:00 that morning is 24 real hours after 10:00 the day before.
  const fall = booking("2026-11-01T09:00:00-06:00");
  assert.equal(canMove(fall, 24, at("2026-10-31T09:59:59-05:00")), true);
  assert.equal(canMove(fall, 24, at("2026-10-31T10:00:00-05:00")), false);
});

test("rules say how booking works and leave out limits that are off", () => {
  assert.deepEqual(ruleLines({ yes_at_once: true, notice_hours: 0, cancel_hours: 0 }), ["Booked as soon as you pick a time."]);
  assert.deepEqual(ruleLines({ yes_at_once: false, notice_hours: 12, cancel_hours: 24 }), [
    "They say yes or no to each request.",
    "Book at least 12 hours ahead.",
    "Cancel or move it at least 24 hours before. After that it counts as late.",
  ]);
});

test("one hour is written as 1 hour, not 1 hours", () => {
  const [, ahead, cancel] = ruleLines({ yes_at_once: true, notice_hours: 1, cancel_hours: 1 });
  assert.equal(ahead, "Book at least 1 hour ahead.");
  assert.equal(cancel, "Cancel or move it at least 1 hour before. After that it counts as late.");
});

test("a day in the address bar is kept only in the year-month-day form", () => {
  assert.equal(dayOrNone("2026-12-31"), "2026-12-31");
  assert.equal(dayOrNone("2028-02-29"), "2028-02-29");
  for (const bad of [undefined, "", "tomorrow", "2026-1-5", "12/31/2026", "2026-12-31T10:00", "2026-13-01", "2026-12-32", " 2026-12-31"]) assert.equal(dayOrNone(bad), undefined, String(bad));
});

test("a day that isn't on the calendar is not a day", () => {
  for (const bad of ["2026-02-29", "2026-02-30", "2026-04-31"]) assert.equal(dayOrNone(bad), undefined, bad);
});

test("later days stop where the pro stops taking bookings", () => {
  const now = at("2026-06-01T00:00:00Z");
  assert.equal(laterDay(undefined, 14, 15, now), "2026-06-15");
  assert.equal(laterDay(undefined, 14, 14, now), null);
  assert.equal(laterDay(undefined, 14, 13, now), null);
  assert.equal(laterDay("2026-06-15", 14, 60, now), "2026-06-29");
  assert.equal(laterDay("2026-07-18", 14, 60, now), null);
});

test("later days step over month, year and daylight saving changes without losing a day", () => {
  assert.equal(laterDay("2026-03-01", 14, 90, at("2026-03-01T12:00:00Z")), "2026-03-15");
  assert.equal(laterDay("2026-10-25", 14, 90, at("2026-10-25T12:00:00Z")), "2026-11-08");
  assert.equal(laterDay("2026-12-25", 14, 90, at("2026-12-25T12:00:00Z")), "2027-01-08");
});
