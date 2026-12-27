import assert from "node:assert/strict";
import test from "node:test";
import { landEstimate, onePayment, rentTotals, yearsBack } from "../../src/features/acrebook/domain/land-money.ts";

const today = "2026-12-27", rules = { needed: 3, years: 3 };
const sale = (valued_on, amount_cents, acres, kind = "sale_nearby") => ({ kind, valued_on, amount_cents, acres });

test("the estimate is the middle price an acre of recent sales nearby", () => {
  const sales = [sale("2026-05-01", 100_000, 1), sale("2025-05-01", 900_000, 3), sale("2024-05-01", 1_000_000, 2)];
  const e = landEstimate(sales, 10, today, rules);
  assert.deepEqual([e.used, e.perAcre, e.total, e.low, e.high], [3, 300_000, 3_000_000, 100_000, 500_000]);
  assert.equal(landEstimate([...sales, sale("2026-06-01", 400_000, 1)], 10, today, rules).perAcre, 350_000);
  assert.equal(landEstimate(sales, null, today, rules).total, null);
});
test("old sales, sales to come, other kinds and sales without acres don't count, and too few give no number", () => {
  const e = landEstimate([sale("2026-05-01", 100, 1), sale("2020-05-01", 100, 1), sale("2027-05-01", 100, 1), sale("2026-05-01", 100, 1, "assessed"), sale("2026-05-01", 100, null), sale("2026-05-01", 100, 0)], 10, today, rules);
  assert.deepEqual([e.used, e.perAcre, e.total], [1, null, null]);
  assert.equal(yearsBack("2026-12-27", 3), "2023-12-27");
});
test("late rent and what came in this year", () => {
  const r = (due_on, paid_on, paid_cents = null) => ({ due_on, amount_cents: 1000, paid_on, paid_cents });
  assert.deepEqual(rentTotals([r("2026-12-26", null), r(today, null), r("2026-01-01", "2026-01-02", 900), r("2026-02-01", "2026-02-02"), r("2025-01-01", "2025-01-02")], today), { late: 1, lateCents: 1000, paidCents: 1900 });
});
test("one payment by the acre, the head or the whole place", () => {
  assert.equal(onePayment(1500, "acre", 40), 60_000);
  assert.equal(onePayment(1500, "head", 2.5), 3750);
  assert.equal(onePayment(1500, "flat", 40), 1500);
});
