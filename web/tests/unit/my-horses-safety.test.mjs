// Halter tag and missing horse forms: what they take, what they refuse, and the words they make.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { alertWord, readAlert } from "../../src/features/my-horses/domain/alert.ts";
import { readFinderNote } from "../../src/features/my-horses/domain/finder-note.ts";
import { callLink, looksLike, tagToken } from "../../src/features/my-horses/domain/tag-view.ts";

const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const today = "2026-05-10";

test("an alert needs a place and a day that has come", () => {
  assert.deepEqual(readAlert(form({ kind: "stolen", seen: "2026-05-09", place: " Sample Creek ", details: "" }), today),
    { ok: true, values: { kind: "stolen", seen_on: "2026-05-09", place: "Sample Creek", details: null } });
  for (const bad of [{ seen: today }, { place: "Creek" }, { place: "Creek", seen: "2026-05-11" }, { place: "Creek", seen: "soon" }]) assert.equal(readAlert(form(bad), today).ok, false);
  assert.equal(readAlert(form({ kind: "made up", seen: today, place: "Creek" }), today).values.kind, "missing");
  assert.equal(alertWord("stolen"), "Stolen");
});

test("a finder's note needs only the note", () => {
  assert.deepEqual(readFinderNote(form({ body: " Found " })), { ok: true, values: { body: "Found", reach: null, place: null } });
  assert.equal(readFinderNote(form({ body: "  ", reach: "555" })).ok, false);
});

test("a tag code is checked before it is looked up", () => {
  assert.equal(tagToken("abcDEF012345_-abcDEF0123"), "abcDEF012345_-abcDEF0123");
  for (const bad of ["short", "has spaces in it which is not ok", "../../../../../etc/passwd", undefined, 7]) assert.equal(tagToken(bad), null);
});

test("what the horse looks like leaves out what isn't known", () => {
  assert.equal(looksLike({ color: "Bay", breed: "Quarter Horse", sex: "Mare", foal_year: 2015 }), "Bay Quarter Horse mare, foaled 2015");
  assert.equal(looksLike({ color: null, breed: null, sex: "unknown", foal_year: null }), "");
  assert.equal(callLink("(801) 555-0100"), "tel:8015550100");
});

test("a tag opens without signing in, and nothing else about horses does", () => {
  const open = [...readFileSync(new URL("../../proxy.ts", import.meta.url), "utf8").match(/const PUBLIC = \[([\s\S]*?)\];/)[1].matchAll(/\/(\^(?:\\.|[^/\\])*)\//g)].map((m) => new RegExp(m[1]));
  const isOpen = (p) => open.some((r) => r.test(p));
  assert.ok(isOpen("/tag/abc"));
  for (const p of ["/horses/missing", "/horses/a-1/safety", "/horses/a-1/poster", "/tags"]) assert.equal(isOpen(p), false, p);
});
