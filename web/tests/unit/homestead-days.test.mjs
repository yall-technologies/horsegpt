// Homestead: the next birthday, the planning week, what allowance is left, and items in store order.
import { test } from "node:test";
import assert from "node:assert/strict";
import { balance, byAisle, nextYearly, weekFrom } from "../../src/features/homestead/domain/home-days.ts";

test("a birthday typed with the year someone was born starts at the next one", () => {
  assert.equal(nextYearly("2015-03-04", "2026-12-27"), "2027-03-04");
  assert.equal(nextYearly("2015-12-27", "2026-12-27"), "2026-12-27");
  assert.equal(nextYearly("2028-05-01", "2026-12-27"), "2028-05-01");
  assert.equal(nextYearly("2024-02-29", "2026-12-27"), "2027-02-28");
  assert.equal(nextYearly("2024-02-29", "2027-12-27"), "2028-02-29");
});
test("the week starts today and crosses a month and a year", () => {
  assert.deepEqual(weekFrom("2026-12-30", 3), ["2026-12-30", "2026-12-31", "2027-01-01"]);
});
test("allowance left is what was earned less what was paid out, even when the database sends words", () => {
  assert.equal(balance([]), 0);
  assert.equal(balance([{ amount_cents: 500 }, { amount_cents: "250" }, { amount_cents: -600 }]), 150);
});
test("items follow the aisles, then the alphabet, and one with no aisle goes last", () => {
  const items = [{ body: "Tape", aisle: null }, { body: "Milk", aisle: "Dairy" }, { body: "Kale", aisle: "Produce" }, { body: "Apples", aisle: "Produce" }];
  assert.deepEqual(byAisle(items, ["Produce", "Dairy"]).map((i) => i.body), ["Apples", "Kale", "Milk", "Tape"]);
});
