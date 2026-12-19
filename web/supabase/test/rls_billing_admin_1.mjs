// Plans, billing (Stripe TEST mode) and admin: edge-function guard unit tests (pure, no network, no database).
// The row-level security tests are in rls_billing_admin_2.mjs onward.
// Usage: node supabase/test/rls_billing_admin_1.mjs
import { randomUUID } from "node:crypto";
import {
  assertTestSecretKey, assertWebhookSecret, verifyStripeSignature, signPayload, assertTestEvent, assertTestObject,
  refetchPath, formEncode, checkoutSessionParams, constantTimeEqual, bearerToken, parseSignatureHeader,
} from "../functions/stripe-webhook/guard.ts";

let passed = 0;
const failures = [];
function report(ok, name, e) {
  if (ok) { passed++; console.log("ok   -", name); }
  else { failures.push(name); console.log("FAIL -", name, "\n      ", e?.message ?? e); }
}
async function unit(name, fn) {
  try { await fn(); report(true, name); } catch (e) { report(false, name, e); }
}
async function throwsCode(fn, code) {
  try { await fn(); } catch (e) {
    if (code && e.code !== code) throw new Error(`threw ${e.code} (${e.message}), wanted ${code}`);
    return;
  }
  throw new Error(`expected a refusal (${code})`);
}

// ---------------------------------------------------------------------------
// 1. Edge function guard logic (pure)
// ---------------------------------------------------------------------------
const WHSEC = "whsec_" + "t3stS3cretForUnitTests0123456789";
const goodEvent = { id: "evt_1TestEvent00", object: "event", type: "invoice.paid", livemode: false, created: 1,
  data: { object: { id: "in_1TestInvoice0", object: "invoice", livemode: false } } };

await unit("guard: live secret keys are refused (sk_live_, rk_live_, pk_live_)", async () => {
  await throwsCode(() => assertTestSecretKey("sk_live_" + "a".repeat(24)), "live_key");
  await throwsCode(() => assertTestSecretKey("rk_live_" + "a".repeat(24)), "live_key");
  await throwsCode(() => assertTestSecretKey("pk_live_" + "a".repeat(24)), "live_key");
});
await unit("guard: only sk_test_ keys pass; restricted test keys, publishable keys, junk and empty are refused", async () => {
  if (assertTestSecretKey(" sk_test_" + "a".repeat(24) + " ") !== "sk_test_" + "a".repeat(24)) throw new Error("trim");
  await throwsCode(() => assertTestSecretKey("rk_test_" + "a".repeat(24)), "not_test_key");
  await throwsCode(() => assertTestSecretKey("pk_test_" + "a".repeat(24)), "not_test_key");
  await throwsCode(() => assertTestSecretKey("hello"), "not_test_key");
  await throwsCode(() => assertTestSecretKey(""), "no_key");
  await throwsCode(() => assertTestSecretKey(undefined), "no_key");
});
await unit("guard: webhook secret must be a whsec_ secret", async () => {
  assertWebhookSecret(WHSEC);
  await throwsCode(() => assertWebhookSecret("sk_test_abc"), "no_webhook_secret");
  await throwsCode(() => assertWebhookSecret(undefined), "no_webhook_secret");
});
await unit("guard: a correctly signed body passes the signature check", async () => {
  const body = JSON.stringify(goodEvent);
  const now = 1_800_000_000;
  const header = await signPayload(body, WHSEC, now);
  if ((await verifyStripeSignature(body, header, WHSEC, now + 10)) !== true) throw new Error("not verified");
  // Stripe may send several v1 signatures during secret rotation; one match is enough
  const multi = `t=${now},v1=${"0".repeat(64)},${header.split(",")[1]}`;
  await verifyStripeSignature(body, multi, WHSEC, now);
});
await unit("guard: tampered body, wrong secret, stale timestamp, missing or malformed header are refused", async () => {
  const body = JSON.stringify(goodEvent);
  const now = 1_800_000_000;
  const header = await signPayload(body, WHSEC, now);
  await throwsCode(() => verifyStripeSignature(body.replace("invoice.paid", "invoice.voided"), header, WHSEC, now), "bad_signature");
  await throwsCode(() => verifyStripeSignature(body, header, "whsec_" + "x".repeat(30), now), "bad_signature");
  await throwsCode(() => verifyStripeSignature(body, header, WHSEC, now + 301), "stale_signature");
  await throwsCode(() => verifyStripeSignature(body, header, WHSEC, now - 301), "stale_signature");
  await throwsCode(() => verifyStripeSignature(body, null, WHSEC, now), "no_signature");
  await throwsCode(() => verifyStripeSignature(body, "t=abc,v1=zz", WHSEC, now), "bad_signature");
  await throwsCode(() => parseSignatureHeader(`t=${now}`), "bad_signature");
});
await unit("guard: live-mode events and objects are refused; test events pass", async () => {
  assertTestEvent(goodEvent);
  await throwsCode(() => assertTestEvent({ ...goodEvent, livemode: true }), "live_event");
  await throwsCode(() => assertTestEvent({ ...goodEvent, livemode: undefined }), "live_event");
  await throwsCode(() => assertTestEvent({ ...goodEvent, id: "nope" }), "bad_event");
  await throwsCode(() => assertTestEvent(null), "bad_event");
  assertTestObject({ livemode: false });
  await throwsCode(() => assertTestObject({ livemode: true }), "live_object");
  await throwsCode(() => assertTestObject({}), "live_object");
});
await unit("guard: each applied event type is re-fetched from Stripe by id; unknown types and bad ids are not", async () => {
  const cases = [
    ["invoice.paid", "in_1abcdefg", "/invoices/in_1abcdefg"],
    ["invoice.payment_failed", "in_1abcdefg", "/invoices/in_1abcdefg"],
    ["charge.refunded", "ch_1abcdefg", "/charges/ch_1abcdefg?expand[]=refunds"],
    ["charge.dispute.created", "dp_1abcdefg", "/disputes/dp_1abcdefg"],
    ["refund.updated", "re_1abcdefg", "/refunds/re_1abcdefg"],
    ["customer.subscription.updated", "sub_1abcdefg", "/subscriptions/sub_1abcdefg"],
    ["checkout.session.completed", "cs_test_a1b2c3d4", "/checkout/sessions/cs_test_a1b2c3d4"],
  ];
  for (const [t, id, want] of cases) if (refetchPath(t, id) !== want) throw new Error(`${t}: ${refetchPath(t, id)}`);
  if (refetchPath("invoice.paid", "../../v1/customers") !== null) throw new Error("path injection allowed");
  if (refetchPath("product.created", "prod_1abcdefg") !== null) throw new Error("unknown type re-fetched");
});
await unit("guard: form encoding nests like Stripe expects", async () => {
  const s = formEncode({ a: 1, line_items: [{ price: "price_x", quantity: 2 }], meta: { k: "v w" }, skip: undefined });
  if (s !== "a=1&line_items%5B0%5D%5Bprice%5D=price_x&line_items%5B0%5D%5Bquantity%5D=2&meta%5Bk%5D=v%20w") throw new Error(s);
});
await unit("guard: checkout session has the intent, seats, trial, tax, promo codes and return links", async () => {
  const ctx = { intent_id: randomUUID(), account_id: randomUUID(), email: "a@example.test", plan_slug: "business",
    billing_interval: "month", stripe_price_id: "price_1Business", seats: 3, trial_days: 7,
    stripe_customer_id: "cus_1TestCustomer", allow_promo_codes: true };
  const p = checkoutSessionParams(ctx, "https://horsegpt.com/");
  if (p.mode !== "subscription" || p.client_reference_id !== ctx.intent_id || p.customer !== ctx.stripe_customer_id) throw new Error("ids");
  if (p.line_items[0].quantity !== 3 || p.subscription_data.trial_period_days !== 7) throw new Error("seats/trial");
  if (p.subscription_data.metadata.intent_id !== ctx.intent_id || p.automatic_tax.enabled !== true) throw new Error("meta/tax");
  if (p.allow_promotion_codes !== true || p.success_url !== "https://horsegpt.com/me/plan?checkout=done") throw new Error("promo/url");
  const noTrial = checkoutSessionParams({ ...ctx, trial_days: 0, allow_promo_codes: false }, "https://horsegpt.com");
  if ("trial_period_days" in noTrial.subscription_data || noTrial.allow_promotion_codes !== undefined) throw new Error("trial/promo off");
  await throwsCode(() => checkoutSessionParams({ ...ctx, stripe_price_id: null }, "https://horsegpt.com"), "plan_not_ready");
  await throwsCode(() => checkoutSessionParams({ ...ctx, stripe_customer_id: null }, "https://horsegpt.com"), "no_customer");
  await throwsCode(() => checkoutSessionParams(ctx, "http://evil.example"), "bad_app_url");
});
await unit("guard: bearer token parsing and constant-time compare", async () => {
  if (bearerToken("Bearer abc.def") !== "abc.def" || bearerToken("Basic x") !== null || bearerToken(null) !== null) throw new Error("bearer");
  if (!constantTimeEqual("abc", "abc") || constantTimeEqual("abc", "abd") || constantTimeEqual("abc", "abcd")) throw new Error("cte");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
