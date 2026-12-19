// Lesson, stall and service booking helpers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseOpenTimes, dollarsToCents, priceText, lengthText, groupByDay, bookingIcs, bookingError } from "../../lib/booking-core.ts";

const form = (o) => ({ get: (k) => o[k] ?? null });

test("open times from day checkboxes + one start/end", () => {
  const r = parseOpenTimes(form({ day_1: "on", day_3: "on", start: "08:00", end: "12:30" }));
  assert.deepEqual(r, { ok: true, times: [{ dow: 1, start: "08:00", end: "12:30" }, { dow: 3, start: "08:00", end: "12:30" }] });
  assert.equal(parseOpenTimes(form({ start: "08:00", end: "09:00" })).ok, false);
  assert.equal(parseOpenTimes(form({ day_2: "on", start: "10:00", end: "09:00" })).ok, false);
  assert.equal(parseOpenTimes(form({ day_2: "on", start: "8am", end: "09:00" })).ok, false);
});

test("money and length text", () => {
  assert.equal(dollarsToCents("$60"), 6000);
  assert.equal(dollarsToCents("45.50"), 4550);
  assert.equal(dollarsToCents(""), null);
  assert.equal(dollarsToCents("abc"), "bad");
  assert.equal(priceText(6000), "$60");
  assert.equal(priceText(0), "Free");
  assert.equal(lengthText(90), "1 hr 30 min");
  assert.equal(lengthText(1440), "1 day");
  assert.equal(lengthText(45), "45 min");
});

test("slots group by local day", () => {
  const g = groupByDay([{ starts_at: "2026-12-17T15:00:00Z" }, { starts_at: "2026-12-17T16:00:00Z" }, { starts_at: "2026-12-18T06:30:00Z" }], "America/Denver");
  assert.deepEqual(g.map((d) => [d.day, d.slots.length]), [["2026-12-17", 3]]); // 06:30Z on the 18th is still the 17th in Denver
});

test("calendar file has the time, place and a 1-hour alarm", () => {
  const ics = bookingIcs({ id: "abc", title: "Lesson; barrels", place: "Marlow Ranch, Gillette", starts_at: "2026-12-17T15:00:00Z", ends_at: "2026-12-17T16:00:00Z" }, new Date("2026-12-16T00:00:00Z"));
  assert.match(ics, /DTSTART:20261217T150000Z/);
  assert.ok(ics.includes("SUMMARY:Lesson\\; barrels"));
  assert.ok(ics.includes("LOCATION:Marlow Ranch\\, Gillette"));
  assert.match(ics, /TRIGGER:-PT1H/);
});

test("database errors become plain words", () => {
  assert.match(bookingError("HG_TAKEN: x"), /took that time/);
  assert.match(bookingError("weird"), /didn't save/);
});

test("open hours in plain words", async () => {
  const { hoursText } = await import("../../lib/booking-core.ts");
  const all = [0, 1, 2, 3, 4, 5, 6].map((dow) => ({ dow, start: "08:00", end: "20:00" }));
  assert.equal(hoursText(all), "Every day 8 AM-8 PM");
  assert.equal(hoursText([{ dow: 1, start: "08:00", end: "12:30" }, { dow: 3, start: "08:00", end: "12:30" }, { dow: 6, start: "09:00", end: "13:00" }]), "Mon, Wed 8 AM-12:30 PM · Sat 9 AM-1 PM");
});

test("offer back into edit fields round-trips through parseOpenTimes", async () => {
  const { offerToFields } = await import("../../lib/booking-core.ts");
  const o = { id: "x", kind: "lesson", title: "Barrel lesson", place: null, details: null, minutes: 60, capacity: 1, price_cents: 4550,
    open_times: [{ dow: 1, start: "08:00", end: "12:00" }, { dow: 3, start: "08:00", end: "12:00" }], tz: "America/Denver", active: false };
  const { fields, sameHours } = offerToFields(o);
  assert.equal(sameHours, true);
  assert.equal(fields.price, "45.5");
  assert.equal(fields.active, "off");
  assert.deepEqual(parseOpenTimes(form(fields)), { ok: true, times: o.open_times });
  const mixed = offerToFields({ ...o, open_times: [{ dow: 2, start: "09:00", end: "10:00" }, { dow: 5, start: "13:00", end: "18:00" }] });
  assert.equal(mixed.sameHours, false);
  assert.deepEqual(parseOpenTimes(form(mixed.fields)).times, [{ dow: 2, start: "09:00", end: "10:00" }, { dow: 5, start: "13:00", end: "18:00" }]);
});
