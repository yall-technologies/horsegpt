import assert from "node:assert/strict";
import { test } from "node:test";
import { claimHistoryNote, claimHistoryWords } from "../../lib/claim-history-words.ts";

test("a claim's history never shows a raw word from the database", () => {
  const sent = ["filed", "open", "accepted", "rejected", "done", "withdrawn", "vote", "appealed", "appeal_filed", "producer_agree", "producer_disagree", "producer_note", "trust_t1", "something_new"];
  for (const word of sent) assert.match(claimHistoryWords(word), /^[A-Z][^_]*$/, word);
});

test("an appeal doesn't show the new claim's id, and other notes stay", () => {
  assert.equal(claimHistoryNote("appealed", "0a1b"), null);
  assert.equal(claimHistoryNote("rejected", "The photo was blurry"), "The photo was blurry");
});
