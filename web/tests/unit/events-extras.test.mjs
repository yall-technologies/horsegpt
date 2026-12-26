// Events and Entries extras: the season budget and the hand-off to another show's entry page.
import assert from "node:assert/strict";
import test from "node:test";
import { budgetSums, isBudget, isBudgetYear } from "../../src/features/events-entries/domain/budget.ts";
import { handOffLines, handOffText, webAddress } from "../../src/features/events-entries/domain/hand-off.ts";

test("budget: what is left, how far over, and a bar that stops at full", () => {
  assert.deepEqual(budgetSums(2500, 10000), { left: 7500, over: 0, percent: 25 });
  assert.deepEqual(budgetSums(12000, 10000), { left: 0, over: 2000, percent: 100 });
  assert.deepEqual(budgetSums(10000, 10000), { left: 0, over: 0, percent: 100 });
  assert.equal(isBudget(1), true);
  assert.equal(isBudget(0), false);
  assert.equal(isBudget(null), false);
  assert.equal(isBudgetYear(2027), true);
  assert.equal(isBudgetYear(1999), false);
});

test("hand-off: only known details, one per line", () => {
  const lines = handOffLines({ rider: " Sam Sample ", horse: "Dolly", className: "", show: "Sample Creek Days", dates: "Jan 9, 2027", registration: null, foalYear: 2018 });
  assert.equal(handOffText(lines), "Rider: Sam Sample\nHorse: Dolly\nShow: Sample Creek Days\nDates: Jan 9, 2027\nFoal year: 2018");
});

test("hand-off: only web addresses open", () => {
  assert.equal(webAddress("https://example.com/enter"), "https://example.com/enter");
  assert.equal(webAddress("javascript:alert(1)"), null);
  assert.equal(webAddress(null), null);
});
