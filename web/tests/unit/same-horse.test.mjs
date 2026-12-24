// Unit tests for "Is this the same horse?" (lib/same-horse-core.ts).
//   node --test tests/unit/same-horse.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { matchPercent, otherLine, outcomeKey, readAnswer } from "../../lib/same-horse-core.ts";
import { MESSAGES } from "../../lib/people.ts";

const A = "c0ffee000001", B = "c0ffee000003";

test("only a real answer about two different horses is sent on", () => {
  assert.deepEqual(readAnswer(A, B, "same"), { mine: A, other: B, answer: "same" });
  for (const [m, o, a] of [[A, A, "same"], [A, B, "maybe"], [A, "", "same"], ["x' or 1=1", B, "different"]]) assert.equal(readAnswer(m, o, a), null);
});

test("every outcome has words on the page, and anything else reads as a failure", () => {
  for (const o of ["same", "different", "waiting", "closed"]) {
    assert.ok(MESSAGES[outcomeKey(o)]?.text, o);
    assert.ok(!MESSAGES[outcomeKey(o)].error, o);
  }
  for (const o of [null, undefined, true, "boom"]) assert.equal(outcomeKey(o), "failed");
  assert.equal(MESSAGES.failed.error, true);
});

test("a yes that still waits never says the pages joined", () => {
  assert.match(MESSAGES.horse_waiting.text, /once the other rider or HorseGPT staff agree/);
});

test("the line about the other horse says its results, years and percent", () => {
  const ask = { mine: A, other: B, name: "SAMPLE", my_results: 2, other_results: 1, other_riders: null, first_year: 2019, last_year: 2021, score: 0.77 };
  assert.equal(otherLine(ask), "1 result · 2019 to 2021 · suggested, 77% match");
  assert.equal(otherLine({ ...ask, other_results: 9, last_year: 2019 }), "9 results · 2019 · suggested, 77% match");
  assert.equal(otherLine({ ...ask, other_results: null, first_year: null }), "0 results · suggested, 77% match");
  assert.equal(matchPercent(0.7), "70%");
});
