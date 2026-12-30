// Barn calculators: a blank or unclear number never becomes a dose or an all-clear.
// node --test tests/unit/calculator-numbers.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dewormerDose, feedPerDay, trailerCheck, waterGallons } from "../../lib/tools/calc.ts";
import { HORSE_LB, TUBE_LB, TUBE_MARK_LB, numberIn, rangeIn } from "../../lib/read-number.ts";
import { kgToLb, lbToKg } from "../../lib/units-system.ts";

const dose = (w, tube = "1250", step = "250") => dewormerDose(numberIn(w, HORSE_LB), numberIn(tube, TUBE_LB), numberIn(step, TUBE_MARK_LB));

test("dewormer: blank, zero, minus, unclear and far too big weights give no dose", () => {
  for (const w of ["", "0", "-1100", "1.25", "1.250", "99999", "about 1100"]) assert.equal(dose(w), null, `"${w}"`);
  assert.equal(dose("1,250").setFor, 1250);
});
test("dewormer: a blank or senseless plunger step gives no dose; only a left-out step means 250", () => {
  for (const step of ["", "0", "-250", "abc", "1500"]) assert.equal(dose("1100", "1250", step), null, `"${step}"`);
  for (const step of [NaN, 0, -250, 1500]) assert.equal(dewormerDose(1100, 1250, step), null, String(step));
  assert.equal(dewormerDose(1100, 1250).setFor, 1250);
});
test("lowest horse weight is 30 lb everywhere", () => {
  for (const f of [(w) => feedPerDay(w), (w) => waterGallons(w), (w) => dewormerDose(w, 1250)]) {
    assert.equal(f(1.25), null);
    assert.equal(f(29), null);
    assert.ok(f(30));
  }
});
test("kilograms are read in the box's own range", () => {
  const kg = rangeIn(HORSE_LB, lbToKg);
  assert.ok(Math.abs(kgToLb(numberIn("500", kg)) - 1102.31) < 0.01);
  assert.equal(feedPerDay(kgToLb(numberIn("1.250", kg))), null);
  assert.equal(feedPerDay(kgToLb(numberIn("5", kg))), null);
});
test("trailer: a part missing or unreadable means no verdict, and zero means none", () => {
  const base = { horses: [1100, 1000], trailerLb: 4500, tackLb: 0, waterGal: 0, otherLb: 0, towRatingLb: 9000, hitch: "bumper" };
  assert.equal(trailerCheck(base).status, "ok");
  assert.equal(trailerCheck({ ...base, horses: [] }).horsesLb, 0);
  for (const bad of [{ horses: [1100, NaN] }, { horses: [1100, 0] }, { horses: [1.25] }, { horses: [-1000] }, { horses: [99999] },
    { trailerLb: NaN }, { trailerLb: 0 }, { tackLb: NaN }, { waterGal: -1 }, { otherLb: Infinity }, { towRatingLb: NaN }, { towRatingLb: 0 }])
    assert.equal(trailerCheck({ ...base, ...bad }), null, JSON.stringify(bad, (_, v) => (Number.isNaN(v) ? "NaN" : v)));
});
test("calculator screens never read typed text on their own", () => {
  const dir = new URL("../../components/tools/", import.meta.url);
  const files = readdirSync(dir).filter((f) => f.startsWith("calc") || f === "stride-calc.tsx");
  assert.ok(files.length >= 4);
  for (const f of files) assert.doesNotMatch(readFileSync(new URL(f, dir), "utf8"), /type="number"|\bNumber\(|parseFloat/, f);
});
