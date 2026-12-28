// Unit tests for the Tools area: hay, hay to buy, water, dewormer, trailer, foaling and footing.
// node --test tests/unit/tools-feed.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { feedPerDay, hayToBuy, waterGallons, dewormerDose } from "../../src/features/tools/domain/feed.ts";
import { trailerCheck } from "../../src/features/tools/domain/trailer.ts";
import { foalingDates, isYmdDate } from "../../src/features/tools/domain/foaling.ts";
import { footingUS, footingMetric, tonsPerYd3, tonnesPerM3 } from "../../src/features/tools/domain/footing.ts";
import { TOOLS_DEFAULTS } from "../../src/features/tools/config/tools-defaults.ts";

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test("feed per day: 1.5–2.5% of body weight", () => {
  const f = feedPerDay(1000, 2);
  assert.equal(f.min, 15); assert.equal(f.max, 25); assert.equal(f.chosen, 20); assert.equal(f.perFeeding2, 10);
  assert.equal(feedPerDay(1000, 9), null);
  assert.equal(feedPerDay(1000, undefined, { min: 1, usual: 3, max: 4 }).chosen, 30);
});

test("hay to buy: waste is added on top and bales round up", () => {
  const r = hayToBuy({ lbPerDay: 20, horses: 2, days: 30, wastePct: 20, baleLb: 60 });
  near(r.eaten, 1200); near(r.lb, 1500); near(r.tons, 0.75); assert.equal(r.bales, 25);
  assert.equal(hayToBuy({ lbPerDay: 20, horses: 1, days: 1, wastePct: 0, baleLb: NaN }).bales, null);
  assert.equal(hayToBuy({ lbPerDay: 20, horses: 1, days: 1, wastePct: 100, baleLb: 0 }), null);
});

test("water: six loads for a 1,000 lb horse, from the settings", () => {
  assert.deepEqual(waterGallons(1000), { low: 6, high: 8 });
  assert.deepEqual(waterGallons(1000, "hard"), { low: 19, high: 24 });
  for (const load of ["rest", "hot_or_work", "hard", "cold", "pregnant", "nursing"]) {
    const r = waterGallons(1000, load);
    assert.ok(r.low > 0 && r.high > r.low, load);
  }
});

test("dewormer: rounds UP to the next mark and counts tubes", () => {
  assert.deepEqual(dewormerDose(1100, 1250), { tubes: 1, fullTubes: 1, ringAt: null, setFor: 1250, fraction: 1 });
  const big = dewormerDose(1400, 1250);
  assert.equal(big.setFor, 1500); assert.equal(big.tubes, 2); assert.equal(big.fullTubes, 1); assert.equal(big.ringAt, 250);
  assert.equal(dewormerDose(1000, 1250).setFor, 1000);
  assert.equal(dewormerDose(1000, 0), null);
});

test("dewormer: a whole tube that covers the horse is enough, and the ring always sits on a mark", () => {
  assert.deepEqual(dewormerDose(1120, 1150), { tubes: 1, fullTubes: 1, ringAt: null, setFor: 1150, fraction: 1 });
  assert.equal(dewormerDose(1150, 1150).tubes, 1);
  const two = dewormerDose(1400, 1150);
  assert.equal(two.fullTubes, 1); assert.equal(two.ringAt, 250); assert.equal(two.setFor, 1400); assert.equal(two.tubes, 2);
  for (let w = 200; w <= 2500; w += 7) for (const tube of [1000, 1100, 1150, 1250, 1320]) {
    const d = dewormerDose(w, tube);
    assert.ok(d.setFor >= w, `${w} lb with a ${tube} lb tube is under-dosed`);
    assert.ok(d.ringAt === null || (d.ringAt % 250 === 0 && d.ringAt < tube), `${w}/${tube}: ring at ${d.ringAt}`);
  }
});

test("trailer check: over, tight and ok, with tongue weight", () => {
  const base = { horses: [1100, 1000], trailerLb: 4500, tackLb: 300, waterGal: 20, otherLb: 0, hitch: "bumper" };
  const r = trailerCheck({ ...base, towRatingLb: 10000 });
  near(r.total, 2100 + 4500 + 300 + 166.8); assert.equal(r.status, "ok"); near(r.tongueLow, r.total * 0.1);
  assert.equal(trailerCheck({ ...base, towRatingLb: 7000 }).status, "over");
  assert.equal(trailerCheck({ ...base, towRatingLb: 7300 }).status, "tight");
  near(trailerCheck({ ...base, hitch: "gooseneck", towRatingLb: 10000 }).tongueHigh, r.total * 0.25);
  assert.equal(trailerCheck({ ...base, tackLb: NaN, waterGal: NaN, otherLb: NaN, towRatingLb: 10000 }).total, 6600);
});

test("foaling date: 340 days, window 320–370", () => {
  const f = foalingDates("2026-04-01");
  assert.equal(f.due, "2027-03-07"); assert.equal(f.early, "2027-02-15"); assert.equal(f.late, "2027-04-06");
  assert.equal(f.daysFrom("2026-04-11"), 10);
  assert.equal(foalingDates("nope"), null);
  assert.equal(isYmdDate("2026-02-30"), false);
  assert.equal(foalingDates("2026-04-01", null, { early: 320, due: 341, late: 370 }).due, "2027-03-08");
});

test("footing volume and weight, from the sand setting", () => {
  const sand = TOOLS_DEFAULTS.sandLbFt3;
  const r = footingUS(120, 60, 3); // 1,800 ft³ = 66.67 yd³
  near(r.yd3, 66.667); near(r.tons, r.yd3 * tonsPerYd3(sand));
  const m = footingMetric(40, 20, 10); near(m.m3, 80); near(m.tonnes, 80 * tonnesPerM3(sand));
  assert.equal(tonsPerYd3(97), 1.31);
});
