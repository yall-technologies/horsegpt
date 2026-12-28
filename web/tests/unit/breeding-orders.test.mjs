// Which semen order buttons each side gets, and the paper rules.   node --test tests/unit/breeding-orders.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { movesFor } from "../../src/features/breeding-stallions/domain/order-words.ts";
import { certificateBlockers, isLate } from "../../src/features/breeding-stallions/domain/contract-words.ts";

const EXPECTED = {
  stallion: { asked: ["accepted", "declined"], accepted: ["shipped"], shipped: ["arrived", "container_back"], arrived: ["container_back"], declined: [], cancelled: [] },
  mare: { asked: ["cancelled"], accepted: ["cancelled"], shipped: ["arrived"], arrived: [], declined: [], cancelled: [] },
};

test("every state for both sides", () => {
  for (const [side, states] of Object.entries(EXPECTED)) {
    for (const [state, moves] of Object.entries(states)) assert.deepEqual(movesFor(side, state, false), moves, `${side} ${state}`);
  }
});

test("a container that is back can't come back again", () => {
  assert.deepEqual(movesFor("stallion", "shipped", true), ["arrived"]);
  assert.deepEqual(movesFor("stallion", "arrived", true), []);
});

test("certificate waits for the foal and the fee", () => {
  assert.equal(certificateBlockers({ status: "bred", foaledOn: null, feeCents: 100, paidCents: 0 }).length, 2);
  assert.deepEqual(certificateBlockers({ status: "foaled", foaledOn: "2027-03-01", feeCents: null, paidCents: null }), []);
});

test("a contract is late only while it waits past the limit", () => {
  assert.equal(isLate("sent", 3, 2), true);
  assert.equal(isLate("sent", 2, 2), false);
  assert.equal(isLate("signed", 9, 2), false);
});
