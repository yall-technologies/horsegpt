import assert from "node:assert/strict";
import { test } from "node:test";
import { giftIsPaid } from "../../src/features/plans-billing/domain/gift-is-paid.ts";

const GIFT = { id: "gift-1", amount_cents: 2500 };
const PAID = { id: "cs_test_1", url: null, payment_status: "paid", amount_total: 2500, currency: "usd", metadata: { donation_id: "gift-1" } };
const paid = (change) => giftIsPaid(change === null ? null : { ...PAID, ...change }, "cs_test_1", GIFT);

test("a gift counts when Stripe says this session paid this gift in full", () => assert.equal(paid({}), true));

for (const [what, change] of [
  ["a made-up session Stripe doesn't know", null],
  ["another session's answer", { id: "cs_test_2" }],
  ["someone else's paid session", { metadata: { donation_id: "gift-2" } }],
  ["a session with no gift on it", { metadata: null }],
  ["an unpaid session", { payment_status: "unpaid" }],
  ["a smaller amount", { amount_total: 100 }],
  ["another currency", { currency: "jpy" }],
]) test(`a gift doesn't count on ${what}`, () => assert.equal(paid(change), false));
