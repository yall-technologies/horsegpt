import test from "node:test";
import assert from "node:assert/strict";
import { parsePlanAction } from "../../src/features/plans-billing/domain/parse-plan-action.ts";
import { planStripeParams } from "../../src/features/plans-billing/domain/plan-stripe-params.ts";
import { formEncode } from "../../src/features/plans-billing/domain/billing-rules.ts";

test("only the four known plan actions get through", () => {
  for (const bad of [null, "x", {}, { action: "refund" }, { action: "break" }, { action: "break", months: 0 }, { action: "break", months: 1.5 }]) assert.equal(parsePlanAction(bad), null);
  assert.deepEqual(parsePlanAction({ action: "break", months: 2, resumes_at: 5 }), { action: "break", months: 2 });
  assert.deepEqual(parsePlanAction({ action: "cancel" }), { action: "cancel", reason: null, comment: "" });
});

test("what Stripe is sent for each action, and the note never goes there", () => {
  assert.equal(formEncode(planStripeParams({ action: "cancel", reason: "unused", comment: "private words" }, null)), "cancel_at_period_end=true&cancellation_details%5Bfeedback%5D=unused");
  assert.equal(formEncode(planStripeParams({ action: "keep" }, null)), "cancel_at_period_end=false");
  assert.equal(formEncode(planStripeParams({ action: "break", months: 1 }, "2027-01-01T00:00:00Z")), "pause_collection%5Bbehavior%5D=void&pause_collection%5Bresumes_at%5D=1798761600");
  assert.equal(formEncode(planStripeParams({ action: "end_break" }, null)), "pause_collection=");
});
