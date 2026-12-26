import { test } from "node:test";
import assert from "node:assert/strict";
import { STRICT_RULES, saleLine, saleRefusal, saleSide, saleSteps } from "../../src/features/marketplace/domain/order-release.ts";

const order = (over = {}) => ({ id: "o", seller_id: "s", buyer_id: "b", amount_cents: 1, status: "paid", released_at: null, problem_at: null, problem_reason: null, ...over });

test("only the buyer can release, and the seller can settle only after", () => {
  assert.deepEqual(saleSteps(order(), "buyer", STRICT_RULES), ["release", "problem"]);
  assert.deepEqual(saleSteps(order(), "seller", STRICT_RULES), ["problem"]);
  assert.deepEqual(saleSteps(order({ released_at: "now" }), "seller", STRICT_RULES), ["settle", "problem"]);
});

test("a reported problem leaves nothing to press for either side, and one decision for an admin", () => {
  const frozen = order({ released_at: "now", problem_at: "now" });
  assert.deepEqual(saleSteps(frozen, "buyer", STRICT_RULES), []);
  assert.deepEqual(saleSteps(frozen, "seller", STRICT_RULES), []);
  assert.deepEqual(saleSteps(frozen, "admin", STRICT_RULES), ["decide"]);
  assert.match(saleLine(frozen, "seller", STRICT_RULES), /problem/);
});

test("a finished or unpaid order has no steps", () => {
  for (const status of ["open", "settled", "refunded"]) assert.deepEqual(saleSteps(order({ status }), "buyer", STRICT_RULES), []);
});

test("each side is told apart, and only known refusals are worded", () => {
  assert.deepEqual(["b", "s", "x"].map((id) => saleSide(order(), id)), ["buyer", "seller", "admin"]);
  assert.match(saleRefusal("HG_NOT_RELEASED: x"), /buyer/);
  assert.equal(saleRefusal("relation does not exist"), null);
});

test("when Admin switches a step off, the screens stop asking for it", () => {
  const noRelease = { needsRelease: false, problemFreezes: true };
  assert.deepEqual(saleSteps(order(), "seller", noRelease), ["settle", "problem"]);
  assert.deepEqual(saleSteps(order(), "buyer", noRelease), ["problem"]);
  assert.match(saleLine(order(), "buyer", noRelease), /seller can settle/);
  const noFreeze = { needsRelease: true, problemFreezes: false };
  const reported = order({ problem_at: "now" });
  assert.deepEqual(saleSteps(reported, "buyer", noFreeze), ["release"]);
  assert.deepEqual(saleSteps(reported, "seller", noFreeze), []);
  assert.deepEqual(saleSteps(reported, "admin", noFreeze), ["decide"]);
  assert.doesNotMatch(saleLine(reported, "buyer", noFreeze), /Nothing is paid/);
});
