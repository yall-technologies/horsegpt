// Typed numbers are read whole or asked again: quick log, the care form, miles and milk calcium.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseQuickLog } from "../../lib/quick-log.ts";
import { readVital, vitalProblem, vitalsFromText, outOfRange } from "../../lib/vitals-form.ts";
import { ANY_AMOUNT, WHY_WORDS, readNumber } from "../../lib/read-number.ts";
import { typedNumber } from "../../lib/breeding/foal-watch.ts";

const ctx = { horses: [{ id: "h1", name: "Rosie" }], clients: [], today: "2026-12-16" };
const p = (q) => parseQuickLog(q, ctx);
const draft = (q) => { const r = p(q); assert.equal(r.ok, true, q + " -> " + JSON.stringify(r)); return r.draft; };
const unclear = (q) => { const r = p(q); assert.equal(r.ok, false, q + " -> " + JSON.stringify(r)); assert.equal(r.reason, "bad_number"); assert.ok(JSON.stringify(r).includes(WHY_WORDS.unclear), q); };

test("quick log: a weight is read whole, never from its last digits", () => {
  for (const q of ["Rosie weighs 1,250 lb", "Rosie 1,250 lb", "Rosie weighs 1 250 lb", "Rosie weight 1250"]) assert.equal(draft(q).details.weight_lb, 1250, q);
  unclear("Rosie weighs 1.250 lb");
  unclear("Rosie 1.250 lb");
});
test("quick log: a decimal comma", () => {
  assert.equal(draft("Rosie temp 38,5").details.temp_f, 101.3);
  assert.equal(draft("Rosie temp 101,5").details.temp_f, 101.5);
  assert.equal(draft("Rosie pulse 38, temp 38,5 C").details.temp_f, 101.3);
  assert.equal(draft("Rosie bcs 5,5").details.bcs, 5.5);
  assert.equal(p("Rosie pulse 38,5").ok, false);
});
test("quick log: feed amounts", () => {
  assert.equal(draft("Rosie 2,5 lb of grain").lines[0].amount, 2.5);
  assert.equal(draft("Rosie gets .5 lb grain").lines[0].amount, 0.5);
  assert.equal(draft("Rosie gets 2 1/2 lb grain").lines[0].amount, 2.5);
  unclear("Rosie gets 1.250 lb grain");
});
test("the care form: unclear or impossible numbers are refused", () => {
  const v = (k, s) => { const r = readVital(k, s); return r.ok ? r.value : r.why; };
  assert.equal(v("temp", "38,5"), 38.5);
  assert.equal(v("temp", "100.2"), 100.2);
  assert.equal(v("temp", "60"), "low");
  assert.equal(v("temp", "385"), "high");
  assert.equal(v("weight", "1,250"), 1250);
  assert.equal(v("weight", "1.250"), "unclear");
  assert.equal(vitalProblem("weight", "1.250"), WHY_WORDS.unclear);
  assert.equal(vitalProblem("weight", ""), "");
  assert.deepEqual(outOfRange({ temp: "38,0" }), []);
  assert.deepEqual(vitalsFromText("Temp 100.2°F, weight 1,150 lb"), { temp: 100.2, weight: 1150 });
});
test("miles, quantities and milk calcium", () => {
  const miles = (s) => { const r = readNumber(s, { min: 0.1, max: 5000 }); return r.ok ? r.value : r.why; };
  assert.equal(miles("120,5"), 120.5);
  assert.equal(miles("1,250"), "unclear");
  assert.equal(readNumber("1,250", ANY_AMOUNT).why, "unclear");
  assert.ok(Number.isNaN(typedNumber("1.250", 0, 2000)));
  assert.ok(Number.isNaN(typedNumber("1,250", 0, 2000)));
  assert.equal(typedNumber("1250", 0, 2000), 1250);
});
test("quick log: ride time with a comma is never read from the digits after it", () => {
  const mins = (q) => draft(q).minutes;
  assert.equal(mins("Rosie rode 1,5 hours"), 90);
  assert.equal(mins("Rosie rode 1,5 h"), 90);
  assert.equal(mins("Rosie rode 1.5 hours"), 90);
  assert.equal(mins("Rosie rode 45 minutes"), 45);
  assert.equal(mins("Rosie rode 1,250 minutes"), 1250);
});
