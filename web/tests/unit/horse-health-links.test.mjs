// Unit tests for the visitor's side of a shared report.   node --test tests/unit/horse-health-links.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { filesHtml, messagePage, noteHtml, readNote } from "../../src/features/horse-health/domain/link-page.ts";

const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.append(k, v); return f; };
const BAD = `"><script>alert(1)</script>`;

test("nothing a visitor or an owner typed can become part of the page", () => {
  for (const html of [filesHtml([BAD]), noteHtml(BAD, { name: BAD, clinic: BAD, body: BAD }), messagePage(BAD, BAD)]) assert.doesNotMatch(html, /<script/);
});
test("photos open by their number, never by where they are kept", () => {
  assert.equal(filesHtml([]), "");
  assert.match(filesHtml(["X-ray"]), /href="\?file=0"[^>]*>X-ray</);
});
test("a note needs a name and words, and is cut at the most it can hold", () => {
  assert.equal(readNote(form({ name: "Dr. Sample", note: " " })).ok, false);
  assert.equal(readNote(form({ name: "", note: "All good" })).ok, false);
  const got = readNote(form({ name: " Dr. Sample ", clinic: "Sample Vet", note: "x".repeat(9000) }));
  assert.equal(got.ok, true);
  assert.deepEqual([got.note.name, got.note.clinic, got.note.body.length], ["Dr. Sample", "Sample Vet", 3000]);
});
