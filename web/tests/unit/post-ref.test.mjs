import { test } from "node:test";
import assert from "node:assert/strict";
import { postRef } from "../../src/features/corral/domain/post-ref.ts";

test("sharing the same post again keeps its ID; changed words are a new post", () => {
  let made = 0;
  const fresh = () => `id-${++made}`;
  const first = postRef({}, [["body", "Hello"], ["media_kind", "none"]], fresh);
  assert.equal(postRef(first, [["body", "Hello"], ["media_kind", "none"]], fresh).ref, first.ref);
  assert.notEqual(postRef(first, [["body", "Hello again"], ["media_kind", "none"]], fresh).ref, first.ref);
});
