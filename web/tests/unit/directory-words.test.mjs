// Directory and Services: stars, price ranges, calendar days in any time zone, places and labels.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({ resolve: (spec, ctx, next) => next(spec.startsWith("@/") ? new URL(`../../${spec.slice(2)}.ts`, import.meta.url).href : spec, ctx) });
const { FIXES, dayText, labelOf, placeText, rateText, starsText } = await import("../../src/features/directory-services/domain/words.ts");

test("stars show one decimal and say review or reviews", () => {
  assert.equal(starsText(5, 1), "5.0 stars from 1 review");
  assert.equal(starsText(4.5, 2), "4.5 stars from 2 reviews");
  assert.equal(starsText("4.67", 12), "4.7 stars from 12 reviews");
  assert.equal(starsText(null, 3), null);
  assert.equal(starsText(4, 0), null);
});

test("price ranges read the way a person says them", () => {
  const unit = (key) => ({ horse: "per horse" })[key] ?? key;
  const rate = (price_cents, price_to_cents, u = null) => rateText({ price_cents, price_to_cents, unit: u }, unit);
  assert.equal(rate(5000, 8000, "horse"), "$50 to $80 per horse");
  assert.equal(rate(4550, null), "$45.50");
  assert.equal(rate(100000, 100050), "$1,000 to $1,000.50");
  assert.equal(rate(0, null), "Free");
  assert.equal(rate(0, 2500), "Free to $25");
});

test("a range that doesn't go up shows one price, and no first price shows nothing", () => {
  const rate = (price_cents, price_to_cents) => rateText({ price_cents, price_to_cents, unit: null }, String);
  assert.equal(rate(5000, 5000), "$50");
  assert.equal(rate(5000, 4000), "$50");
  assert.equal(rate(null, 8000), null);
});

test("a saved day is the same day in every time zone", (t) => {
  const was = process.env.TZ;
  t.after(() => { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; });
  for (const zone of ["UTC", "America/Denver", "America/Chicago", "Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
    process.env.TZ = zone;
    assert.equal(dayText("2026-12-31"), "Thu, Dec 31, 2026", zone);
    assert.equal(dayText("2027-01-01"), "Fri, Jan 1, 2027", zone);
    assert.equal(dayText("2026-03-08"), "Sun, Mar 8, 2026", zone); // clocks spring forward
    assert.equal(dayText("2026-11-01"), "Sun, Nov 1, 2026", zone); // clocks fall back
    assert.equal(dayText("2026-12-31T23:30:00-07:00"), "Thu, Dec 31, 2026", zone);
  }
});

test("no day, no words", () => {
  for (const empty of [null, undefined, ""]) assert.equal(dayText(empty), "");
});

test("a place leaves out what is missing", () => {
  assert.equal(placeText({ city: "Sampleton", state: "CO" }), "Sampleton, CO");
  assert.equal(placeText({ city: "", state: "CO" }), "CO");
  assert.equal(placeText({ city: "Sampleton", state: null }), "Sampleton");
  assert.equal(placeText({}), "");
});

test("a known key gets its label and an unknown one is still shown", () => {
  assert.equal(labelOf(FIXES, "closed"), "It's closed for good");
  assert.equal(labelOf(FIXES, "something_new"), "something_new");
});
