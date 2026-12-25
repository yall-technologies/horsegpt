// Two people edit one horse from old copies of the form: nobody's change is lost.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeEdit } from "../../lib/merge-edit.ts";

const was = { color: "Bay", dam: null, foal_year: 2019, markings: "Star" };

test("changes to different fields are both kept", () => {
  const r = mergeEdit(was, { ...was, foal_year: "2019", dam: "Sample Mare" }, { ...was, color: "Brown" });
  assert.deepEqual(r, { patch: { dam: "Sample Mare" }, clashes: [] });
});

test("the same field changed two ways is a clash, and is not written", () => {
  const r = mergeEdit(was, { ...was, color: "Buckskin", markings: null }, { ...was, color: "Brown" });
  assert.deepEqual(r, { patch: { markings: null }, clashes: ["color"] });
});

test("both typing the same thing, or changing nothing, writes nothing", () => {
  assert.deepEqual(mergeEdit(was, { ...was, color: "Brown" }, { ...was, color: "Brown" }), { patch: {}, clashes: [] });
  assert.deepEqual(mergeEdit(was, was, { ...was, color: "Brown" }), { patch: {}, clashes: [] });
});
