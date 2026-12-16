// Unit tests for tack and vehicle details.   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { readDetails, writeDetails, insuranceTotal, lentOut, lentLate, daysSince, repairCost, vehicleDueDates, isVehicle } from "../../lib/tack-extra.ts";

test("read details safely", () => {
  assert.deepEqual(readDetails(null).repairs, undefined);
  const d = readDetails({ brand: "Stubben", value: "1200", fill_g: 200, waterproof: true, lent: { to: "Sam", on: "2026-12-01", due: "2026-12-10" }, repairs: [{ on: "2026-11-01", what: "Billet", cost: 40 }, { bad: 1 }], condition: "good", purchased_on: "not a date" });
  assert.equal(d.brand, "Stubben"); assert.equal(d.value, 1200); assert.equal(d.fill_g, 200); assert.equal(d.waterproof, true);
  assert.equal(d.repairs.length, 1); assert.equal(d.purchased_on, undefined); assert.equal(d.lent.to, "Sam");
});

test("write keeps unknown keys, drops empties, blanket keys only for blankets", () => {
  const ex = { brand: "Old", mystery: 1, fill_g: 100 };
  const w = writeDetails(ex, { brand: "New", size: "", value: 500, fill_g: 300, waterproof: false }, "saddle");
  assert.equal(w.mystery, 1); assert.equal(w.brand, "New"); assert.equal(w.size, undefined); assert.equal(w.fill_g, undefined, "saddle drops blanket keys");
  assert.equal(w.waterproof, undefined);
  const b = writeDetails(ex, { fill_g: 300, waterproof: false }, "blanket");
  assert.equal(b.fill_g, 300); assert.equal(b.waterproof, false, "false is kept: it means not waterproof");
});

test("insurance total counts what has a value", () => {
  const items = [{ details: { value: 1200 } }, { details: { value: 350.5 } }, { details: {} }];
  assert.deepEqual(insuranceTotal(items), { total: 1550.5, counted: 2, missing: 1 });
});

test("lent out and late", () => {
  const items = [{ details: { lent: { to: "Sam", on: "2026-12-01", due: "2026-12-10" } } }, { details: {} }];
  assert.equal(lentOut(items).length, 1);
  assert.equal(lentLate(items[0].details.lent, "2026-12-16"), 6);
  assert.equal(lentLate(items[0].details.lent, "2026-12-09"), null);
  assert.equal(lentLate({ to: "x", on: "2026-12-01" }, "2026-12-16"), null);
});

test("days since, repairs total, vehicle dates", () => {
  assert.equal(daysSince("2026-12-06", "2026-12-16"), 10);
  assert.equal(daysSince(undefined, "2026-12-16"), null);
  assert.equal(repairCost([{ on: "2026-11-01", what: "a", cost: 40 }, { on: "2026-11-02", what: "b" }, { on: "2026-11-03", what: "c", cost: 12.5 }]), 52.5);
  assert.deepEqual(vehicleDueDates({ service_due: "2027-01-10", registration_due: "2027-03-01" }).map((x) => x.kind), ["service", "registration"]);
  assert.equal(isVehicle("trailer"), true); assert.equal(isVehicle("saddle"), false);
});
