// Money reports: the mileage rate of a trip's own day, trips in words, report dates, own and owe.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRates, rateOn } from "../../src/features/money/domain/mileage-rates.ts";
import { mileageCents, mileageNotes, parseMileage } from "../../src/features/money/domain/mileage.ts";
import { rangeOf } from "../../src/features/money/domain/range.ts";
import { netWorth, sideOf } from "../../src/features/money/domain/assets.ts";
import { pickedParts } from "../../src/features/money/domain/packet-parts.ts";

const RATES = parseRates("2024-01-01=67; 2025-01-01=70; 2026-01-01=72.5; 2026-07-01=76");

test("the IRS rate changes on July 1, 2026", () => {
  assert.equal(rateOn(RATES, "2026-06-30"), 72.5);
  assert.equal(rateOn(RATES, "2026-07-01"), 76);
  assert.equal(rateOn(RATES, "2025-12-31"), 70);
  assert.equal(rateOn(RATES, "2023-12-31"), null);
});

test("a trip is saved in words and read back", () => {
  assert.equal(mileageCents(120, 72.5), 8700);
  assert.equal(mileageCents(120, 76), 9120);
  const notes = mileageNotes({ miles: 120, rateCents: 76, route: "Barn to show" });
  assert.equal(notes, "Mileage: 120 mi at 76 cents a mile: Barn to show");
  assert.deepEqual(parseMileage(notes), { miles: 120, rateCents: 76, route: "Barn to show" });
  assert.equal(parseMileage("Hay"), null);
});

test("report dates come from the address", () => {
  const today = "2026-12-26";
  assert.deepEqual(rangeOf({}, today), { key: "year", from: "2026-01-01", to: today });
  assert.deepEqual(rangeOf({ range: "month" }, today), { key: "month", from: "2026-12-01", to: today });
  assert.deepEqual(rangeOf({ range: "last-year" }, today), { key: "last-year", from: "2025-01-01", to: "2025-12-31" });
  assert.deepEqual(rangeOf({ range: "90" }, today), { key: "90", from: "2026-09-28", to: today });
  assert.deepEqual(rangeOf({ range: "own", from: "2026-03-09", to: "2026-03-01" }, today), { key: "own", from: "2026-03-01", to: "2026-03-09" });
  assert.equal(rangeOf({ range: "own", from: "soon" }, today).key, "year");
});

test("what you own less what you owe", () => {
  assert.equal(sideOf("horse"), "own");
  assert.equal(sideOf("loan"), "owe");
  assert.deepEqual(netWorth([{ side: "own", cents: 500 }, { side: "owe", cents: 800 }]), { own: 500, owe: 800, difference: -300 });
});

test("a lender packet has everything until the member picks", () => {
  assert.equal(pickedParts(undefined, undefined).size, 3);
  assert.deepEqual([...pickedParts("1", "year")], ["year"]);
  assert.equal(pickedParts("1", undefined).size, 0);
});
