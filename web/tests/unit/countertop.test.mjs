// CounterTop: the sums and lists the counter works out itself, some of them with no signal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lineWords, tidyLines } from "../../src/features/feed-tack-store/domain/lines.ts";
import { lowItems, readyLines } from "../../src/features/feed-tack-store/domain/low-stock.ts";
import { counterProblem } from "../../src/features/feed-tack-store/domain/problems.ts";
import { lowFirst, stockRows } from "../../src/features/feed-tack-store/domain/stock.ts";
import { exemptOn, taxOn } from "../../src/features/feed-tack-store/domain/tax.ts";
import { findItems, pastLimit, tillFor } from "../../src/features/feed-tack-store/domain/till.ts";

test("tax is worked out in whole cents, and junk is no tax", () => {
  assert.equal(taxOn(6000, 7.25), 435);
  assert.equal(taxOn(6000, "7.2500"), 435);
  assert.equal(taxOn(999, "8.375"), 84);
  assert.equal(taxOn(6000, 0), 0);
  assert.equal(taxOn(-500, 7.25), 0);
  assert.equal(taxOn(6000, "lots"), 0);
});

test("a tax-free form counts through its last day", () => {
  assert.equal(exemptOn({ exempt_reason: "Farm use", exempt_until: "2026-06-30" }, "2026-06-30"), "Farm use");
  assert.equal(exemptOn({ exempt_reason: "Farm use", exempt_until: "2026-06-30" }, "2026-07-01"), null);
  assert.equal(exemptOn({ exempt_reason: "Farm use", exempt_until: null }, "2030-01-01"), "Farm use");
});

const RANCH = { id: "a1", name: "Sample Ranch", exempt: null, owed: 9000, limit: 10000 };
const FARM = { id: "a2", name: "Sample Farm", exempt: "Farm use", owed: 0, limit: null };
const SETUP = { shopName: "Sample Feed", percent: "7.25", note: null, accounts: [RANCH, FARM], places: [], reasons: ["Resale"] };
const LINES = [{ variant: "v1", qty: 2, title: "Sweet feed", price_cents: 2000, taxed: true }, { variant: "v2", qty: 1, title: "Hay", price_cents: 1500, taxed: false }];
const PICKED = { account: "", charge: false, place: "", reason: "" };

test("the till taxes only taxed goods, and a tax-free buyer pays none", () => {
  assert.deepEqual(tillFor(SETUP, LINES, PICKED), { account: null, place: null, exempt: null, taxCents: 290 });
  assert.deepEqual(tillFor(SETUP, LINES, { ...PICKED, reason: "Resale", place: "p1" }), { account: null, place: "p1", exempt: "Resale", taxCents: 0 });
  assert.deepEqual(tillFor(SETUP, LINES, { ...PICKED, account: "a2", charge: true }), { account: { id: "a2", name: "Sample Farm" }, place: null, exempt: "Farm use", taxCents: 0 });
});

test("a buyer with an account can pay today, and their own form decides the tax", () => {
  assert.deepEqual(tillFor(SETUP, LINES, { ...PICKED, account: "a1", reason: "Resale" }), { account: null, place: null, exempt: null, taxCents: 290 });
  assert.equal(pastLimit(RANCH, 1000), false);
  assert.equal(pastLimit(RANCH, 1001), true);
  assert.equal(pastLimit(FARM, 999999), false);
});

test("a scanned code finds one product, words find the rest", () => {
  const items = [{ title: "Sweet feed 50 lb", sku: "SF50" }, { title: "Senior feed 50 lb", sku: null }];
  assert.deepEqual(findItems(items, " sf50 "), [items[0]]);
  assert.deepEqual(findItems(items, "50 senior"), [items[1]]);
  assert.equal(findItems(items, "  ").length, 2);
});

test("order lines are added up and empty rows left out", () => {
  const lines = tidyLines([{ variant: "v1", qty: "2" }, { variant: "", qty: "4" }, { variant: "v1", qty: 1 }, { variant: "v2", qty: "1.5" }, { variant: "v3", qty: 0 }]);
  assert.deepEqual(lines, [{ variant: "v1", qty: 3 }]);
  assert.equal(lineWords([...lines, { variant: "v9", qty: 1 }], [{ variant: "v1", title: "Sweet feed" }]), "3 × Sweet feed, 1 × something no longer sold");
});

test("stock shows what the main store holds, and the low ones first", () => {
  const sizes = [{ variant: "v1", product: "p1", title: "Alfalfa", price_cents: 1, stock: 40 }, { variant: "v2", product: "p2", title: "Beet pulp", price_cents: 1, stock: 5 }, { variant: "v3", product: "p3", title: "Clippers", price_cents: 1, stock: null }];
  const places = [{ place_id: "barn", variant_id: "v1", qty: 30 }, { place_id: "shed", variant_id: "v1", qty: 0 }];
  const rows = stockRows(sizes, places, [{ product_id: "p2", taxable: true, vendor: null, cost_cents: null, low_at: 2 }], 3);
  assert.deepEqual(rows.map((r) => [r.main, r.low]), [[10, false], [5, false], [null, false]]);
  assert.deepEqual(rows[0].at, [{ place: "barn", qty: 30 }]);
  assert.deepEqual(lowFirst(stockRows(sizes, [], [], 5)).map((r) => r.title), ["Beet pulp", "Alfalfa", "Clippers"]);
});

test("barn stock running low becomes one line a product, and unmatched feed is counted", () => {
  const item = (id, onHand, daysLeft) => ({ id, name: id, unit: "bag", onHand, reorderDays: 7, daysLeft });
  const low = lowItems([item("grain", 6, 6), item("salt", 0, null), item("hay", 90, 60), item("oats", 1, 1)]);
  assert.deepEqual(low.map((i) => i.id), ["salt", "oats", "grain"]);
  const links = [{ item_id: "grain", variant_id: "v1", qty: 3 }, { item_id: "oats", variant_id: "v1", qty: 2 }, { item_id: "salt", variant_id: "gone", qty: 1 }];
  assert.deepEqual(readyLines(low, links, [{ variant: "v1", title: "Sweet feed" }]), { lines: [{ variant: "v1", title: "Sweet feed", qty: 5, item: "oats, grain" }], loose: 1 });
});

test("every refusal the database gives has plain words", () => {
  for (const code of ["HG_BAD_TAX", "HG_OVER_LIMIT", "HG_NO_ZONE", "HG_BAD_DAY", "HG_NOT_MEMBER", "HG_NOT_COUNTED"]) {
    const said = counterProblem(`${code}: detail`);
    assert.ok(said && !said.includes("HG_"), code);
  }
  assert.equal(counterProblem("HG_ZONE_MIN: $50.00 or more"), "The smallest order the store delivers there is $50.00.");
  assert.match(counterProblem("HG_NOT_ALLOWED: house account money needs money access to the business page"), /^Payments, credits and statements need/);
  assert.match(counterProblem("HG_ANSWERED: this account has somebody else's charges, open a new one"), /Open a new account/);
  assert.equal(counterProblem("HG_ANSWERED: they already have an account here"), "They already have an account here.");
  assert.equal(counterProblem(undefined), null);
});
