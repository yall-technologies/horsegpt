// Unit tests for the visitor's side of a shared report.   node --test tests/unit/horse-health-links.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { filesHtml, messagePage, noteHtml, readNote } from "../../src/features/horse-health/domain/link-page.ts";
import { snapshotHtml } from "../../lib/care-share.ts";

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

test("a shared report shows dates the way people write them, and escapes the column names it repeats on a phone", () => {
  const html = snapshotHtml({ meta: { title: "Sample", sections: [], made: "", expires: "", subtitle: "", files: [] },
    tables: [{ key: "vaccines", label: "Vaccines", columns: ["Date", BAD], rows: [["2026-12-19", "Due 2027-12-19, lot 2026-99-99"]] }] });
  assert.match(html, />Dec 19, 2026</);
  assert.match(html, />Due Dec 19, 2027, lot 2026-99-99</);
  assert.doesNotMatch(html, /<script/);
});
