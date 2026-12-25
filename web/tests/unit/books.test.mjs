import test from "node:test";
import assert from "node:assert/strict";
import { booksWords, offBy, problemWords } from "../../src/features/admin-support/domain/books.ts";

const now = Date.parse("2026-12-25T12:00:00Z");
const check = (hoursAgo, problems) => ({ checked_at: new Date(now - hoursAgo * 3_600_000).toISOString(), entries: 4, problems, detail: [] });

test("the tile says what the last check found", () => {
  assert.equal(booksWords(check(2, 0), now), "Everything adds up");
  assert.equal(booksWords(check(2, 3), now), "3 to look at");
});

test("a check that stopped running never reads as good news", () => {
  assert.equal(booksWords(null, now), "Not checked yet");
  assert.equal(booksWords(check(26, 0), now), "Everything adds up");
  assert.equal(booksWords(check(28, 0), now), "Last night's check didn't run");
});

test("amounts and problems are said in plain words", () => {
  assert.equal(offBy(-125050), "$1,250.50");
  assert.equal(problemWords("refund_not_booked"), "A refund isn't in the books");
  assert.equal(problemWords("something_new"), "Something doesn't add up");
});
