// A paper's result and the Coggins record of the same test day (domain/coggins-record.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { recordSaysOther, recordToFill } from "../../src/features/uploads-documents/domain/coggins-record.ts";

const kept = (result, id = "a", date = "2026-11-02") => ({ id, date, result });

test("a record with no result, or an unsure one, takes the better paper's result", () => {
  assert.equal(recordToFill([kept(null)], "negative"), "a");
  assert.equal(recordToFill([kept("pending")], "positive"), "a");
});

test("a record that has a result is never written over, and a paper with no result fills nothing", () => {
  assert.equal(recordToFill([kept("negative")], "positive"), null);
  assert.equal(recordToFill([kept(null), kept("Negative", "b")], "positive"), null);
  assert.equal(recordToFill([kept(null)], ""), null);
  assert.equal(recordToFill([], "negative"), null);
});

test("the member is asked only when the record of the same day says something else", () => {
  assert.equal(recordSaysOther([kept("negative")], "2026-11-02", "Positive"), "negative");
  assert.equal(recordSaysOther([kept("POSITIVE")], "2026-11-02", "Non reactive"), "positive");
  assert.equal(recordSaysOther([kept("negative")], "2026-11-02", "NEGATIVE"), "");
  assert.equal(recordSaysOther([kept(null)], "2026-11-02", "positive"), "");
  assert.equal(recordSaysOther([kept("negative", "a", "2025-11-02")], "2026-11-02", "positive"), "");
  assert.equal(recordSaysOther([kept("negative")], "2026-11-02", null), "");
});
