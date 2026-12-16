// Unit tests for stock math: days left, use from feed plans, shopping list, cost, expiry, deliveries, counts, and taking doses out.   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { convert, sameProduct, useFromFeedPlans, effectiveUse, daysLeft, runOutOn, needsReorder, reorderPoint, shoppingList, shoppingText, costPerMonth,
  receive, expiryState, addCount, useFromCounts, packNotes, unpackNotes, stockTake, stockForDrug } from "../../lib/inventory-math.ts";

test("days left and reorder point", () => {
  assert.equal(daysLeft(30, 4), 7.5);
  assert.equal(daysLeft(30, 0), null);
  assert.equal(daysLeft(30, null), null);
  assert.equal(runOutOn("2026-12-16", 7.5), "2026-12-23");
  assert.equal(reorderPoint(4, 7), 28);
  assert.equal(needsReorder(28, 4, 7), true);
  assert.equal(needsReorder(29, 4, 7), false);
  assert.equal(needsReorder(0, null, 7), true);
  assert.equal(needsReorder(5, null, 7), false);
});

test("units convert only when they plainly can", () => {
  assert.equal(convert(2, "lb", "lb"), 2);
  assert.equal(Math.round(convert(1, "kg", "lb") * 1000) / 1000, 2.205);
  assert.equal(convert(1, "scoop", "lb"), null);
  assert.equal(convert(500, "ml", "l"), 0.5);
  assert.equal(convert(3, "Bales", "bale"), 3);
});

test("a feed line belongs to a stock item", () => {
  assert.equal(sameProduct("Coastal hay", "Coastal Bermuda hay"), true);
  assert.equal(sameProduct("Alfalfa", "Coastal hay"), false);
  assert.equal(sameProduct("Senior feed", "senior feed"), true);
  assert.equal(sameProduct("", "x"), false);
});

test("use per day from feed plans: two horses, two feedings, a unit in kg", () => {
  const plans = [
    { items: [{ product: "Senior feed", amount: 2, unit: "lb" }, { product: "Coastal hay", amount: 10, unit: "lb" }] },
    { items: [{ product: "Senior feed", amount: 2, unit: "lb" }] },
    { items: [{ product: "Senior feed", amount: 1, unit: "kg" }] },
    { items: [{ product: "Senior feed", amount: 1, unit: "scoop" }] },
  ];
  const r = useFromFeedPlans({ name: "Senior feed", unit: "lb" }, plans);
  assert.equal(r.lines, 3); assert.equal(r.skipped, 1); assert.equal(r.perDay, 6.205);
  assert.equal(useFromFeedPlans({ name: "Coastal hay", unit: "lb" }, plans).perDay, 10);
});

test("effective use: manual plus feed plans when switched on", () => {
  assert.equal(effectiveUse(3, 6, true), 9);
  assert.equal(effectiveUse(3, 6, false), 3);
  assert.equal(effectiveUse(null, null, true), null);
  assert.equal(effectiveUse(0, 4, true), 4);
});

test("shopping list: buy back up to 30 days, in packs", () => {
  const items = [
    { id: "a", name: "Senior feed", unit: "lb", onHand: 20, perDay: 6, reorderDays: 7, packSize: 50, price: 0.5, vendor: "Tractor Supply" },
    { id: "b", name: "Shavings", unit: "bags", onHand: 100, perDay: 1, reorderDays: 7, packSize: null, price: 6, vendor: null },
    { id: "c", name: "Fly spray", unit: "bottle", onHand: 0, perDay: null, reorderDays: 7, packSize: null, price: 12, vendor: null },
  ];
  const l = shoppingList(items, 30);
  assert.equal(l.length, 2);
  const a = l.find((x) => x.id === "a");
  assert.equal(a.packs, 4); assert.equal(a.buy, 200); assert.equal(a.cost, 100); assert.equal(a.why, "3.3 days left");
  const c = l.find((x) => x.id === "c");
  assert.equal(c.buy, 1); assert.equal(c.why, "Out");
  assert.match(shoppingText(l), /Total about \$112\.00/);
});

test("cost per month, delivery, expiry", () => {
  assert.equal(costPerMonth(0.5, 6), 90);
  assert.equal(costPerMonth(null, 6), null);
  assert.equal(receive(10, 25), 35);
  assert.equal(receive(10, -5), 10);
  assert.deepEqual(expiryState("2026-12-10", "2026-12-16"), { state: "expired", days: -6 });
  assert.equal(expiryState("2027-01-10", "2026-12-16").state, "soon");
  assert.equal(expiryState("2027-06-10", "2026-12-16").state, "ok");
  assert.equal(expiryState(null, "2026-12-16").state, "none");
});

test("count history keeps the last 8 and reads use from counts, ignoring deliveries", () => {
  let c = [];
  for (const [d, q] of [["2026-12-01", 100], ["2026-12-06", 70], ["2026-12-11", 120], ["2026-12-16", 90]]) c = addCount(c, d, q);
  assert.equal(useFromCounts(c), 6, "30 used over 5 days, then 30 over 5 days; the delivery gap is skipped");
  assert.equal(useFromCounts([["2026-12-01", 5]]), null);
  assert.equal(addCount(addCount([], "2026-12-01", 5), "2026-12-01", 4).length, 1);
  let many = []; for (let i = 1; i <= 12; i++) many = addCount(many, `2026-11-${String(i).padStart(2, "0")}`, i);
  assert.equal(many.length, 8);
});

test("extras live in the notes box and come back", () => {
  const p = packNotes("Keep dry", { price: 0.5, lot: "L123", exp: "2027-03-01", feed: true, pack: 50, vendor: "Feed store", counts: [["2026-12-01", 100]] });
  assert.equal(p.ok, true); assert.ok(p.notes.length <= 500);
  const u = unpackNotes(p.notes);
  assert.equal(u.text, "Keep dry"); assert.equal(u.extras.lot, "L123"); assert.equal(u.extras.feed, true); assert.deepEqual(u.extras.counts, [["2026-12-01", 100]]); assert.equal(u.extras.price, 0.5);
  assert.deepEqual(unpackNotes("plain note"), { text: "plain note", extras: {} });
  assert.deepEqual(unpackNotes(null), { text: null, extras: {} });
  assert.equal(packNotes("x".repeat(600), {}).ok, false);
  assert.equal(packNotes(null, {}).notes, null);
  assert.equal(unpackNotes("hi\n[[{broken]]").text, "hi\n[[{broken]]");
});

test("giving a dose takes it out of stock", () => {
  assert.deepEqual(stockTake({ amount: 500, unit: "mg" }, { name: "Adequan", unit: "mg" }), { ok: true, take: 500, words: "500 mg taken out of Adequan" });
  const g = stockTake({ amount: 500, unit: "mg" }, { name: "Bute", unit: "g" });
  assert.equal(g.ok, true); assert.equal(g.take, 0.5);
  assert.equal(stockTake({ amount: 500, unit: "mg" }, { name: "Adequan", unit: "vial" }).ok, false);
  assert.deepEqual(stockTake({ amount: null, unit: null }, { name: "Bute", unit: "tubes" }).take, 1);
  assert.equal(stockTake({ amount: null, unit: null }, { name: "Bute", unit: "g" }).ok, false);
  const items = [{ name: "Adequan i.m.", kind: "medicine" }, { name: "Adequan shirt", kind: "other" }];
  assert.equal(stockForDrug("Adequan i.m.", items).kind, "medicine");
  assert.equal(stockForDrug("Legend", items), null);
});
