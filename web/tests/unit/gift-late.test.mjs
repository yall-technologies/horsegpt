import assert from "node:assert/strict";
import { test } from "node:test";
import { giftFromSession, paidLate } from "../../src/features/plans-billing/domain/gift-from-session.ts";
import { HANDLED_EVENTS } from "../../src/features/plans-billing/domain/billing-rules.ts";

const GIFT = "11111111-1111-4111-8111-111111111111";
const session = (payment_status) => ({ id: "cs_test_1", payment_status, amount_total: 2500, payment_intent: "pi_12345", metadata: { donation_id: GIFT } });

test("a gift by bank debit waits at checkout and counts when Stripe says the money came", () => {
  assert.equal(giftFromSession(session("unpaid")), "unpaid");
  const cleared = paidLate({ id: "evt_1", type: "checkout.session.async_payment_succeeded", data: { object: session("paid") } });
  assert.ok(HANDLED_EVENTS.has("checkout.session.async_payment_succeeded"));
  assert.equal(cleared.type, "checkout.session.completed");
  assert.deepEqual(giftFromSession(cleared.data.object), { gift: GIFT, session: "cs_test_1", cents: 2500, intent: "pi_12345" });
});
test("a debit that bounced, and every other notice, keep their own name", () => {
  for (const type of ["checkout.session.async_payment_failed", "checkout.session.completed", "charge.refunded"]) assert.equal(paidLate({ type }).type, type);
  assert.ok(!HANDLED_EVENTS.has("checkout.session.async_payment_failed"));
});
