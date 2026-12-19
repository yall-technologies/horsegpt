// My Horses W12 (S05): pedigree reports from the 3-generation tree.
import { test } from "node:test";
import assert from "node:assert/strict";
import { commonAncestors, femaleFamily } from "../../src/features/my-horses/domain/pedigree-reports.ts";

test("an ancestor on both sides is a common ancestor; UNKNOWN never counts", () => {
  const rows = [["S", "Test Sire"], ["SS", "Test Grand"], ["DS", "test  grand"], ["SD", "UNKNOWN"], ["DD", "UNKNOWN"], ["D", "Test Dam"]];
  assert.deepEqual(commonAncestors(rows), [{ name: "Test Grand", paths: ["DS", "SS"] }]);
});

test("female family follows the dam line only", () => {
  assert.deepEqual(femaleFamily([["D", "Test Dam"], ["DD", "Test Granddam"], ["DS", "Test Grandsire"], ["DDD", null]]), ["Test Dam", "Test Granddam"]);
});
