// Stripe's payout notices are read safely, and every reason has plain words (SAAS-047).
import { test } from "node:test";
import assert from "node:assert/strict";
import { payoutReport } from "../../src/features/plans-billing/domain/payout-event.ts";
import { payoutReason } from "../../src/features/plans-billing/domain/payout-reason.ts";

const ID = "0b6f7a52-1c1e-4f0a-9a55-0d6b1f1f2a10";

test("reads a failed payout and nothing it wasn't given", () => {
  const object = { id: "po_1Abc", failure_code: "account_closed", metadata: { payout_id: ID }, destination: "ba_secret" };
  assert.deepEqual(payoutReport("payout.failed", object), { ref: "po_1Abc", outcome: "failed", reason: "account_closed", payoutId: ID });
  assert.deepEqual(payoutReport("payout.paid", { id: "po_1Abc" }), { ref: "po_1Abc", outcome: "paid", reason: null, payoutId: null });
});

test("other notices and odd values are left alone", () => {
  assert.equal(payoutReport("charge.refunded", { id: "po_1Abc" }), null);
  assert.equal(payoutReport("payout.failed", { id: "tr_1Abc" }), null);
  const odd = payoutReport("payout.failed", { id: "po_1Abc", failure_code: "x'; drop", metadata: { payout_id: "1" } });
  assert.deepEqual([odd.reason, odd.payoutId], [null, null]);
});

test("a member is told what happened and what to do, never a code", () => {
  assert.match(payoutReason("account_closed").why, /closed/);
  assert.match(payoutReason("could_not_process").next, /Nothing is wrong on your side/);
  for (const code of ["brand_new_code", "constructor", null]) assert.match(payoutReason(code).why, /didn't say why/);
});
