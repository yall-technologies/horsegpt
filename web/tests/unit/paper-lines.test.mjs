import test from "node:test";
import assert from "node:assert/strict";
import { answersFor, inOrder, isUnsure, lineLabel, savedCount } from "../../src/features/uploads-documents/domain/paper-lines.ts";

const line = (id, value, unsure = false) => ({ id, upload_id: "u", grp: "horse", field: "horse.color", label: "Color", value, unsure, quote: null });

test("only changed lines are sent; an emptied box leaves the line out", () => {
  const lines = [line("a", "Bay"), line("b", "Bay"), line("c", "Bay"), line("d", null), line("e", "Bay"), line("f", null)];
  const typed = { a: "Brown", b: "Bay", c: "  ", d: "Dun", f: "" };
  assert.deepEqual(answersFor(lines, typed, { e: true }), [{ id: "a", value: "Brown" }, { id: "c", skip: true }, { id: "d", value: "Dun" }, { id: "e", skip: true }]);
  assert.equal(savedCount(lines, typed, { e: true }), 3);
});

test("lines that need a look come first and labels are plain words", () => {
  assert.deepEqual(inOrder([line("a", "x"), line("b", "x", true), line("c", null)]).map((l) => l.id), ["b", "c", "a"]);
  assert.equal(lineLabel("sire.dam.sire", "Ancestor"), "Sire's dam's sire");
  assert.equal(lineLabel("horse.reg_no", null), "Registration number");
});

test("the percent set in Admin decides which lines ask for a look", () => {
  assert.deepEqual([0.89, 0.9, "0.95"].map((c) => isUnsure(c, 90)), [true, false, false]);
  assert.deepEqual([0.56, 0.57].map((c) => isUnsure(c, 57)), [true, false]);
  assert.equal(isUnsure(0.1, 0), false);
  assert.equal(isUnsure(null, 90), false);
});
