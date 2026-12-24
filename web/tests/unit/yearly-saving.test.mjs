import { test } from "node:test";
import assert from "node:assert/strict";
import { yearlySavingPercent } from "../../src/features/plans-billing/domain/yearly-saving.ts";

const plan = (monthlyCents, yearlyCents) => ({ monthlyCents, yearlyCents });

test("ten months for twelve is 17 percent, and Free is left out", () => {
  assert.equal(yearlySavingPercent([plan(0, 0), plan(800, 8000), plan(2000, 20000)]), 17);
});
test("the badge never promises more than the worst plan gives", () => {
  assert.equal(yearlySavingPercent([plan(1000, 6000), plan(1000, 11400)]), 5);
});
test("no saving, a dearer year or missing prices show no badge", () => {
  assert.equal(yearlySavingPercent([plan(1000, 12000)]), 0);
  assert.equal(yearlySavingPercent([plan(1000, 13000)]), 0);
  assert.equal(yearlySavingPercent([plan(1000, null), plan(null, 9000)]), 0);
  assert.equal(yearlySavingPercent([]), 0);
});
