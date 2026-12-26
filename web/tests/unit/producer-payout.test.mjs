// Payout money and the class payout choices.
import { test } from "node:test";
import assert from "node:assert/strict";
import { officePct, placeDollars, riderRest } from "../../src/features/producer-office/domain/payout-money.ts";
import { readClassPayout } from "../../src/features/producer-office/domain/payout-class.ts";

const sum = (a) => a.reduce((x, y) => x + y, 0);
const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

test("places round on the running total and add up to the purse", () => {
  assert.deepEqual(placeDollars(100, [33.3333, 33.3333, 33.3334]), [33, 34, 33]);
  assert.deepEqual(placeDollars(1, [50, 50]), [1, 0]);
  for (const purse of [0, 1, 99, 100_001, 987_654_321]) {
    const each = placeDollars(purse, [20, 15, 13, 11, 10, 8, 6.5, 6, 5.5, 5]);
    assert.equal(sum(each), purse);
    assert.ok(each.every((c) => Number.isInteger(c) && c >= 0));
  }
});

test("office charge percent and the rider's rest", () => {
  assert.equal(officePct(4000, 1000), 25);
  assert.equal(officePct(0, 1000), null);
  assert.equal(riderRest([10, 2.5]), 87.5);
  assert.equal(riderRest([]), 100);
});

test("class payout choices keep today's behavior when empty", () => {
  assert.deepEqual(readClassPayout(form({})).row, { payout_by: "hand", payout_rule_id: null, gaps: null, added_split: null, unfilled: null, judges: 1, score_rule: "sum" });
  const r = readClassPayout(form({ payout_rule: "11111111-1111-4111-8111-111111111111", gaps: "0.5, 0.5, 1", added_split: "even", unfilled: "keep", judges: "3", score_rule: "drop_high_low" })).row;
  assert.equal(r.payout_by, "rule");
  assert.deepEqual(r.gaps, [0.5, 0.5, 1]);
  assert.equal(r.judges, 3);
});

test("class payout choices refuse what the database would", () => {
  for (const bad of [{ gaps: "a" }, { gaps: "0" }, { gaps: "1 1 1 1 1 1" }, { judges: "10" }, { score_rule: "drop_high_low", judges: "2" }, { payout_rule: "x" }]) {
    assert.ok(readClassPayout(form(bad)).error, JSON.stringify(bad));
  }
});
