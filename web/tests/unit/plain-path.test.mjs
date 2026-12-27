import assert from "node:assert/strict";
import { test } from "node:test";
import { plainPath } from "../../src/core/supabase/plain-path.ts";

test("ordinary file addresses are plain", () => {
  for (const p of ["a/b.jpg", "a/b..c.jpg", "a/.hidden", "a/b/run 1 (2).mp4", "a/ünï.pdf", "horse/1/training/x.mp4"]) assert.equal(plainPath(p), true, p);
});

test("steps, codes and hidden characters are not", () => {
  for (const p of ["a/../b/c.jpg", "../b", "a/./b", "a/..", "a\\..\\b", "a/%2e%2e/b", "a/%2E./b", "a/.\t./b", "a/b\n.jpg"]) assert.equal(plainPath(p), false, p);
});
