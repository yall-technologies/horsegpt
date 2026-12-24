import { test } from "node:test";
import assert from "node:assert/strict";
import { withSpelling } from "../../lib/spelling-core.ts";

const shelf = { "copper lantern": ["Copper Lantern"], bramwell: ["Hollis Bramwell"] };
const search = async (q) => shelf[q.toLowerCase()] ?? [];
const empty = (rows) => rows.length === 0;
const never = async () => assert.fail("no suggestion was needed");

test("a search that finds something never asks for spellings", async () => {
  assert.deepEqual(await withSpelling("Copper Lantern", search, empty, never), { found: ["Copper Lantern"], spelling: null });
});

test("a mistyped search shows the first close spelling that finds something, and says which", async () => {
  const out = await withSpelling("Coper Lantren", search, empty, async () => ["coper lantern", "copper lantern", "bramwell"]);
  assert.deepEqual(out, { found: ["Copper Lantern"], spelling: "copper lantern" });
});

test("no close spelling: the empty answer stays, with nothing claimed", async () => {
  assert.deepEqual(await withSpelling("zzqx", search, empty, async () => []), { found: [], spelling: null });
  assert.deepEqual(await withSpelling("zzqx", search, empty, async () => ["also nothing"]), { found: [], spelling: null });
});

test("one or two letters are too few to guess from", async () => {
  assert.deepEqual(await withSpelling("zz", search, empty, never), { found: [], spelling: null });
});
