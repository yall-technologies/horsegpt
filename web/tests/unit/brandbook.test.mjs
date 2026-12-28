// Unit tests for a drawn brand and its renewal day.   node --test tests/unit/brandbook.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { pathOf, readDrawing } from "../../src/features/brandbook/domain/drawing.ts";
import { renewalOf } from "../../src/features/brandbook/domain/renewal.ts";
import { PAD } from "../../src/features/brandbook/config/limits.ts";

test("a drawing keeps whole points inside the box and nothing else", () => {
  assert.deepEqual(readDrawing("[[[1.4,2.6],[-1,5],[\"a\",3],[9,9]],[],\"x\"]"), [[[1, 3], [9, 9]]]);
  for (const bad of ["", "null", "{", "[]", "[[[99999,1]]]"]) assert.equal(readDrawing(bad), null);
  const many = JSON.stringify(Array.from({ length: PAD.strokes + 5 }, () => Array.from({ length: PAD.points }, () => [1, 1])));
  const got = readDrawing(many);
  assert.ok(got.length <= PAD.strokes && got.flat().length <= PAD.points);
  assert.equal(pathOf([[1, 2], [3, 4]]), "M1 2 L3 4");
  assert.equal(pathOf([[1, 2]]), "M1 2 h0.01");
});

test("a registration has run out the day after its last day, and is due soon inside the notice", () => {
  const at = (d) => renewalOf(d, "2026-12-10", "2027-01-09");
  assert.equal(at(null), null);
  assert.deepEqual([at("2026-12-09").late, at("2026-12-10").late, at("2026-12-10").soon, at("2027-01-09").soon, at("2027-01-10").soon], [true, false, true, true, false]);
});
