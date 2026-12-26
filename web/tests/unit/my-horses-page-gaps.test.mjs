import test from "node:test";
import assert from "node:assert/strict";
import { pageGaps } from "../../src/features/my-horses/domain/page-gaps.ts";

const full = { photo: true, foaled: true, sex: true, color: true, parents: 2, number: true, about: true };

test("a finished page has nothing left, and one parent still counts as missing", () => {
  assert.deepEqual(pageGaps(full), []);
  assert.deepEqual(pageGaps({ ...full, parents: 1 }).map((g) => g.key), ["parents"]);
});

test("the photo comes first", () => {
  assert.equal(pageGaps({ ...full, photo: false, about: false })[0].key, "photo");
});
