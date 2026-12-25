// Money is worked in whole cents: typed amounts are read digit by digit and every split adds up to the total.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { centsAboveZero, typedCents } from "../../src/core/money/cents.ts";
import { percentOf, splitByShares, splitFirstTakesRest } from "../../src/core/money/split.ts";
import { splitCents } from "../../src/features/money/domain/coowner-splits.ts";
import { splitCents as splitPurse } from "../../lib/producer-core.ts";

const sum = (parts) => parts.reduce((a, b) => a + b, 0);

test("a typed amount is read to the cent, and anything else is refused, never guessed", () => {
  for (const [typed, cents] of [["$1,250.50", 125050], ["45.5", 4550], ["1.15", 115], ["0", 0], ["", null], [null, null],
    ["abc", "bad"], ["12.345", "bad"], ["-5", "bad"], ["1e5", "bad"], ["99999999999.99", 9999999999999]]) assert.equal(typedCents(typed), cents, String(typed));
  assert.equal(centsAboveZero("0"), null);
  assert.equal(centsAboveZero("8.29"), 829);
});

test("a percent of a purse is exact where plain fractions drop a penny", () => {
  assert.equal(Math.floor((1_623_000 * 66.6) / 100), 1_080_917, "plain fractions no longer lose this penny");
  assert.equal(percentOf(1_623_000, 66.6), 1_080_918);
  assert.equal(percentOf(480_000, 33.26), 159_648);
  assert.deepEqual(splitPurse(1_623_000, [33.4, 66.6]), [542_082, 1_080_918]);
});

test("50,000 splits all add up to the total, with no part below zero", () => {
  let seed = 7;
  const next = (most) => (seed = (seed * 48271) % 2147483647) % most;
  for (let i = 0; i < 50_000; i++) {
    const total = next(500_000_000);
    const shares = Array.from({ length: 1 + next(8) }, () => 1 + next(10_000));
    const parts = splitByShares(total, shares);
    assert.equal(sum(parts), total, `${total} by ${shares}`);
    const percents = shares.map((s) => Math.floor((s * 10_000) / sum(shares)) / 100);
    assert.equal(sum(splitFirstTakesRest(total, percents)), total, `${total} at ${percents}`);
    if (parts.some((p) => p < 0)) assert.fail(`a part below zero: ${total} by ${shares}`);
  }
});

test("three co-owners of $100.00 get all of it", () => {
  const owner = (ownerUuid) => ({ ownerUuid, validFrom: "2026-01-01", validTo: null, shareBps: 3333 });
  assert.deepEqual(splitCents(10_000, ["a", "b", "c"].map(owner), "2026-02-01").map((p) => p.cents), [3334, 3333, 3333]);
  assert.deepEqual(splitByShares(500, []), []);
});

test("no screen or action turns typed dollars into cents its own way", () => {
  const root = new URL("../..", import.meta.url).pathname;
  const files = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : /\.tsx?$/.test(f.name) ? [join(dir, f.name)] : []));
  const own = ["app", "components", "lib", "src"].flatMap(files).filter((f) => /Number\([^\n]*replace\(\/\[[^\n]*\$[^\n]*\* ?100\b/.test(readFileSync(join(root, f), "utf8")));
  assert.deepEqual(own, []);
});
