// The come-back report's words: a share only when there is somebody to count.
import { test } from "node:test";
import assert from "node:assert/strict";
import { backOn, dayWords, shareWords } from "../../src/features/admin-support/domain/come-back-words.ts";

test("a share shows both numbers, and nobody to count is too early, not zero", () => {
  assert.equal(shareWords(3, 12), "3 of 12 (25%)");
  assert.equal(shareWords(0, 1200), "0 of 1,200 (0%)");
  assert.equal(shareWords(0, 0), "Too early");
});

test("days read as words, and a day without rows counts nobody", () => {
  assert.deepEqual([1, 7, 30].map(dayWords), ["The next day", "After 7 days", "After 30 days"]);
  assert.deepEqual(backOn([], 7), { day: 7, could: 0, on_day: 0, later: 0 });
});
