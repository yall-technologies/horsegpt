import { test } from "node:test";
import assert from "node:assert/strict";
import { batches } from "../../src/core/data/batches.ts";

const DOOR_LIMIT = 8000;
const LONGEST_NAME = 60;

test("a long list of names is read in parts, each short enough for a web address, with nothing lost", () => {
  const names = Array.from({ length: 1001 }, (_, i) => `${"n".repeat(LONGEST_NAME - 4)}${String(i).padStart(4, "0")}`);
  const parts = batches(names);
  assert.deepEqual(parts.flat(), names);
  for (const part of parts) assert.ok(encodeURIComponent(part.join(",")).length < DOOR_LIMIT);
  assert.deepEqual(batches([]), []);
});
