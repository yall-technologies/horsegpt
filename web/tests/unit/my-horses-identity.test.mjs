// Heights, marks on ID photos, and whether a paper still counts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readHeight } from "../../src/features/my-horses/domain/height.ts";
import { cleanMarks, isSide, markWords } from "../../src/features/my-horses/domain/id-photo.ts";
import { paperState } from "../../src/features/my-horses/domain/paper-state.ts";

test("a height is read in hands or centimeters and refused when no horse is that tall", () => {
  assert.equal(readHeight("15.2", "hh"), 62);
  assert.equal(readHeight(" 14 hh", "hh"), 56);
  assert.equal(readHeight("157", "cm"), 61.8);
  for (const bad of ["15.4", "", "tall", "2", "40"]) assert.equal(readHeight(bad, "hh"), null, bad);
  assert.equal(readHeight("15.2", "cm"), null);
});

test("marks stay on the photo and always have a kind", () => {
  assert.deepEqual(cleanMarks([{ x: -5, y: 140, kind: "Scar", note: "  old wire cut " }, { x: "abc" }, null, "x"]),
    [{ x: 0, y: 100, kind: "Scar", note: "old wire cut" }, { x: 50, y: 50, kind: "Other", note: "" }]);
  assert.deepEqual(cleanMarks("nope"), []);
  assert.equal(markWords({ x: 1, y: 1, kind: "Brand", note: "Lazy J" }), "Brand: Lazy J");
  assert.equal(isSide("left"), true);
  assert.equal(isSide("belly"), false);
});

test("a paper is current, running out, expired or missing", () => {
  const on = (expiresOn) => paperState({ expiresOn }, "2026-05-01", 30).words;
  assert.equal(on("2026-08-01"), "Current");
  assert.equal(on("2026-05-11"), "Runs out in 10 days");
  assert.equal(on("2026-05-01"), "Runs out today");
  assert.equal(on("2026-04-30"), "Expired");
  assert.equal(on(null), "On file, no end date");
  assert.equal(paperState(undefined, "2026-05-01", 30).words, "Missing");
});
