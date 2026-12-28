// Unit tests for the plain words on legal letters and hidden things.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { humanWords, letterFields, letterKind, letterStatus } from "../../src/features/admin-support/domain/legal-letter.ts";
import { canPutBack, hiddenKind, hiddenReason, isRowId } from "../../src/features/admin-support/domain/hidden-reason.ts";

test("kinds and statuses read as words, even new ones", () => {
  assert.equal(letterKind("copyright"), "Copyright notice");
  assert.equal(letterKind("court_order"), "Court order");
  assert.equal(letterStatus("in_review"), "In review");
  assert.equal(humanWords("replyBy_date"), "Reply by date");
});

test("fields get labels in form order, picked codes become words, empty ones are dropped", () => {
  const f = letterFields({ details: "", type: "delete", name: "Sample Rider", good_faith: true }, { type: { delete: "Delete my information" } });
  assert.deepEqual(f.map((x) => [x.label, x.value]), [
    ["Name", "Sample Rider"], ["What they picked", "Delete my information"], ["Ticked the good-faith statement", "Yes"],
  ]);
});

test("an unknown field never shows raw data", () => {
  const [f] = letterFields({ extra_info: { first_note: "a", gone: null, list: ["b", "c"] } });
  assert.equal(f.label, "Extra info");
  assert.equal(f.value, "First note: a; List: b, c");
  assert.deepEqual(letterFields(null), []);
});

test("only web and in-app addresses become links", () => {
  const links = (page) => letterFields({ page })[0].href;
  assert.equal(links("https://example.test/a"), "https://example.test/a");
  assert.equal(links("/horses/sample"), "/horses/sample");
  assert.equal(links("//example.test"), null);
  assert.equal(links("javascript:alert(1)"), null);
});

test("hidden things are described in words and only some can be put back", () => {
  assert.equal(hiddenKind("group_post"), "Group post");
  assert.equal(hiddenReason("spam"), "It looked like spam or a scam.");
  assert.equal(hiddenReason("zzz"), "Staff decided it shouldn't be shown.");
  assert.equal(canPutBack("comment"), true);
  assert.equal(canPutBack("message"), false);
  assert.equal(isRowId("not-an-id"), false);
});
