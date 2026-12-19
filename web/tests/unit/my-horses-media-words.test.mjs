// My Horses W12 (S23): video lengths in the Photos and video grid.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lengthWords } from "../../src/features/my-horses/domain/media-words.ts";

test("video lengths read like a clock", () => {
  assert.equal(lengthWords(5), "0:05");
  assert.equal(lengthWords(65), "1:05");
  assert.equal(lengthWords(3725), "1:02:05");
  assert.equal(lengthWords(-3), "0:00");
});
