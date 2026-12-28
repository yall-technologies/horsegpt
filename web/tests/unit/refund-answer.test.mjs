import test from "node:test";
import assert from "node:assert/strict";
import { StripeError } from "../../src/features/plans-billing/domain/stripe-error.ts";
import { refundSaid, refundTrouble } from "../../src/features/plans-billing/domain/refund-answer.ts";
import { refundRefused } from "../../src/features/admin-support/domain/refund-refused.ts";

test("Stripe's answer is kept; a word we don't know means still working", () => {
  assert.deepEqual(refundSaid({ id: "re_1", status: "succeeded" }), { status: "succeeded", ref: "re_1" });
  assert.deepEqual(refundSaid({ id: "re_1", status: "requires_action" }), { status: "pending", ref: "re_1" });
});
test("only a clear no closes a refund; silence and 'busy' leave it open", () => {
  assert.deepEqual(refundTrouble(new StripeError("too old", 400)), { status: "failed", ref: null });
  for (const e of [new Error("timeout"), new StripeError("busy", 429), new StripeError("same key at work", 409), new StripeError("down", 500)]) assert.equal(refundTrouble(e), "unknown");
});
test("refusals are in plain words with the amount", () => {
  assert.equal(refundRefused("HG_OVER_LIMIT: your refund limit is 2499 cents; ask the Owner"), "Your refund limit is $24.99. Ask the Owner to do this one.");
  assert.equal(refundRefused("HG_BAD_AMOUNT: between 1 and 500 cents"), "You can give back up to $5.00 on this payment.");
});
