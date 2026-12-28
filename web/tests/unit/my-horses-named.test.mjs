// Named ancestor pages and the pedigree picture.
//   node --test tests/unit/my-horses-named.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { chartLayout, fitName } from "../../src/features/my-horses/domain/pedigree-chart.ts";
import { namedPage } from "../../src/features/my-horses/domain/pedigree.ts";

test("a name leads to its page, or to the search while pages are off", () => {
  assert.equal(namedPage("Sample A/B O'Niño"), "/horses/named/Sample%20A%2FB%20O'Ni%C3%B1o");
  assert.equal(namedPage("Sample Sire", false), "/horses?q=Sample%20Sire");
});

test("three, four and five generations fit the picture without overlap", () => {
  for (const depth of [3, 4, 5]) {
    const { width, height, boxes } = chartLayout(depth);
    assert.equal(boxes.length, 2 ** (depth + 1) - 2);
    for (const b of boxes) assert.ok(b.x >= 0 && b.y >= 0 && b.h > 0 && b.x + b.w <= width && b.y + b.h <= height, b.path);
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.path} on ${b.path}`);
    }
    const at = new Map(boxes.map((b) => [b.path, b]));
    assert.ok(at.get("S").y < at.get("D").y, "sire above dam");
    assert.ok(at.get("S").x < at.get("SS").x, "older generations to the right");
  }
});

test("a long name is cut with an ellipsis", () => {
  assert.equal(fitName("Sample Sire", 280, 18), "Sample Sire");
  const cut = fitName("Sample Extraordinarily Long Registered Name Of A Horse", 280, 18);
  assert.ok(cut.endsWith("…") && cut.length < 30, cut);
});
