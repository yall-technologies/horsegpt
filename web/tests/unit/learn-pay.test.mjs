// Paid Learn content: Checkout requests, the paid-session check, event routing, refunds, words.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  invoiceSubscriptionId, invoiceSubscriptionMeta, isLearnSession, judgeLearnSession, learnKind, learnProblemText, learnRoute, learnUrls,
  membershipCheckoutParams, outcomeWords, periodEndIso, priceChip, priceProblemText, problemCode, purchaseCheckoutParams, refundRows,
  safeLearnPath, sessionInvoiceId, withParam,
} from "../../src/features/plans-billing/domain/learn-pay.ts";

const P = "11111111-1111-4111-8111-000000000001", U = "22222222-2222-4222-8222-000000000002", M = "33333333-3333-4333-8333-000000000003", C = "44444444-4444-4444-8444-000000000004";
const urls = learnUrls("https://x.test", "/learn/courses/a");

test("urls keep the Stripe braces and refuse addresses outside Learn", () => {
  assert.equal(urls.success, "https://x.test/learn/paid?session_id={CHECKOUT_SESSION_ID}&back=%2Flearn%2Fcourses%2Fa");
  assert.equal(urls.cancel, "https://x.test/learn/courses/a");
  for (const bad of ["//evil.com", "/money", "https://evil.com/learn", "/learn\\x", "/learnx", "/learn\nx"]) assert.equal(safeLearnPath(bad), "/learn");
  assert.equal(safeLearnPath("/learn/videos/1?price=saved"), "/learn/videos/1?price=saved");
  assert.equal(withParam("/learn/a?x=1", "problem", "gone"), "/learn/a?x=1&problem=gone");
  assert.equal(withParam("/learn/a?problem=old", "problem", "new"), "/learn/a?problem=new");
});

test("purchase Checkout: one payment in USD, metadata on the session and the payment", () => {
  const p = purchaseCheckoutParams({ purchaseId: P, buyerId: U, title: "Barrel basics", creatorName: "Sam", amountCents: 1500 }, urls);
  assert.equal(p.mode, "payment");
  assert.deepEqual(p.line_items[0].price_data, { currency: "usd", unit_amount: 1500, product_data: { name: "Barrel basics" } });
  const meta = { kind: "learn_purchase", purchase_id: P, buyer_id: U };
  assert.deepEqual(p.metadata, meta);
  assert.deepEqual(p.payment_intent_data.metadata, meta);
  assert.equal(p.client_reference_id, P);
});

test("membership Checkout: monthly subscription, metadata on the session and the subscription", () => {
  const p = membershipCheckoutParams({ membershipId: M, memberId: U, creatorId: C, creatorName: "Sam", monthlyCents: 500 }, urls);
  assert.equal(p.mode, "subscription");
  assert.deepEqual(p.line_items[0].price_data.recurring, { interval: "month" });
  assert.equal(p.line_items[0].price_data.unit_amount, 500);
  const meta = { kind: "learn_membership", membership_id: M, member_id: U, creator_id: C };
  assert.deepEqual(p.metadata, meta);
  assert.deepEqual(p.subscription_data.metadata, meta);
});

test("learnKind and routing: only Learn metadata is Learn's", () => {
  assert.equal(learnKind({ kind: "learn_purchase", purchase_id: P }), "purchase");
  assert.equal(learnKind({ kind: "learn_membership", membership_id: M }), "membership");
  assert.equal(learnKind({ kind: "learn_purchase", purchase_id: "nope" }), null);
  assert.equal(learnKind({ kind: "barn_invoice", invoice_id: P }), null);
  assert.equal(isLearnSession({ metadata: null }), false);
  const learn = { kind: "learn_purchase", purchase_id: P };
  assert.equal(learnRoute("checkout.session.completed", { metadata: learn }), "session");
  assert.equal(learnRoute("checkout.session.completed", { metadata: { plan_slug: "pro" } }), null);
  assert.equal(learnRoute("customer.subscription.updated", { metadata: { kind: "learn_membership" } }), "subscription");
  assert.equal(learnRoute("customer.subscription.deleted", { metadata: {} }), null);
  assert.equal(learnRoute("invoice.paid", {}), "invoice");
  assert.equal(learnRoute("charge.refunded", {}), "charge");
  assert.equal(learnRoute("refund.created", {}), "charge");
  assert.equal(learnRoute("charge.dispute.created", {}), "dispute");
  assert.equal(learnRoute("payment_intent.created", {}), null);
});

test("invoice shapes: new parent.subscription_details and old subscription_details", () => {
  const meta = { kind: "learn_membership", membership_id: M };
  assert.deepEqual(invoiceSubscriptionMeta({ parent: { subscription_details: { metadata: meta, subscription: "sub_1" } } }), meta);
  assert.deepEqual(invoiceSubscriptionMeta({ subscription_details: { metadata: meta } }), meta);
  assert.equal(invoiceSubscriptionMeta({}), null);
  assert.equal(invoiceSubscriptionId({ parent: { subscription_details: { subscription: "sub_1" } } }), "sub_1");
  assert.equal(invoiceSubscriptionId({ subscription: "sub_2" }), "sub_2");
  assert.equal(invoiceSubscriptionId({ subscription: null }), null);
});

const paidSession = (over = {}) => ({ id: "cs_test_1", status: "complete", payment_status: "paid", amount_total: 1500, currency: "usd", livemode: false,
  metadata: { kind: "learn_purchase", purchase_id: P, buyer_id: U }, ...over });

test("judgeLearnSession pays only a complete, paid, test-mode session of the signed-in member", () => {
  assert.deepEqual(judgeLearnSession(paidSession(), U), { ok: true, kind: "purchase", purchaseId: P, buyerId: U });
  assert.equal(judgeLearnSession(paidSession(), null).ok, true);
  assert.equal(judgeLearnSession(paidSession(), "someone-else").reason, "not_yours");
  assert.equal(judgeLearnSession(paidSession({ payment_status: "unpaid" }), U).reason, "not_paid");
  assert.equal(judgeLearnSession(paidSession({ status: "open" }), U).reason, "not_paid");
  assert.equal(judgeLearnSession(paidSession({ livemode: true }), U).reason, "live_mode");
  assert.equal(judgeLearnSession(paidSession({ metadata: { kind: "barn_invoice" } }), U).reason, "not_learn");
  const m = judgeLearnSession(paidSession({ metadata: { kind: "learn_membership", membership_id: M, member_id: U, creator_id: C } }), U);
  assert.deepEqual(m, { ok: true, kind: "membership", membershipId: M, memberId: U, creatorId: C });
});

test("session facts: invoice id and period end", () => {
  assert.equal(sessionInvoiceId({ invoice: "in_1" }), "in_1");
  assert.equal(sessionInvoiceId({ subscription: { latest_invoice: "in_2" } }), "in_2");
  assert.equal(periodEndIso({ current_period_end: 1800000000 }), "2027-01-15T08:00:00.000Z");
  assert.equal(periodEndIso({ items: { data: [{ current_period_end: 1800000000 }] } }), "2027-01-15T08:00:00.000Z");
  assert.equal(periodEndIso("sub_1"), null);
  assert.equal(periodEndIso({}), null);
});

test("refundRows keeps real, positive, non-failed refunds", () => {
  assert.deepEqual(refundRows([{ id: "re_1", amount: 500, status: "succeeded" }, { id: "re_2", amount: 0 }, { id: "re_3", amount: 5, status: "failed" }, { amount: 9 }]), [{ id: "re_1", amount: 500 }]);
  assert.deepEqual(refundRows(null), []);
});

test("words", () => {
  assert.equal(outcomeWords("paid").done, true);
  assert.equal(outcomeWords("duplicate").done, true);
  assert.equal(outcomeWords("refused_amount").done, false);
  assert.equal(outcomeWords("refused_unknown").done, false);
  assert.equal(problemCode("HG_HAVE_IT: you already have this"), "have");
  assert.equal(problemCode("boom"), "failed");
  assert.match(learnProblemText("notforsale"), /isn't for sale/);
  assert.equal(learnProblemText(undefined), null);
  assert.match(priceProblemText("HG_PRICE: x"), /\$1 to \$1,000/);
  assert.match(priceProblemText("HG_NO_PLAN: x"), /membership price first/);
  assert.match(priceProblemText("HG_NOT_YOURS: x"), /Only the person/);
  assert.equal(priceChip("paid", 1500), "$15");
  assert.equal(priceChip("paid", 1550), "$15.50");
  assert.equal(priceChip("members", null), "Members only");
  assert.equal(priceChip("free", null), null);
});
