import { test } from "node:test";
import assert from "node:assert/strict";
import { saleLine, saleRefusal, saleSide, saleSteps } from "../../src/features/marketplace/domain/order-release.ts";

const order = (over = {}) => ({ id: "o", seller_id: "s", buyer_id: "b", amount_cents: 1, status: "paid", released_at: null, problem_at: null, problem_reason: null, ...over });

test("only the buyer can release, and the seller can settle only after", () => {
  assert.deepEqual(saleSteps(order(), "buyer"), ["release", "problem"]);
  assert.deepEqual(saleSteps(order(), "seller"), ["problem"]);
  assert.deepEqual(saleSteps(order({ released_at: "now" }), "seller"), ["settle", "problem"]);
});

test("a reported problem leaves nothing to press for either side, and one decision for an admin", () => {
  const frozen = order({ released_at: "now", problem_at: "now" });
  assert.deepEqual(saleSteps(frozen, "buyer"), []);
  assert.deepEqual(saleSteps(frozen, "seller"), []);
  assert.deepEqual(saleSteps(frozen, "admin"), ["decide"]);
  assert.match(saleLine(frozen, "seller"), /problem/);
});

test("a finished or unpaid order has no steps", () => {
  for (const status of ["open", "settled", "refunded"]) assert.deepEqual(saleSteps(order({ status }), "buyer"), []);
});

test("each side is told apart, and only known refusals are worded", () => {
  assert.deepEqual(["b", "s", "x"].map((id) => saleSide(order(), id)), ["buyer", "seller", "admin"]);
  assert.match(saleRefusal("HG_NOT_RELEASED: x"), /buyer/);
  assert.equal(saleRefusal("relation does not exist"), null);
});
