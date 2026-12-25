// Scratched horses and no shows are out, not runs (lib/division-words.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { neverRan } from "../../lib/division-words.ts";

test("a scratched horse or a no show never ran; a no time did", () => {
  assert.deepEqual(["SCR", "scr", "NS", "N/S", "NT", "DQ", "-", "1D", null].map(neverRan), [true, true, true, true, false, false, false, false, false]);
});
