// The one number reader (lib/read-number.ts): never guess at a typed weight, dose, feed, water or distance.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CARGO_LB, HORSE_LB, WHY_WORDS, numberIn, numberProblem, rangeIn, readNumber } from "../../lib/read-number.ts";
import { lbToKg } from "../../lib/units-system.ts";

const val = (s, r) => { const x = readNumber(s, r); return x.ok ? x.value : x.why; };
const all = (rows, r) => { for (const [typed, want] of rows) assert.equal(val(typed, r), want, `"${typed}"`); };

test("a horse's weight: clear ways to type it are read, unclear ones are asked again", () => {
  all([["1250", 1250], [" 1250 ", 1250], ["1,250", 1250], ["1 250", 1250], ["1\u00a0250", 1250], ["1250.5", 1250.5], ["1250,5", 1250.5], ["1,250.5", 1250.5], ["1.250,5", 1250.5],
    ["1.250", "unclear"], ["1.100", "unclear"], ["", "empty"], ["  ", "empty"], ["0", "low"], ["1.25", "low"], ["1,25", "low"], ["12500", "high"], ["-1250", "minus"], ["\u22121250", "minus"],
    ["1250 lb", "words"], ["500 kg", "words"], ["1e3", "words"], ["0x10", "words"], ["Infinity", "words"], ["abc", "words"], [".", "words"], ["12 50", "words"], ["1,2,50", "unclear"], ["1.2.50", "unclear"], ["1.250.5", "unclear"]], HORSE_LB);
});
test("the same in kilograms", () => {
  const kg = rangeIn(HORSE_LB, lbToKg);
  all([["500", 500], ["1,250", 1250], ["1.250", "unclear"], ["567,5", 567.5], ["5", "low"], ["2500", "high"]], kg);
});
test("a decimal with three places is taken only when thousands makes no sense in that box", () => {
  all([["1.350", 1.35], ["1,350", "unclear"], ["1.35", 1.35], ["1,35", 1.35], ["0.125", 0.125], ["0,125", 0.125], [".5", 0.5], [",5", 0.5], ["2.", 2]], { min: 0, max: 5 });
  all([["2.500", "unclear"], ["2,500", "unclear"], ["2,5", 2.5], ["0", 0]], CARGO_LB);
});
test("no range given: both readings could be meant, so ask", () => { all([["1,250", "unclear"], ["1.250", "unclear"], ["1,250,000", 1250000], ["1.250.000", 1250000], ["1.250.000,5", 1250000.5]]); });
test("whole numbers", () => { all([["12", 12], ["1,250", 1250], ["1.250", "unclear"], ["1.5", "whole"], ["1,5", "whole"]], { min: 1, max: 5000, whole: true }); });
test("no answer until it is clear, and plain words that say why", () => {
  assert.ok(Number.isNaN(numberIn("1.250", HORSE_LB))); assert.ok(Number.isNaN(numberIn("", HORSE_LB))); assert.equal(numberIn("1,250", HORSE_LB), 1250);
  assert.equal(numberProblem("", HORSE_LB), ""); assert.equal(numberProblem("1250", HORSE_LB), ""); assert.equal(numberProblem("1.250", HORSE_LB), WHY_WORDS.unclear);
});
