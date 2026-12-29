// Feed ration calculator: forage 1.5 to 2.5 percent of body weight, concentrate by work, water, meal split.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pick, planItems, ration } from "../../lib/ration.ts";

test("a 1,000 lb horse at rest: 15 to 25 lb of forage, no concentrate needed", () => {
  const r = ration({ weightLb: 1000, work: "maintenance" });
  assert.equal(r.ok, true);
  assert.deepEqual(r.forageLb, { low: 15, high: 25 });
  assert.deepEqual(r.concentrateLb, { low: 0, high: 3 });
  assert.deepEqual(r.waterGal, { low: 5, high: 10 });
});

test("concentrate grows with work and forage never drops under 1.5 percent", () => {
  let last = -1;
  for (const work of ["maintenance", "light", "moderate", "heavy", "very_heavy"]) {
    const r = ration({ weightLb: 1100, work });
    assert.ok(r.concentrateLb.high > last, `${work} concentrate grows`);
    assert.ok(r.forageLb.low >= 16.5, `${work} forage floor`);
    last = r.concentrateLb.high;
  }
});

test("per-meal split and the meal cap", () => {
  const r = ration({ weightLb: 1000, work: "very_heavy", meals: 2 });
  assert.deepEqual(r.mealConcentrateLb, { low: 7.5, high: 10 });
  assert.equal(r.concentrateMealsNeeded, 5);
  assert.ok(r.warnings.some((w) => /over 4 lb in one meal.*in 5 meals or more/.test(w)));
  const easy = ration({ weightLb: 1000, work: "light", meals: 2 });
  assert.ok(!easy.warnings.some((w) => /one meal/.test(w)));
});

test("hot weather raises water by half", () => {
  const cool = ration({ weightLb: 1000, work: "moderate" });
  const hot = ration({ weightLb: 1000, work: "moderate", hot: true });
  assert.equal(hot.waterGal.low, Math.round(cool.waterGal.low * 1.5 * 10) / 10);
});

test("bad weights are refused with plain words", () => {
  assert.equal(ration({ weightLb: 0, work: "light" }).ok, false);
  assert.equal(ration({ weightLb: 50, work: "light" }).ok, false);
  assert.equal(ration({ weightLb: Number.NaN, work: "light" }).ok, false);
  assert.match(ration({ weightLb: 5000, work: "light" }).error, /3,000/);
});

test("ponies get the easy-keeper warning, everyone gets the vet warning", () => {
  const p = ration({ weightLb: 450, work: "light" });
  assert.ok(p.warnings.some((w) => /easy keepers/.test(w)));
  assert.ok(ration({ weightLb: 1000, work: "light" }).warnings.some((w) => /laminitis/.test(w)));
});

test("plan items use the middle of each per-meal range", () => {
  const r = ration({ weightLb: 1000, work: "moderate", meals: 2 });
  assert.equal(pick({ low: 2, high: 4 }, 0.5), 3);
  const items = planItems(r);
  assert.equal(items[0].kind, "hay");
  assert.equal(items[0].amount, Math.round(((r.mealForageLb.low + r.mealForageLb.high) / 2) * 100) / 100);
  assert.equal(items[1].kind, "grain");
  assert.equal(planItems(ration({ weightLb: 1000, work: "maintenance" }), 0).length, 1);
});
