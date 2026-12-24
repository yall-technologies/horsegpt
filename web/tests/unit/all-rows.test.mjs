import assert from "node:assert/strict";
import { test } from "node:test";
import { loadAllRows } from "../../src/core/data/all-rows.ts";

const table = (size) => Array.from({ length: size }, (_, i) => i);

// A server that never gives more than `limit` rows, whatever is asked for.
const server = (rows, limit) => async (from, to) => ({ rows: rows.slice(from, Math.min(to + 1, from + limit)), state: "ok" });

test("a list longer than the server's limit comes back whole and in order", async () => {
  for (const [size, limit] of [[0, 1000], [1, 1000], [909, 1000], [1000, 1000], [1038, 1000], [2000, 1000], [2500, 300]]) {
    const got = await loadAllRows(server(table(size), limit));
    assert.deepEqual(got, { rows: table(size), state: "ok" }, `${size} rows, limit ${limit}`);
  }
});

test("a page that fails fails the list, so part of it is never shown as all of it", async () => {
  const ok = server(table(1500), 1000);
  const got = await loadAllRows(async (from, to) => (from === 0 ? ok(from, to) : { rows: [], state: "error" }));
  assert.deepEqual(got, { rows: [], state: "error" });
});
