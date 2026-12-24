// Cost per member: the bills are split evenly, everything adds up, and a missing bill is named.
import { test } from "node:test";
import assert from "node:assert/strict";
import { missingBills, planMargins, totalMargin } from "../../src/features/admin-support/domain/member-cost.ts";

const plan = (slug, members, paying, money_cents, ai_cents) => ({ slug, name: slug, members, paying, money_cents, ai_cents, ai_calls: 1 });
const report = { plans: [plan("free", 8, 0, 0, 40), plan("plus", 2, 2, 4000, 160)], no_member_ai_cents: 100, unpriced_calls: 0, card_fee_share: 0.05, bills: { hosting: 45, texts: 0, other: null } };

test("each plan pays its part, and the parts add up to the whole", () => {
  const [free, plus] = planMargins(report);
  assert.equal(free.share, 3680); assert.equal(plus.share, 920); // $45.00 and $1.00 of AI over 10 members
  assert.equal(free.left, -3720); assert.equal(plus.left, 4000 - 200 - 160 - 920);
  assert.equal(plus.leftEach, 1360);
  const all = totalMargin([free, plus]);
  assert.equal(all.left, 4000 - 200 - 200 - 4600);
  assert.equal(all.costEach, 500);
});

test("a bill typed as 0 is known, an empty one is named, and no payment yet means no fee yet", () => {
  assert.deepEqual(missingBills(report), ["other running costs"]);
  assert.deepEqual(missingBills({ ...report, card_fee_share: null, bills: { hosting: null, texts: 1, other: 1 } }), ["hosting", "card fees"]);
});

test("a plan nobody is on has no per-member number", () => {
  assert.equal(planMargins({ ...report, plans: [plan("max", 0, 0, 0, 0)] })[0].leftEach, null);
});
