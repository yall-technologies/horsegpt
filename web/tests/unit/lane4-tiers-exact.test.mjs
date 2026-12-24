import test from "node:test";
import assert from "node:assert/strict";
import { accrueFourTiers } from "../../src/features/plans-billing/domain/lane4-tiers.ts";

test("four levels always add up to the whole pool", () => {
  for (let cents = 1; cents <= 2000; cents++) {
    const rows = accrueFourTiers(cents, 10_000, [4000, 3000, 2000, 1000], ["a", "b", "c", "d"]);
    assert.equal(rows.reduce((sum, row) => sum + row.cents, 0), cents);
  }
});
