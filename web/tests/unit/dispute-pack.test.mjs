// The dispute evidence pack: Stripe's field names, and saying plainly what is missing (SAAS-187).
import { test } from "node:test";
import assert from "node:assert/strict";
import { missingEvidence, packJson, stripeEvidence } from "../../src/features/plans-billing/domain/dispute-pack.ts";

const pack = {
  dispute: { reference: "dp_1", charge: "ch_1", payment_intent: "pi_1", amount_cents: 2000, currency: "usd", status: "needs_response", reason: "fraudulent", opened_at: "2026-02-01", respond_by: null },
  buyer: { name: "Test Rider", email: "rider@example.test", member_no: 1, joined_at: "2026-01-01", last_sign_in_at: null },
  sale: { what: "Plus plan", amount_cents: 2000, paid_at: "2026-01-20", reference: "in_1", receipt_url: null },
  consent: { agreed_at: "2026-01-20", version: "v1", text_hash: "a", interval: "month", text: "Renews every month" },
  use: { what: "AI answers", count: 3, first_at: "2026-01-21", last_at: "2026-01-30" },
  cancel: { asked_at: null, ended_at: null }, refunds: [], support: [], made_at: "2026-02-02",
};

test("a full pack fills Stripe's fields and misses nothing", () => {
  const e = stripeEvidence(pack);
  assert.equal(e.customer_email_address, "rider@example.test");
  assert.match(e.access_activity_log, /AI answers: 3/);
  assert.match(e.cancellation_policy_disclosure, /Renews every month/);
  assert.match(e.cancellation_rebuttal, /No cancel request/);
  assert.deepEqual(missingEvidence(pack), []);
  assert.equal(JSON.parse(packJson(pack)).records.sale.reference, "in_1");
});

test("gaps are named, and an empty fact is never sent as evidence", () => {
  const thin = { ...pack, consent: null, use: { ...pack.use, count: 0 } };
  assert.equal(missingEvidence(thin).length, 2);
  assert.equal("access_activity_log" in stripeEvidence(thin), false);
  assert.match(missingEvidence({ ...pack, sale: null })[0], /doesn't match any sale/);
  assert.match(missingEvidence({ ...pack, consent: { ...pack.consent, text: null } })[0], /wording has changed/);
});
