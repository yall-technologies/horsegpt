// A rider's totals come from every result, or the page says it couldn't count them (lib/read-all.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readAll, readCounted } from "../../lib/read-all.ts";

const listOf = (n) => async (limit, offset) => ({ ok: true, data: Array.from({ length: Math.max(0, Math.min(limit, n - offset)) }, (_, i) => offset + i) });

test("a rider with more than 5,000 results gets all of them", async () => {
  const r = await readAll(listOf(6075), 500, 50_000);
  assert.equal(r.data.length, 6075);
  assert.equal(new Set(r.data).size, 6075);
  assert.equal((await readAll(listOf(1000), 500, 50_000)).data.length, 1000);
});

test("too many to read, or a chunk that fails, is said out loud and never shown as a short total", async () => {
  assert.equal((await readAll(listOf(2000), 500, 2000)).ok, false);
  const broken = async (limit, offset) => (offset ? { ok: false, error: "down", offline: true } : listOf(900)(limit, offset));
  assert.deepEqual(await readAll(broken, 500, 5000), { ok: false, error: "down", offline: true });
});

const counted = (n, said = n) => async (limit, offset) => {
  const r = await listOf(n)(limit, offset);
  return { ok: true, data: r.data.map((i) => ({ i, total: said })) };
};

test("a big show gives every run once and in order", async () => {
  for (const n of [0, 1, 500, 501, 8038]) {
    const r = await readCounted(counted(n), 500);
    assert.deepEqual(r.data.map((x) => x.i), Array.from({ length: n }, (_, i) => i));
  }
});

test("a show that comes back short is an error, never a short list", async () => {
  assert.equal((await readCounted(counted(900, 1200), 500)).ok, false);
  const broken = async (limit, offset) => (offset ? { ok: false, error: "down", offline: true } : counted(900)(limit, offset));
  assert.deepEqual(await readCounted(broken, 500), { ok: false, error: "down", offline: true });
});
