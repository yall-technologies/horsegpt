// StatBook W44: "Updated X ago" wording from the database's age in minutes, and which source a board reads.
import { test } from "node:test";
import assert from "node:assert/strict";
import { boardSource, updatedAgo } from "../../src/features/results-standings/domain/freshness.ts";

test("freshness reads plainly", () => {
  assert.equal(updatedAgo(null), "Not updated yet");
  assert.equal(updatedAgo(0), "Updated just now");
  assert.equal(updatedAgo(1), "Updated 1 minute ago");
  assert.equal(updatedAgo(125), "Updated 2 hours ago");
  assert.equal(updatedAgo(60 * 24 * 3 + 5), "Updated 3 days ago");
});

test("each board reads its own source", () => {
  assert.equal(boardSource("prca_bb"), "prca");
  assert.equal(boardSource("wpra_barrels"), "wpra");
  assert.equal(boardSource("eq_reining"), "equine");
  assert.equal(boardSource("barrel_horses"), "barrel");
});
