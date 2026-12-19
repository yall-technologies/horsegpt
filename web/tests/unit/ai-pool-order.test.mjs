// The AI accounts routing rule (core/ai/pool/order.ts): lowest priority number first, then share of traffic.
import { test } from "node:test";
import assert from "node:assert/strict";
import { orderPool } from "../../src/core/ai/pool/order.ts";

const rows = [
  { name: "b2", priority: 2, share: 50 },
  { name: "a1", priority: 1, share: 60 },
  { name: "c1", priority: 1, share: 40 },
  { name: "d3", priority: 3, share: 100 },
];

test("every priority 1 row comes before any priority 2 row, and 3 is last", () => {
  for (let i = 0; i < 50; i++) {
    const order = orderPool(rows).map((r) => r.name);
    assert.deepEqual(order.slice(2), ["b2", "d3"]);
    assert.deepEqual([...order.slice(0, 2)].sort(), ["a1", "c1"]);
  }
});

test("within one priority, the roll picks by share of traffic", () => {
  assert.equal(orderPool(rows, () => 0.59)[0].name, "a1"); // 0.59 * 100 = 59 < 60
  assert.equal(orderPool(rows, () => 0.61)[0].name, "c1"); // 61 lands in c1's 40
});

test("over many answers the split matches the shares", () => {
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let a = 0;
  const runs = 20000;
  for (let i = 0; i < runs; i++) if (orderPool(rows, rand)[0].name === "a1") a++;
  assert.ok(Math.abs(a / runs - 0.6) < 0.02, `a1 led ${a / runs}`);
});

test("a failed try steps to the other account at the same priority, then down", () => {
  const order = orderPool(rows, () => 0).map((r) => r.name);
  assert.deepEqual(order, ["a1", "c1", "b2", "d3"]);
});

test("empty pool gives no tries", () => {
  assert.deepEqual(orderPool([]), []);
});
