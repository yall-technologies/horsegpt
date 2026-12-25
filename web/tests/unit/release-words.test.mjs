import test from "node:test";
import assert from "node:assert/strict";
import { releaseWords } from "../../src/features/plans-billing/domain/release-words.ts";

test("every answer the database gives has its own words, and anything else says nothing was sent", () => {
  const all = ["released", "held", "frozen", "used", "over_limit"].map(releaseWords);
  assert.equal(new Set(all).size, all.length);
  for (const odd of [null, undefined, "??"]) assert.match(releaseWords(odd), /Nothing was sent/);
  assert.ok(!all.some((w) => /Nothing was sent/.test(w)));
});
