// Bills, budgets and goals: repeat dates (the same answers as the database's money_next_due), the forecast, and what to set aside.
import { test } from "node:test";
import assert from "node:assert/strict";
import { billsDueBy, budgetState, monthlyToSave, nextDue, REPEAT_KEYS } from "../../src/features/money/domain/money-plan.ts";

test("next due day for every way of repeating", () => {
  assert.equal(nextDue("2026-12-28", "none", 28), null);
  assert.equal(nextDue("2026-12-28", "weekly", 28), "2027-01-04");
  assert.equal(nextDue("2026-12-28", "biweekly", 28), "2027-01-11");
  assert.equal(nextDue("2026-12-15", "monthly", 15), "2027-01-15");
  assert.equal(nextDue("2026-11-30", "quarterly", 30), "2027-02-28");
  assert.equal(nextDue("2026-08-31", "twice_a_year", 31), "2027-02-28");
  assert.equal(nextDue("2028-02-29", "yearly", 29), "2029-02-28");
  assert.equal(REPEAT_KEYS.length, 7);
});

test("a bill due on the 31st falls on the last day of a short month and goes back to the 31st", () => {
  const feb = nextDue("2027-01-31", "monthly", 31);
  assert.equal(feb, "2027-02-28");
  assert.equal(nextDue(feb, "monthly", 31), "2027-03-31");
  assert.equal(nextDue("2028-01-31", "monthly", 31), "2028-02-29");
});

test("forecast counts late bills and repeats up to the last day, and stops at repeat until", () => {
  const bill = (over) => ({ amountCents: 10000, dueOn: "2027-01-10", repeats: "none", dueDay: 10, repeatUntil: null, ...over });
  assert.deepEqual(billsDueBy([bill({ dueOn: "2026-12-01" })], "2027-03-10"), { cents: 10000, count: 1 });
  assert.deepEqual(billsDueBy([bill({ repeats: "monthly" })], "2027-03-10"), { cents: 30000, count: 3 });
  assert.deepEqual(billsDueBy([bill({ repeats: "monthly" })], "2027-03-09"), { cents: 20000, count: 2 });
  assert.deepEqual(billsDueBy([bill({ repeats: "monthly", repeatUntil: "2027-02-10" })], "2027-12-31"), { cents: 20000, count: 2 });
  assert.deepEqual(billsDueBy([bill({ dueOn: "2027-04-01" })], "2027-03-10"), { cents: 0, count: 0 });
});

test("budgets are over, nearly used or on track", () => {
  assert.equal(budgetState(10001, 10000, 90), "over");
  assert.equal(budgetState(10000, 10000, 90), "near");
  assert.equal(budgetState(9000, 10000, 90), "near");
  assert.equal(budgetState(8999, 10000, 90), "under");
});

test("what to set aside each month to make the date", () => {
  assert.equal(monthlyToSave(120000, 0, "2027-06-30", "2026-12-26"), 20000);
  assert.equal(monthlyToSave(100000, 0, "2027-03-01", "2026-12-26"), 33334);
  assert.equal(monthlyToSave(50000, 10000, "2026-12-31", "2026-12-26"), 40000);
  assert.equal(monthlyToSave(50000, 50000, "2027-06-30", "2026-12-26"), null);
  assert.equal(monthlyToSave(50000, 0, "2026-01-01", "2026-12-26"), null);
  assert.equal(monthlyToSave(50000, 0, null, "2026-12-26"), null);
});
