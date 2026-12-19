// StatBook W43: movement since the last snapshot and the qualification line.
import { test } from "node:test";
import assert from "node:assert/strict";
import { movement, moveWords } from "../../src/features/results-standings/domain/movement.ts";

test("up, down, same and new against the last snapshot; inside the line", () => {
  const now = [{ rank: 1, name: "SAMPLE B", ref: "b" }, { rank: 2, name: "SAMPLE A", ref: "a" }, { rank: 3, name: "SAMPLE C", ref: "c" }, { rank: 4, name: "SAMPLE NEW", ref: null }];
  const before = [{ rank: 1, name: "SAMPLE A", ref: "a" }, { rank: 2, name: "SAMPLE B", ref: "b" }, { rank: 3, name: "SAMPLE C", ref: "c" }];
  const m = movement(now, before, 2);
  assert.deepEqual(m.map(moveWords), ["up 1", "down 1", "same", "new"]);
  assert.deepEqual(m.map((x) => x.inside), [true, true, false, false]);
});

test("no qualification line means no inside or outside", () => {
  assert.equal(movement([{ rank: 1, name: "X", ref: null }], [], null)[0].inside, null);
});
