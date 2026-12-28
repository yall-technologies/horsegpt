// Unit tests for the Tools area: barrel race payout, NBHA standard and side pot.
// node --test tests/unit/tools-payout.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { barrelPayout, divisionMoney, nbhaPlan, usd } from "../../src/features/tools/domain/payout.ts";
import { sidePot } from "../../src/features/tools/domain/side-pot.ts";
import { TOOLS_DEFAULTS } from "../../src/features/tools/config/tools-defaults.ts";

const total = (xs) => xs.reduce((a, b) => a + b, 0);

test("payout: 80 entries x $50 + $2,000 added, the show office's usual 4D split of 35/30/20/15", () => {
  const r = barrelPayout({ entries: 80, entryFee: 50, addedMoney: 2000, divisions: 4, placePcts: [40, 30, 20, 10] });
  assert.ok(!("error" in r));
  assert.equal(r.purseCents, 600000);
  assert.deepEqual(r.divisions.map((d) => d.totalCents), [210000, 180000, 120000, 90000]);
  assert.deepEqual(r.divisions[0].places.map((p) => p.cents), [84000, 63000, 42000, 21000]);
  assert.ok(r.assumptions.some((a) => /100%/.test(a)));
  assert.ok(r.assumptions.some((a) => /35\/30\/20\/15 for 4 divisions/.test(a)));
  assert.equal(total(r.divisions.flatMap((d) => d.places).map((p) => p.cents)), r.purseCents);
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

test("NBHA standard: shares and places come from the settings", () => {
  const { nbha } = TOOLS_DEFAULTS;
  assert.deepEqual(nbhaPlan(nbha, 4, 12), { divisionPcts: [35, 30, 20, 15], placePcts: [100] });
  assert.deepEqual(nbhaPlan(nbha, 4, 13).placePcts, [60, 40]);
  assert.deepEqual(nbhaPlan(nbha, 3, 61), { divisionPcts: [50, 30, 20], placePcts: [30, 25, 20, 15, 10] });
  assert.equal(nbhaPlan(nbha, 3, 5000).placePcts.length, 10);
  assert.deepEqual(nbhaPlan(nbha, 5, 100), { divisionPcts: [30, 25, 20, 15, 10], placePcts: null });
  assert.equal(nbhaPlan(nbha, 2, 100), null);
});

test("every cent of the purse is paid, whatever the entry count", () => {
  const { nbha } = TOOLS_DEFAULTS;
  for (const divisions of [3, 4, 5]) {
    for (let entries = 1; entries <= 400; entries++) {
      const plan = nbhaPlan(nbha, divisions, entries);
      const purse = entries * 3337 + 101;
      const out = divisionMoney(purse, plan.divisionPcts, plan.placePcts ?? [40, 30, 20, 10]);
      assert.equal(total(out.map((d) => d.cents)), purse);
      for (const d of out) {
        assert.equal(total(d.places.map((p) => p.cents)), d.cents);
        assert.ok(d.places.every((p) => Number.isInteger(p.cents) && p.cents >= 0));
      }
    }
  }
});

test("side pot: kept and places add up to the money in", () => {
  for (let riders = 1; riders <= 200; riders++) {
    const r = sidePot({ riders, feeCents: 1333, keptPct: 7.5, placePcts: [50, 30, 20] });
    assert.equal(r.kept + total(r.places), r.inCents);
  }
  assert.ok("error" in sidePot({ riders: 5, feeCents: 1000, keptPct: 0, placePcts: [50, 30] }));
  assert.equal(sidePot({ riders: 0, feeCents: 1000, keptPct: 0, placePcts: [100] }), null);
});
