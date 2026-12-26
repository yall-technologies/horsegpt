// Unit tests for logs kept on the phone with no signal.   node --test tests/unit/stock-outbox.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { keep, readKept, sendKept, writeKept } from "../../src/features/cattle-stock/domain/outbox.ts";

function phone(room = Infinity) {
  let held = null;
  return { getItem: () => held, removeItem: () => { held = null; }, setItem: (_, v) => { if (v.length > room) throw new Error("full"); held = v; } };
}
const line = (at) => ({ kind: "use", at, fields: [["runs", "2"]] });

test("lines go in oldest first, and stop where the signal drops", async () => {
  const p = phone(); for (const at of ["1", "2", "3"]) keep(p, line(at));
  const tried = [];
  const r = await sendKept(p, async (l) => { tried.push(l.at); if (l.at === "2") throw new Error("offline"); return { ok: true, message: "" }; });
  assert.deepEqual([r.sent, r.left.map((l) => l.at), tried], [1, ["2", "3"], ["1", "2"]]);
});

test("a line the server refuses stays with the reason, isn't tried again, and the rest go in", async () => {
  const p = phone(); keep(p, line("1")); keep(p, line("2"));
  const r = await sendKept(p, async (l) => (l.at === "1" ? { ok: false, message: "That animal is sold." } : { ok: true, message: "" }));
  assert.deepEqual([r.sent, r.left.map((l) => l.why)], [1, ["That animal is sold."]]);
  assert.equal((await sendKept(p, async () => assert.fail("tried again"))).sent, 0);
});

test("a line logged while others are being sent is kept", async () => {
  const p = phone(); keep(p, line("1"));
  const r = await sendKept(p, async () => { keep(p, line("new")); return { ok: true, message: "" }; });
  assert.deepEqual(r.left.map((l) => l.at), ["new"]);
});

test("a full phone says so, and a damaged list reads as empty", () => {
  assert.equal(writeKept(phone(5), [line("1")]), false);
  assert.deepEqual(readKept({ getItem: () => "{oops", setItem() {}, removeItem() {} }), []);
});
