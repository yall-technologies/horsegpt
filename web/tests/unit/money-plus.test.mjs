// Money extras: month steps and the words that compare two months.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addMonths, changeWords } from "../../lib/money-plus.ts";

test("addMonths crosses year ends", () => {
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2026-03", -12), "2025-03");
});

test("change words", () => {
  assert.equal(changeWords(150, 100), "up 50%");
  assert.equal(changeWords(50, 100), "down 50%");
  assert.equal(changeWords(5, 0), "nothing to compare");
  assert.equal(changeWords(100, 100), "same");
});
