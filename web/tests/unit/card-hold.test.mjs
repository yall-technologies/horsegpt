import test from "node:test";
import assert from "node:assert/strict";
import { cardHoldParams, heldCard, isHoldSession } from "../../src/features/plans-billing/domain/card-hold.ts";

const session = (over = {}, pi = {}) => ({
  id: "cs_test_1", livemode: false, metadata: { kind: "auction_hold", user_id: "u1", auction_id: "a1" },
  payment_intent: { id: "pi_1", status: "requires_capture", amount_capturable: 10000, ...pi }, ...over,
});

test("a held card is recorded for the member and sale it was made for", () => {
  assert.deepEqual(heldCard(session()), { userId: "u1", auctionId: "a1", paymentIntent: "pi_1", cents: 10000 });
});

test("anything that isn't a live hold is refused", () => {
  for (const s of [session({ metadata: { kind: "event_ticket" } }), session({ metadata: null }), session({ livemode: true }), session({ payment_intent: null }),
    session({ payment_intent: "pi_1" }), session({}, { status: "canceled" }), session({}, { status: "succeeded" }), session({}, { status: "requires_payment_method" }),
    session({}, { amount_capturable: 0 }), session({ metadata: { kind: "auction_hold", user_id: "u1" } })]) assert.equal(heldCard(s), null);
});

test("the hold is never captured by itself and says it isn't a charge", () => {
  const p = cardHoldParams({ userId: "u1", auctionId: "a1", cents: 10000, saleTitle: "Fall sale", returnUrl: "https://x.test/auctions/a1?lot=1" });
  assert.equal(p.payment_intent_data.capture_method, "manual");
  assert.ok(isHoldSession(p));
  assert.match(p.custom_text.submit.message, /not a charge/);
  assert.equal(p.success_url, "https://x.test/auctions/a1?lot=1&hold={CHECKOUT_SESSION_ID}");
});
