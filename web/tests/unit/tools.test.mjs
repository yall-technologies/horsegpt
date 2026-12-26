// Unit tests for the Tools area: calculators, units, strides, run analysis, dressage, arena, stall card.
// node --test tests/unit/tools.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  weightTapeLb, weightTapeFromCm, hennekeFor, HENNEKE, feedPerDay, waterGallons, dewormerDose, heightAll, trailerCheck,
  foalingDates, footingUS, footingMetric,
} from "../../src/features/tools/domain/calc.ts";
import {
  formatWeight, formatDistance, formatSpeed, formatHeight, formatLength, parseHands, handsToInches, inchesToHands, unitsOr, lbToKg,
} from "../../lib/units-system.ts";
import { strideCount, stepsToFeet } from "../../src/features/tools/domain/strides.ts";
import { formatMs, parseTime, parseSplits, runStats, divisionBands, divisionFor, segmentsFromMarks, slope, groupRuns } from "../../src/features/tools/domain/runs.ts";
import { PRACTICE_TESTS, arenaLetters, resolvePath, callText, testBySlug } from "../../src/features/tools/domain/dressage.ts";
import { cardText, feedLine, medLine, QR_TEXT_LIMIT } from "../../src/features/tools/domain/stall-card.ts";

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test("weight tape: girth² × length ÷ 330", () => {
  near(weightTapeLb(72, 66), (72 * 72 * 66) / 330); // 1,036.8 lb
  near(weightTapeLb(72, 66), 1036.8, 0.1);
  near(weightTapeFromCm(72 * 2.54, 66 * 2.54), 1036.8, 0.1);
  assert.equal(weightTapeLb(0, 66), null);
  assert.equal(weightTapeLb(200, 66), null);
});

test("Henneke scale has 9 scores with 5 as moderate", () => {
  assert.equal(HENNEKE.length, 9);
  assert.match(hennekeFor(5).name, /Moderate/);
  assert.equal(hennekeFor(10), null);
});

test("feed per day: 1.5–2.5% of body weight", () => {
  const f = feedPerDay(1000, 2);
  assert.equal(f.min, 15); assert.equal(f.max, 25); assert.equal(f.chosen, 20); assert.equal(f.perFeeding2, 10);
  assert.equal(feedPerDay(1000, 9), null);
});

test("water: 5–10 gallons for a 1,000 lb horse at rest, more when working", () => {
  assert.deepEqual(waterGallons(1000), { low: 5, high: 10 });
  assert.deepEqual(waterGallons(1000, "hard"), { low: 10, high: 20 });
});

test("dewormer: rounds UP to the next mark and counts tubes", () => {
  assert.deepEqual(dewormerDose(1100, 1250), { tubes: 1, fullTubes: 1, ringAt: null, setFor: 1250, fraction: 1 });
  const big = dewormerDose(1400, 1250);
  assert.equal(big.setFor, 1500); assert.equal(big.tubes, 2); assert.equal(big.fullTubes, 1); assert.equal(big.ringAt, 250);
  assert.equal(dewormerDose(1000, 1250).setFor, 1000);
  assert.equal(dewormerDose(1000, 0), null);
});

test("hands, inches and centimetres", () => {
  assert.equal(parseHands("15.2"), 62); assert.equal(parseHands("16 hh"), 64); assert.equal(parseHands("15.5"), null);
  assert.equal(handsToInches(14.3), 59); assert.equal(inchesToHands(62), "15.2");
  const h = heightAll(62); near(h.cm, 157.48); assert.equal(h.hands, "15.2");
});

test("trailer check: over, tight and ok, with tongue weight", () => {
  const base = { horses: [1100, 1000], trailerLb: 4500, tackLb: 300, waterGal: 20, otherLb: 0, hitch: "bumper" };
  const r = trailerCheck({ ...base, towRatingLb: 10000 });
  near(r.total, 2100 + 4500 + 300 + 166.8); assert.equal(r.status, "ok"); near(r.tongueLow, r.total * 0.1);
  assert.equal(trailerCheck({ ...base, towRatingLb: 7000 }).status, "over");
  assert.equal(trailerCheck({ ...base, towRatingLb: 7300 }).status, "tight");
  near(trailerCheck({ ...base, hitch: "gooseneck", towRatingLb: 10000 }).tongueHigh, r.total * 0.25);
});

test("foaling date: 340 days, window 320–370", () => {
  const f = foalingDates("2026-04-01");
  assert.equal(f.due, "2027-03-07"); assert.equal(f.early, "2027-02-15"); assert.equal(f.late, "2027-04-06");
  assert.equal(f.daysFrom("2026-04-11"), 10);
  assert.equal(foalingDates("nope"), null);
});

test("footing volume and weight", () => {
  const r = footingUS(120, 60, 3); // 1,800 ft³ = 66.67 yd³
  near(r.yd3, 66.667); near(r.tons, 90);
  const m = footingMetric(40, 20, 10); near(m.m3, 80); near(m.tonnes, 128);
});

test("units helpers format for US and metric", () => {
  assert.equal(formatWeight(1000, "us"), "1,000 lb");
  assert.equal(formatWeight(1000, "metric"), "454 kg");
  near(lbToKg(1), 0.45359237, 1e-9);
  assert.equal(formatDistance(1609.344, "us"), "1 mi");
  assert.equal(formatDistance(5000, "metric"), "5 km");
  assert.equal(formatSpeed(10, "metric"), "36 km/h");
  assert.equal(formatSpeed(10, "us"), "22.4 mph");
  assert.equal(formatLength(3.048, "us"), "10 ft");
  assert.match(formatHeight(62, "metric"), /^157 cm \(15\.2 hands\)$/);
  assert.equal(unitsOr("metric"), "metric"); assert.equal(unitsOr("x"), "us");
});

test("strides: 12 ft stride plus 6 ft landing and take-off", () => {
  assert.equal(strideCount(24).strides, 1);
  assert.equal(strideCount(48).fit, "right"); assert.equal(strideCount(48).strides, 3);
  assert.equal(strideCount(45).fit, "short");
  assert.equal(strideCount(51).fit, "long");
  assert.equal(strideCount(54).fit, "between");
  assert.equal(strideCount(10).fit, "too_close");
  assert.equal(strideCount(38, "small_pony").strides, 3); // 9 × 3 + 9 = 36, 38 is 2 ft long
  assert.equal(strideCount(38, "small_pony").fit, "long");
  assert.equal(stepsToFeet(16, 3), 48);
});

test("run times: format and parse", () => {
  assert.equal(formatMs(15432), "15.432"); assert.equal(formatMs(15439, 2), "15.43"); assert.equal(formatMs(62500, 2), "1:02.50");
  assert.equal(parseTime("15.432"), 15432); assert.equal(parseTime("1:02.5"), 62500); assert.equal(parseTime("16 s"), 16000);
  assert.equal(parseTime("abc"), null); assert.equal(parseTime("1:75"), null);
  assert.deepEqual(parseSplits("3.1, 4.2 5"), [3100, 4200, 5000]); assert.equal(parseSplits("3.1, x"), null);
  assert.deepEqual(segmentsFromMarks([3000, 7500, 12000, 15200]), [3000, 4500, 4500, 3200]);
});

test("run stats: best, average, trend and the split that loses most", () => {
  const runs = [
    { id: "a", date: "2026-12-01", ms: 16000, splits: [3000, 4500, 5000, 3500], pattern: "barrels", horseId: "h" },
    { id: "b", date: "2026-12-02", ms: 15800, splits: [3100, 4400, 4900, 3400], pattern: "barrels", horseId: "h" },
    { id: "c", date: "2026-12-03", ms: 15500, splits: [3000, 4400, 4700, 3400], pattern: "barrels", horseId: "h" },
  ];
  const s = runStats(runs);
  assert.equal(s.best.id, "c"); near(s.average, 15766.67, 0.1); assert.ok(s.trendPerRun < 0);
  assert.match(s.trendWords, /faster/);
  assert.deepEqual(s.bestSplits, [3000, 4400, 4700, 3400]);
  assert.equal(s.slowestSplit.index, 2); // barrel 3 loses the most
  assert.equal(slope([1, 2]), null);
  assert.equal(groupRuns(runs).get("h::barrels").length, 3);
});

test("D bands at half-second steps", () => {
  const b = divisionBands(15000);
  assert.deepEqual(b.map((x) => x.d), [1, 2, 3, 4]);
  assert.equal(b[1].from, 15500); assert.equal(b[0].to, 15499); assert.equal(b[3].to, null);
  assert.equal(divisionFor(15000, 15000), 1); assert.equal(divisionFor(15499, 15000), 1); assert.equal(divisionFor(15500, 15000), 2);
  assert.equal(divisionFor(17000, 15000), 4); assert.equal(divisionFor(14000, 15000), null);
  assert.equal(divisionFor(16000, 15000, 4, 1000), 2);
});

test("dressage practice tests: original, three of them, every path resolves", () => {
  assert.equal(PRACTICE_TESTS.length, 3);
  for (const t of PRACTICE_TESTS) {
    assert.match(t.title, /^HorseGPT practice test/);
    t.movements.forEach((m, i) => {
      assert.equal(m.n, i + 1);
      assert.ok(resolvePath(m, t.arena).length >= 2, `${t.slug} #${m.n} draws a line`);
    });
  }
  assert.deepEqual(arenaLetters("20x40").E, { x: 0, y: 20 });
  assert.deepEqual(arenaLetters("20x60").B, { x: 20, y: 30 });
  assert.match(callText(testBySlug("intro-walk-trot").movements[0]), /^Movement 1\. A to X\./);
});

test("arena presets use standard spacing and items are cleaned", () => {
  const c = presetByKey("cloverleaf").build();
  const [b1, b2, b3] = c.items;
  near(distanceM(b1, b2, c.widthM, c.lengthM) / 0.3048, 90, 0.5);
  near(distanceM(b1, b3, c.widthM, c.lengthM) / 0.3048, 105, 0.5);
  const p = presetByKey("poles").build();
  near(distanceM(p.items[0], p.items[1], p.widthM, p.lengthM) / 0.3048, 21, 0.3);
  assert.equal(PRESETS.find((x) => x.key === "dressage60").build().items.filter((i) => i.t === "letter").length, 12);
  assert.deepEqual(cleanItems([{ t: "barrel", x: 2, y: -1, r: 370 }, { t: "bomb", x: 0, y: 0 }, null]), [{ t: "barrel", x: 1, y: 0, r: 10 }]);
});

test("stall card text holds the essentials and stays short", () => {
  const t = cardText({
    callName: "Pepper", registeredName: "Docs Pepper Bar", breed: "Quarter Horse", color: "Bay", foalYear: 2015,
    contacts: [{ name: "Owner", relation: "owner", phone: "555-0100" }],
    vet: { name: "Dr. Vet", business: "Valley Equine", phone: "555-0101", afterHours: "555-0102" },
    feeding: [feedLine({ feedingTime: "morning", product: "Grass hay", amount: 2, unit: "flakes", soaked: true })],
    medications: [medLine({ drug: "Bute", dose: 1, doseUnit: "g", route: "oral", everyHours: 12 })], notes: "No penicillin",
  });
  assert.match(t, /HORSE: Pepper \(Docs Pepper Bar\)/);
  assert.match(t, /Owner \(owner\): 555-0100/);
  assert.match(t, /after hours 555-0102/);
  assert.match(t, /Morning: Grass hay 2 flakes \(soaked\)/);
  assert.match(t, /Bute 1 g by mouth, twice a day/);
  assert.match(t, /ALLERGIES \/ NOTES: No penicillin/);
  assert.ok(cardText({ callName: "X", contacts: [], feeding: ["a".repeat(3000)], medications: [] }).length <= QR_TEXT_LIMIT);
});

import { barrelPayout, splitByPct, usd } from "../../src/features/tools/domain/payout.ts";

test("payout: splitByPct adds up exactly", () => {
  const parts = splitByPct(10001, [40, 30, 20, 10]);
  assert.equal(parts.reduce((a, b) => a + b, 0), 10001);
  assert.deepEqual(splitByPct(100, [50, 50]), [50, 50]);
});

test("payout: 80 entries x $50 + $2,000 added, 4D equal split, 40/30/20/10", () => {
  const r = barrelPayout({ entries: 80, entryFee: 50, addedMoney: 2000, divisions: 4, placePcts: [40, 30, 20, 10] });
  assert.ok(!("error" in r));
  assert.equal(r.purseCents, 600000);
  assert.equal(r.divisions.length, 4);
  assert.equal(r.divisions[0].totalCents, 150000);
  assert.deepEqual(r.divisions[0].places.map((p) => p.cents), [60000, 45000, 30000, 15000]);
  assert.ok(r.assumptions.some((a) => /100%/.test(a)));
  assert.ok(r.assumptions.some((a) => /equally/.test(a)));
  assert.equal(r.divisions.flatMap((d) => d.places).reduce((a, p) => a + p.cents, 0), r.purseCents);
});

test("payout: payback percent and custom division split", () => {
  const r = barrelPayout({ entries: 100, entryFee: 40, addedMoney: 1000, paybackPct: 80, divisionPcts: [50, 25, 15, 10] });
  assert.ok(!("error" in r));
  assert.equal(r.feesCents, 400000);
  assert.equal(r.paidBackCents, 320000);
  assert.equal(r.keptCents, 80000);
  assert.equal(r.purseCents, 420000);
  assert.deepEqual(r.divisions.map((d) => d.totalCents), [210000, 105000, 63000, 42000]);
  assert.ok(!r.assumptions.some((a) => /100%/.test(a)));
});

test("payout: bad input gives an error and usd formats", () => {
  assert.ok("error" in barrelPayout({ entries: 0, entryFee: 50 }));
  assert.ok("error" in barrelPayout({ entries: 10, entryFee: 50, paybackPct: 150 }));
  assert.equal(usd(150050), "$1,500.50");
  assert.equal(usd(600000), "$6,000");
});
