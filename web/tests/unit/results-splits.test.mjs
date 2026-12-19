// StatBook W42: split times typed or pasted from the timer; times must go up; gaps between splits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSplits, splitGaps } from "../../src/features/results-standings/domain/splits.ts";

test("labelled splits from one line, with the time since the one before", () => {
  const s = parseSplits("1st barrel 4.10, 2nd barrel 8.32, 3rd barrel 12.05, finish 15.21");
  assert.deepEqual(s?.map((x) => x.label), ["1st barrel", "2nd barrel", "3rd barrel", "finish"]);
  assert.deepEqual(splitGaps(s ?? []).map((x) => x.gap), [4.1, 4.22, 3.73, 3.16]);
});

test("bare times one per line get numbered labels", () => {
  assert.deepEqual(parseSplits("4.1\n8.3\n15.2")?.map((x) => x.label), ["Split 1", "Split 2", "Split 3"]);
});

test("times that go down, words without a time, empty text and too many splits are refused", () => {
  assert.equal(parseSplits("a 8.1, b 4.2"), null);
  assert.equal(parseSplits("first barrel"), null);
  assert.equal(parseSplits(""), null);
  assert.equal(parseSplits(Array.from({ length: 21 }, (_, i) => String(i + 1)).join(",")), null);
});
