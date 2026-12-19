// Plans, billing (Stripe TEST mode) and admin: edge-function guard unit tests (pure, no network) plus
// row-level security tests run AS the signed-in role ("authenticated" with a JWT subject), never as the service key
// unless the test is about the service-only doors.
// Usage: node supabase/test/rls_billing_admin.mjs                       (guard tests only)
//        DATABASE_URL=postgres://... node supabase/test/rls_billing_admin.mjs   (guard + database tests)
import pg from "pg";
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

// ---------------------------------------------------------------------------
// 2. Database: row-level security and functions
// ---------------------------------------------------------------------------
const url = process.env.DATABASE_URL;
if (!url) {
  console.log(`\n(no DATABASE_URL: database tests skipped)\n${passed} passed, ${failures.length} failed`);
  process.exit(failures.length ? 1 : 0);
}
const db = new pg.Client({ connectionString: url });
await db.connect();

async function check(name, fn) {
  await db.query("begin");
  try { await fn(); report(true, name); } catch (e) { report(false, name, e); } finally { await db.query("rollback"); }
}
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
async function asOwner() { await db.query("reset role"); }
async function asService() { await as("service_role", null); }
async function mustFail(sql, params, pattern) {
  await db.query("savepoint s");
  try { await db.query(sql, params); } catch (e) {
    await db.query("rollback to savepoint s");
    if (pattern && !pattern.test(e.message)) throw new Error(`failed for the wrong reason: ${e.message}`);
    return;
  }
  throw new Error(`expected failure but it worked: ${sql}`);
}
async function one(sql, params) { return (await db.query(sql, params)).rows[0]; }
async function makeInvite(email) {
  const r = await db.query(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  return r.rows[0].code;
}
async function signUp(code, email) {
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
async function member(email = `${randomUUID()}@example.test`) { await asOwner(); return signUp(await makeInvite(email), email); }
async function admin(role = "helper", limit = null) {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id, role, refund_limit_cents) values ($1, $2, $3)`, [id, role, limit]);
  return id;
}
const HASH = "a".repeat(64);
let clock = 1_800_000_000;
const rid = (p) => p + randomUUID().replace(/-/g, "").slice(0, 20);
const evt = (type, object, extra = {}) => ({ id: rid("evt_"), object: "event", type, livemode: false, created: ++clock,
  data: { object: { livemode: false, ...object } }, ...extra });
async function apply(event, extra = {}) {
  await asService();
  return (await one(`select horsegpt.stripe_apply_event($1, $2) r`, [event, extra])).r;
}
async function setPrices() {
  await asOwner();
  await db.query(`update horsegpt.plans set stripe_price_id_month = 'price_' || slug || 'Month01', stripe_price_id_year = 'price_' || slug || 'Year0001'
                  where slug <> 'free'`);
  await db.query(`update horsegpt.plans set price_cents = 2500, yearly_price_cents = 25000 where slug = 'business'`);
}
function subObject({ id, customer, status = "active", plan = "plus", interval = "month", seats = 1, intent = null, cancelAtEnd = false, periodEnd }) {
  const start = clock;
  const end = periodEnd ?? start + 30 * 86400;
  return { id, object: "subscription", customer, status, cancel_at_period_end: cancelAtEnd, cancel_at: cancelAtEnd ? end : null,
    current_period_start: start, current_period_end: end, trial_end: status === "trialing" ? end : null,
    items: { data: [{ id: rid("si_"), quantity: seats, price: { id: `price_${plan}${interval === "year" ? "Year0001" : "Month01"}`, recurring: { interval } } }] },
    metadata: intent ? { intent_id: intent, plan_slug: plan } : {} };
}
// Full test-mode purchase: consent + intent as the member, then Stripe's notices as the service.
async function subscribe(uid, plan = "plus", seats = 1, interval = "month") {
  await as("authenticated", uid);
  const intent = (await one(`select horsegpt.billing_start_checkout($1, $2, $3, true, 'terms-v1', $4) id`, [plan, interval, seats, HASH])).id;
  const sub = rid("sub_"), cus = rid("cus_");
  const r1 = await apply(evt("checkout.session.completed", { id: rid("cs_test_"), object: "checkout.session", client_reference_id: intent, customer: cus, subscription: sub }));
  if (r1 !== "checkout_completed") throw new Error("checkout: " + r1);
  const r2 = await apply(evt("customer.subscription.created", subObject({ id: sub, customer: cus, plan, seats, intent, interval })));
  if (r2 !== "subscription_active") throw new Error("subscription: " + r2);
  await asOwner();
  const s = await one(`select id from horsegpt.subscriptions where stripe_subscription_id = $1`, [sub]);
  return { intent, sub, cus, subId: s.id };
}
async function payInvoice(cus, sub, amount = 2000, extra = { charge_id: null, fee_cents: 88, payer_fingerprint: "fpTEST123" }) {
  const inv = rid("in_"), ch = rid("ch_");
  const e = evt("invoice.paid", { id: inv, object: "invoice", customer: cus, subscription: sub, amount_paid: amount, amount_due: amount,
    currency: "usd", tax: 0, charge: ch, payment_intent: rid("pi_"), status: "paid", status_transitions: { paid_at: clock } });
  const r = await apply(e, { ...extra, charge_id: ch });
  return { inv, ch, event: e, result: r };
}

const NEW_TABLES = ["audit_log", "feature_flags", "system_settings", "admin_alerts", "plans", "features", "plan_features",
  "checkout_intents", "subscriptions", "team_seats", "invoices", "refunds", "sale_events", "price_changes",
  "billing_notices_sent", "impersonation_sessions"];
const LOCKBOX = ["billing_customers", "seat_contacts", "billing_jobs", "stripe_events"];

await check("signed-out visitors get nothing: no billing/admin tables, no lockbox, no functions", async () => {
  await as("anon", null);
  for (const t of NEW_TABLES) await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  for (const t of LOCKBOX) await mustFail(`select 1 from horsegpt_lockbox.${t} limit 1`, [], /permission denied/);
  for (const f of ["horsegpt.my_plan()", "horsegpt.plan_allows('chat_questions')", "horsegpt.flags()", "horsegpt.public_settings()",
                   "horsegpt.admin_home()", "horsegpt.stripe_apply_event('{}'::jsonb, '{}'::jsonb)", "horsegpt.plan_feature_matrix()"]) {
    await mustFail(`select * from ${f}`, [], /permission denied/);
  }
});

await check("members cannot reach the lockbox billing tables or the service-only doors", async () => {
  const a = await member();
  await as("authenticated", a);
  for (const t of LOCKBOX) await mustFail(`select 1 from horsegpt_lockbox.${t} limit 1`, [], /permission denied/);
  for (const f of ["horsegpt.stripe_apply_event('{}'::jsonb, '{}'::jsonb)", `horsegpt.svc_checkout_context('${randomUUID()}')`,
                   `horsegpt.svc_customer_for('${a}')`, "horsegpt.svc_pending_jobs()", "horsegpt.svc_billing_notices_due()",
                   `horsegpt.svc_link_customer('${a}', 'cus_1abcdefgh')`]) {
    await mustFail(`select * from ${f}`, [], /permission denied/);
  }
});

await check("plans: six plans with the PRD prices and caps; members read them; nobody but the Owner changes them", async () => {
  const a = await member();
  await as("authenticated", a);
  const r = await db.query(`select slug, price_cents, yearly_price_cents, daily_cap, per_seat, recommended from horsegpt.plans order by sort`);
  const got = r.rows.map((x) => `${x.slug}:${x.price_cents}:${x.daily_cap}`).join(",");
  if (got !== "free:0:3,starter:800:30,plus:2000:100,pro:10000:300,max:20000:600,business:2500:100") throw new Error(got);
  if (!r.rows.find((x) => x.slug === "business").per_seat) throw new Error("business not per seat");
  await mustFail(`update horsegpt.plans set price_cents = 1 where slug = 'plus'`, [], /permission denied/);
  await mustFail(`insert into horsegpt.plans (slug, name, daily_cap) values ('hack', 'Hack', 1)`, [], /permission denied/);
  await mustFail(`delete from horsegpt.plan_features`, [], /permission denied/);
  await mustFail(`select horsegpt.admin_update_plan('plus', '{"price_cents": 1}', 'cheaper')`, [], /Only the Owner/);
});

await check("feature table: every feature listed for every plan, locked ones shown, undecided ones marked pending", async () => {
  const a = await member();
  await as("authenticated", a);
  const m = await db.query(`select * from horsegpt.plan_feature_matrix()`);
  const features = await one(`select count(*)::int n from horsegpt.features`);
  if (m.rowCount !== features.n * 6) throw new Error(`matrix rows ${m.rowCount}`);
  const photoFree = m.rows.find((x) => x.feature_key === "photo_questions" && x.plan_slug === "free");
  const photoPlus = m.rows.find((x) => x.feature_key === "photo_questions" && x.plan_slug === "plus");
  // Every app feature is free; plans differ only in AI limits (20261217080000, Kinnon 2026-12-16).
  if (!photoFree.included || photoFree.limit_value !== 1 || photoPlus.limit_value !== 25) throw new Error("photo questions limits");
  const pending = m.rows.filter((x) => x.status === "decision_pending").map((x) => x.feature_key);
  for (const k of ["voice_mode", "deep_research", "image_making", "agents", "connectors"]) {
    if (!pending.includes(k)) throw new Error(`${k} not listed as pending`);
  }
});

await check("Free plan: 3 questions a day, count goes down, plan_allows follows the plan", async () => {
  const a = await member();
  await as("authenticated", a);
  let p = await one(`select * from horsegpt.my_plan()`);
  if (p.plan_slug !== "free" || p.daily_cap !== 3 || p.questions_left_today !== 3 || p.source !== "free") throw new Error(JSON.stringify(p));
  const c = (await one(`select horsegpt.chat_new('t') id`)).id;
  for (let i = 0; i < 3; i++) await db.query(`select horsegpt.chat_add_message($1, 'user', 'q')`, [c]);
  await db.query(`select horsegpt.chat_add_message($1, 'assistant', 'a')`, [c]);
  p = await one(`select * from horsegpt.my_plan()`);
  if (p.questions_used_today !== 3 || p.questions_left_today !== 0) throw new Error(JSON.stringify(p));
  if (!(await one(`select horsegpt.plan_allows('chat_questions') ok`)).ok) throw new Error("free can't chat");
  if (!(await one(`select horsegpt.plan_allows('photo_questions') ok`)).ok) throw new Error("free has 1 photo question a day");
  if ((await one(`select horsegpt.plan_allows('deep_answers') ok`)).ok) throw new Error("free got Deep answers");
  if ((await one(`select horsegpt.plan_allows('voice_mode') ok`)).ok) throw new Error("pending feature allowed");
  // another member's count is separate
  const b = await member();
  await as("authenticated", b);
  if ((await one(`select questions_left_today n from horsegpt.my_plan()`)).n !== 3) throw new Error("counts shared");
});

await check("checkout refusals: no renewal consent, Free, price not set, paused sign-ups, seats on a single plan", async () => {
  const a = await member();
  // live plans carry Stripe test price ids since 20261216180000; clear them here to test "price not set"
  await db.query(`update horsegpt.plans set stripe_price_id_month = null, stripe_price_id_year = null`);
  await as("authenticated", a);
  await mustFail(`select horsegpt.billing_start_checkout('plus', 'month', 1, true, 'v1', $1)`, [HASH], /HG_PLAN_NOT_READY/);
  await setPrices();
  await as("authenticated", a);
  await mustFail(`select horsegpt.billing_start_checkout('plus', 'month', 1, false, 'v1', $1)`, [HASH], /HG_CONSENT_REQUIRED/);
  await mustFail(`select horsegpt.billing_start_checkout('plus', 'month', 1, true, 'v1', 'nothex')`, [], /HG_CONSENT_REQUIRED/);
  await mustFail(`select horsegpt.billing_start_checkout('free', 'month', 1, true, 'v1', $1)`, [HASH], /HG_BAD_PLAN/);
  await mustFail(`select horsegpt.billing_start_checkout('plus', 'week', 1, true, 'v1', $1)`, [HASH], /HG_BAD_INTERVAL/);
  await mustFail(`select horsegpt.billing_start_checkout('plus', 'month', 3, true, 'v1', $1)`, [HASH], /HG_BAD_SEATS/);
  const boss = await admin("owner");
  await as("authenticated", boss);
  if ((await one(`select horsegpt.admin_set_flag('pause_paid_signups', true, 'test') r`)).r !== "on") throw new Error("pause");
  await as("authenticated", a);
  await mustFail(`select horsegpt.billing_start_checkout('plus', 'month', 1, true, 'v1', $1)`, [HASH], /HG_PAID_PAUSED/);
});

await check("checkout intent: consent stored; member sees own only; Plus gets a 7-day trial once", async () => {
  await setPrices();
  const a = await member(), b = await member();
  await as("authenticated", a);
  const id = (await one(`select horsegpt.billing_start_checkout('plus', 'year', 1, true, 'terms-v1', $1) id`, [HASH])).id;
  const row = await one(`select * from horsegpt.checkout_intents where id = $1`, [id]);
  if (!row.renewal_consent_at || row.renewal_terms_version !== "terms-v1" || row.consent_text_hash !== HASH || row.trial_days !== 7) throw new Error(JSON.stringify(row));
  await mustFail(`insert into horsegpt.checkout_intents (account_id, beneficiary_id, plan_slug, billing_interval, renewal_consent_at, renewal_terms_version, consent_text_hash) values ($1, $1, 'plus', 'month', now(), 'x', $2)`, [a, HASH], /permission denied/);
  await as("authenticated", b);
  if ((await one(`select count(*)::int n from horsegpt.checkout_intents`)).n !== 0) throw new Error("b sees a's checkout");
  // the server reads the context; a used trial is not offered again
  await asService();
  const ctx = await one(`select * from horsegpt.svc_checkout_context($1)`, [id]);
  if (ctx.stripe_price_id !== "price_plusYear0001" || ctx.trial_days !== 7) throw new Error(JSON.stringify(ctx));
  await asOwner();
  await db.query(`insert into horsegpt_lockbox.billing_customers (account_id, stripe_customer_id, trial_used_at) values ($1, 'cus_1usedTrial', now())`, [b]);
  await as("authenticated", b);
  const id2 = (await one(`select horsegpt.billing_start_checkout('plus', 'month', 1, true, 'terms-v1', $1) id`, [HASH])).id;
  if ((await one(`select trial_days from horsegpt.checkout_intents where id = $1`, [id2])).trial_days !== 0) throw new Error("second trial");
});

await check("Stripe notice moves a member from Free to Plus; new cap applies at once; consent and plan_code stored", async () => {
  await setPrices();
  const a = await member();
  const { sub, subId } = await subscribe(a, "plus");
  await as("authenticated", a);
  const p = await one(`select * from horsegpt.my_plan()`);
  if (p.plan_slug !== "plus" || p.daily_cap !== 100 || p.source !== "subscription" || p.subscription_id !== subId) throw new Error(JSON.stringify(p));
  if (!(await one(`select horsegpt.plan_allows('photo_questions') ok`)).ok) throw new Error("plus lacks photos");
  const s = await one(`select * from horsegpt.subscriptions where stripe_subscription_id = $1`, [sub]);
  if (s.renewal_terms_version !== "terms-v1" || s.consent_text_hash !== HASH || !s.renewal_consent_at) throw new Error("consent not on subscription");
  await asOwner();
  if ((await one(`select plan_code from horsegpt.accounts where user_id = $1`, [a])).plan_code !== "plus") throw new Error("plan_code not synced");
  // members cannot write subscriptions
  await as("authenticated", a);
  await mustFail(`update horsegpt.subscriptions set plan_slug = 'max'`, [], /permission denied/);
  await mustFail(`insert into horsegpt.subscriptions (plan_slug, status, stripe_subscription_id) values ('max', 'active', 'sub_1fakefake')`, [], /permission denied/);
  await mustFail(`update horsegpt.accounts set plan_code = 'max' where user_id = $1`, [a], /permission denied/);
  await mustFail(`select horsegpt.billing_start_checkout('pro', 'month', 1, true, 'v1', $1)`, [HASH], /HG_ALREADY_SUBSCRIBED/);
  const b = await member();
  await as("authenticated", b);
  if ((await one(`select count(*)::int n from horsegpt.subscriptions`)).n !== 0) throw new Error("b sees a's subscription");
});

await check("webhook: same event twice writes one invoice and one sale event; a re-sent notice also writes once", async () => {
  await setPrices();
  const a = await member();
  const { sub, cus } = await subscribe(a, "plus");
  const { inv, event, result } = await payInvoice(cus, sub, 2000);
  if (result !== "invoice_paid") throw new Error(result);
  if ((await apply(event, {})) !== "duplicate") throw new Error("second delivery not a duplicate");
  const again = { ...event, id: rid("evt_"), created: ++clock };
  if ((await apply(again, {})) !== "invoice_paid") throw new Error("re-sent notice failed");
  await asOwner();
  const n = await one(`select (select count(*)::int from horsegpt.invoices where stripe_invoice_id = $1) i,
                              (select count(*)::int from horsegpt.sale_events where kind = 'sale' and stripe_ref = $1) s`, [inv]);
  if (n.i !== 1 || n.s !== 1) throw new Error(JSON.stringify(n));
  const se = await one(`select * from horsegpt.sale_events where stripe_ref = $1`, [inv]);
  const mno = (await one(`select member_no from horsegpt.accounts where user_id = $1`, [a])).member_no;
  if (se.member_no !== mno || se.payer_fingerprint !== "fpTEST123" || se.amount_cents !== 2000 || se.plan_slug !== "plus") throw new Error(JSON.stringify(se));
  const i = await one(`select gross_cents, fee_cents, net_cents from horsegpt.invoices where stripe_invoice_id = $1`, [inv]);
  if (i.gross_cents !== 2000 || i.fee_cents !== 88 || i.net_cents !== 1912) throw new Error(JSON.stringify(i));
});

await check("invoices: member reads own amounts but not the payer fingerprint; others see none; admins see all", async () => {
  await setPrices();
  const a = await member(), b = await member(), boss = await admin();
  const { sub, cus } = await subscribe(a, "plus");
  await payInvoice(cus, sub, 2000);
  await as("authenticated", a);
  const r = await db.query(`select gross_cents, tax_cents, status from horsegpt.invoices`);
  if (r.rowCount !== 1 || r.rows[0].gross_cents !== 2000) throw new Error("own invoice missing");
  await mustFail(`select payer_fingerprint from horsegpt.invoices`, [], /permission denied/);
  if ((await one(`select count(*)::int n from horsegpt.sale_events`)).n !== 0) throw new Error("member reads sale events");
  await as("authenticated", b);
  if ((await one(`select count(*)::int n from horsegpt.invoices`)).n !== 0) throw new Error("b sees a's invoice");
  await as("authenticated", boss);
  if ((await one(`select count(*)::int n from horsegpt.invoices`)).n < 1) throw new Error("admin sees none");
  if ((await one(`select count(*)::int n from horsegpt.sale_events`)).n < 1) throw new Error("admin can't read sale events");
});

await check("webhook refusals: live-mode event writes nothing; unknown customer is logged as an error; bad input raises", async () => {
  await setPrices();
  const live = evt("customer.subscription.created", subObject({ id: rid("sub_"), customer: rid("cus_") }), { livemode: true });
  if ((await apply(live)) !== "refused_live") throw new Error("live accepted");
  await asOwner();
  if ((await one(`select count(*)::int n from horsegpt.subscriptions`)).n !== 0) throw new Error("live wrote a subscription");
  const stranger = evt("customer.subscription.created", subObject({ id: rid("sub_"), customer: rid("cus_") }));
  const r = await apply(stranger);
  if (!r.startsWith("error") || !/HG_UNKNOWN_CUSTOMER/.test(r)) throw new Error(r);
  await asOwner();
  const ev = await one(`select result, handled_at, attempts from horsegpt_lockbox.stripe_events where event_id = $1`, [stranger.id]);
  if (ev.result !== "error" || ev.handled_at !== null) throw new Error("error not logged as unhandled");
  if ((await one(`select count(*)::int n from horsegpt.admin_alerts where kind = 'webhook_failed'`)).n !== 1) throw new Error("no alert");
  await asService();
  await mustFail(`select horsegpt.stripe_apply_event('{"id":"nope","type":"x","data":{"object":{}}}'::jsonb, '{}'::jsonb)`, [], /HG_BAD_EVENT/);
});

await check("webhook: an older notice arriving late does not undo a newer one", async () => {
  await setPrices();
  const a = await member();
  const { sub, cus } = await subscribe(a, "plus");
  const newer = evt("customer.subscription.updated", subObject({ id: sub, customer: cus, plan: "pro" }));
  const older = { ...evt("customer.subscription.updated", subObject({ id: sub, customer: cus, plan: "starter" })), created: newer.created - 100 };
  await apply(newer);
  if ((await apply(older)) !== "stale") throw new Error("stale not detected");
  await asOwner();
  if ((await one(`select plan_slug from horsegpt.subscriptions where stripe_subscription_id = $1`, [sub])).plan_slug !== "pro") throw new Error("overwritten");
  if ((await one(`select plan_code from horsegpt.accounts where user_id = $1`, [a])).plan_code !== "pro") throw new Error("plan_code");
});

await check("cancel in one click: runs to period end, then drops to Free", async () => {
  await setPrices();
  const a = await member();
  const { sub, cus, subId } = await subscribe(a, "plus");
  await as("authenticated", a);
  const c = await db.query(`select * from horsegpt.billing_request_cancel()`);
  if (c.rowCount !== 1 || c.rows[0].stripe_subscription_id !== sub) throw new Error("cancel request");
  await apply(evt("customer.subscription.updated", subObject({ id: sub, customer: cus, cancelAtEnd: true })));
  await as("authenticated", a);
  let p = await one(`select * from horsegpt.my_plan()`);
  if (p.plan_slug !== "plus" || !p.cancel_at_period_end) throw new Error("should run to period end");
  await asOwner();
  if ((await one(`select cancel_method from horsegpt.subscriptions where id = $1`, [subId])).cancel_method !== "member_one_click") throw new Error("method");
  await apply(evt("customer.subscription.deleted", subObject({ id: sub, customer: cus, status: "canceled" })));
  await as("authenticated", a);
  p = await one(`select * from horsegpt.my_plan()`);
  if (p.plan_slug !== "free" || p.daily_cap !== 3) throw new Error("not back to Free");
  await asOwner();
  if ((await one(`select plan_code from horsegpt.accounts where user_id = $1`, [a])).plan_code !== "free") throw new Error("plan_code");
  // another member cannot cancel someone else's plan
  const b = await member();
  await as("authenticated", b);
  if ((await db.query(`select * from horsegpt.billing_request_cancel()`)).rowCount !== 0) throw new Error("b cancelled a's plan");
});

await check("declined renewal: grace period keeps the plan, alert raised, then Free after grace", async () => {
  await setPrices();
  const a = await member();
  const { sub, cus, subId } = await subscribe(a, "plus");
  const r = await apply(evt("invoice.payment_failed", { id: rid("in_"), object: "invoice", customer: cus, subscription: sub, amount_due: 2000, amount_paid: 0, currency: "usd" }));
  if (r !== "invoice_failed") throw new Error(r);
  await apply(evt("customer.subscription.updated", subObject({ id: sub, customer: cus, status: "past_due" })));
  await asOwner();
  const s = await one(`select grace_until from horsegpt.subscriptions where id = $1`, [subId]);
  const days = (new Date(s.grace_until) - Date.now()) / 86400000;
  if (days < 6.9 || days > 7.1) throw new Error(`grace ${days} days`);
  if ((await one(`select count(*)::int n from horsegpt.admin_alerts where kind = 'payment_failed'`)).n !== 1) throw new Error("no alert");
  await as("authenticated", a);
  if ((await one(`select plan_slug from horsegpt.my_plan()`)).plan_slug !== "plus") throw new Error("lost plan during grace");
  await asOwner();
  await db.query(`update horsegpt.subscriptions set grace_until = now() - interval '1 minute' where id = $1`, [subId]);
  await as("authenticated", a);
  if ((await one(`select plan_slug from horsegpt.my_plan()`)).plan_slug !== "free") throw new Error("kept plan after grace");
});

await check("refunds: only admins; Helper limit; Owner refunds; Stripe notice completes the row and emits a refund event", async () => {
  await setPrices();
  const a = await member(), helper = await admin("helper", 500), owner = await admin("owner");
  const { sub, cus } = await subscribe(a, "plus");
  const { inv, ch } = await payInvoice(cus, sub, 2000);
  await asOwner();
  const invId = (await one(`select id from horsegpt.invoices where stripe_invoice_id = $1`, [inv])).id;
  await as("authenticated", a);
  await mustFail(`select * from horsegpt.admin_request_refund($1, 100, 'please refund')`, [invId], /Only an admin/);
  await as("authenticated", helper);
  await mustFail(`select * from horsegpt.admin_request_refund($1, 600, 'over the limit')`, [invId], /HG_OVER_LIMIT/);
  await mustFail(`select * from horsegpt.admin_request_refund($1, 100, '')`, [invId], /HG_REASON_REQUIRED/);
  const small = await one(`select * from horsegpt.admin_request_refund($1, 500, 'goodwill credit')`, [invId]);
  if (small.stripe_charge_id !== ch) throw new Error("charge id");
  await as("authenticated", owner);
  await mustFail(`select * from horsegpt.admin_request_refund($1, 1501, 'too much')`, [invId], /HG_BAD_AMOUNT/);
  const big = await one(`select * from horsegpt.admin_request_refund($1, 1500, 'member asked')`, [invId]);
  const refundId = rid("re_");
  const r = await apply(evt("charge.refunded", { id: ch, object: "charge", amount_refunded: 1500,
    refunds: { data: [{ id: refundId, object: "refund", amount: 1500, currency: "usd", status: "succeeded", charge: ch, metadata: { refund_request_id: big.refund_id } }] } }));
  if (r !== "refund") throw new Error(r);
  await asOwner();
  const row = await one(`select status, stripe_ref, kind from horsegpt.refunds where id = $1`, [big.refund_id]);
  if (row.status !== "succeeded" || row.stripe_ref !== refundId) throw new Error(JSON.stringify(row));
  if ((await one(`select count(*)::int n from horsegpt.sale_events where kind = 'refund' and stripe_ref = $1`, [refundId])).n !== 1) throw new Error("no refund event");
  // the member sees their refund rows; another member does not
  await as("authenticated", a);
  if ((await one(`select count(*)::int n from horsegpt.refunds`)).n !== 2) throw new Error("member refunds");
  const b = await member();
  await as("authenticated", b);
  if ((await one(`select count(*)::int n from horsegpt.refunds`)).n !== 0) throw new Error("b sees refunds");
});

await check("chargeback: refund row of kind chargeback, one chargeback event, alert", async () => {
  await setPrices();
  const a = await member();
  const { sub, cus } = await subscribe(a, "plus");
  const { ch } = await payInvoice(cus, sub, 2000);
  const dp = rid("dp_");
  const e = evt("charge.dispute.created", { id: dp, object: "dispute", charge: ch, amount: 2000, currency: "usd", reason: "fraudulent", status: "needs_response" });
  if ((await apply(e)) !== "chargeback_needs_response") throw new Error("dispute");
  await apply({ ...e, id: rid("evt_"), created: ++clock });
  await asOwner();
  const n = await one(`select (select count(*)::int from horsegpt.refunds where kind = 'chargeback') r,
                              (select count(*)::int from horsegpt.sale_events where kind = 'chargeback') s,
                              (select count(*)::int from horsegpt.admin_alerts where kind = 'chargeback') al`);
  if (n.r !== 1 || n.s !== 1 || n.al !== 1) throw new Error(JSON.stringify(n));
});

await check("sale events and audit log are append-only, even for the database owner", async () => {
  await setPrices();
  const a = await member();
  const { sub, cus } = await subscribe(a, "plus");
  await payInvoice(cus, sub, 2000);
  const boss = await admin("owner");
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_set_setting('site_banner', '"Maintenance tonight"', 'test')`);
  await asOwner();
  await mustFail(`update horsegpt.sale_events set amount_cents = 1`, [], /HG_APPEND_ONLY/);
  await mustFail(`delete from horsegpt.sale_events`, [], /HG_APPEND_ONLY/);
  await mustFail(`truncate horsegpt.sale_events`, [], /HG_APPEND_ONLY/);
  await mustFail(`update horsegpt.audit_log set reason = 'x'`, [], /HG_APPEND_ONLY/);
  await mustFail(`delete from horsegpt.audit_log`, [], /HG_APPEND_ONLY/);
  await as("authenticated", boss);
  await mustFail(`insert into horsegpt.audit_log (action) values ('fake.action')`, [], /permission denied/);
});

await check("Business: 3 seats lets the owner add 2 people by email; a 4th is refused; seat holder gets Business", async () => {
  await setPrices();
  const owner = await member();
  const e1 = `${randomUUID()}@example.test`, e2 = `${randomUUID()}@example.test`;
  const p1 = await member(e1), p2 = await member(e2), outsider = await member();
  const { subId } = await subscribe(owner, "business", 3);
  await as("authenticated", owner);
  const s1 = (await one(`select horsegpt.team_seat_add($1, $2, 'manager') id`, [subId, e1])).id;
  await db.query(`select horsegpt.team_seat_add($1, $2)`, [subId, e2]);
  await mustFail(`select horsegpt.team_seat_add($1, 'fourth@example.test')`, [subId], /HG_NO_SEATS/);
  const list = await db.query(`select * from horsegpt.team_seat_list($1)`, [subId]);
  if (list.rowCount !== 3 || list.rows[0].seats_used !== 3 || !list.rows.some((r) => r.email === e1)) throw new Error("seat list");
  await mustFail(`select horsegpt.team_check_seat_change($1, 2)`, [subId], /HG_SEATS_IN_USE/);
  await db.query(`select horsegpt.team_check_seat_change($1, 5)`, [subId]);
  // the wrong person cannot take the seat; the invited person can
  await as("authenticated", outsider);
  await mustFail(`select horsegpt.team_seat_accept($1)`, [s1], /HG_SEAT_NOT_FOR_YOU/);
  await mustFail(`select * from horsegpt.team_seat_list($1)`, [subId], /Not allowed/);
  await mustFail(`select horsegpt.team_seat_add($1, 'x@example.test')`, [subId], /Only the plan owner or a manager/);
  if ((await one(`select count(*)::int n from horsegpt.team_seats`)).n !== 0) throw new Error("outsider sees seats");
  await as("authenticated", p1);
  const inv = await db.query(`select * from horsegpt.my_team_invites()`);
  if (inv.rowCount !== 1 || inv.rows[0].plan_name !== "Business") throw new Error("invite not listed");
  await db.query(`select horsegpt.team_seat_accept($1)`, [s1]);
  let p = await one(`select * from horsegpt.my_plan()`);
  if (p.plan_slug !== "business" || p.source !== "seat" || p.daily_cap !== 100) throw new Error(JSON.stringify(p));
  if ((await one(`select count(*)::int n from horsegpt.team_seats`)).n !== 3) throw new Error("manager can't see team");
  await mustFail(`select horsegpt.team_seat_set_role($1, 'member')`, [s1], /Only the plan owner/);
  await asOwner();
  if ((await one(`select plan_code from horsegpt.accounts where user_id = $1`, [p1])).plan_code !== "business") throw new Error("plan_code");
  // the owner removes the seat: back to Free
  await as("authenticated", owner);
  await db.query(`select horsegpt.team_seat_remove($1)`, [s1]);
  await as("authenticated", p1);
  p = await one(`select * from horsegpt.my_plan()`);
  if (p.plan_slug !== "free") throw new Error("seat removal did not drop the plan");
  // the owner seat cannot be removed
  await asOwner();
  const ownerSeat = (await one(`select id from horsegpt.team_seats where subscription_id = $1 and role = 'owner'`, [subId])).id;
  await as("authenticated", owner);
  await mustFail(`select horsegpt.team_seat_remove($1)`, [ownerSeat], /HG_OWNER_SEAT/);
  void p2;
});

await check("admin RPCs refuse regular members", async () => {
  const a = await member();
  await as("authenticated", a);
  const calls = [
    `select horsegpt.admin_home()`, `select * from horsegpt.admin_find_members('x')`, `select horsegpt.admin_member_detail('${a}')`,
    `select horsegpt.admin_set_member_status('${a}', 'frozen', 'testing it')`, `select horsegpt.admin_set_flag('stop_ai', true)`,
    `select horsegpt.admin_set_setting('site_banner', '"x"')`, `select horsegpt.admin_publish_brand()`,
    `select * from horsegpt.admin_audit_log()`, `select * from horsegpt.admin_stripe_events()`,
    `select * from horsegpt.admin_usage_daily(current_date, current_date)`, `select * from horsegpt.admin_plan_counts()`,
    `select * from horsegpt.admin_revenue_daily(current_date, current_date)`, `select * from horsegpt.admin_list_admins()`,
    `select horsegpt.admin_ack_alert('${randomUUID()}')`, `select * from horsegpt.admin_impersonation_start('${randomUUID()}', 'consent given')`,
    `select horsegpt.admin_impersonation_end('${randomUUID()}')`, `select horsegpt.admin_set_plan_feature('plus', 'web_search', true, null, 'x')`,
    `select horsegpt.admin_set_feature_status('web_search', 'decided', 'x')`,
  ];
  for (const c of calls) await mustFail(c, [], /Only|Not allowed/);
  for (const t of ["audit_log", "feature_flags", "system_settings", "admin_alerts", "price_changes", "billing_notices_sent", "sale_events"]) {
    if ((await one(`select count(*)::int n from horsegpt.${t}`)).n !== 0) throw new Error(`member reads ${t}`);
  }
});

await check("Owner and Helper roles: plans editor and money switches are Owner-only; money switch needs a second confirm", async () => {
  const helper = await admin("helper"), owner = await admin("owner");
  await as("authenticated", helper);
  if (!(await one(`select horsegpt.is_admin() a`)).a || (await one(`select horsegpt.is_owner() o`)).o) throw new Error("helper roles");
  await mustFail(`select horsegpt.admin_update_plan('plus', '{"daily_cap": 150}', 'more')`, [], /Only the Owner/);
  await mustFail(`select horsegpt.admin_set_flag('parent_pays_for_child', true)`, [], /Only the Owner/);
  await mustFail(`select horsegpt.admin_set_setting('grace_days', '10')`, [], /Only the Owner/);
  if ((await one(`select horsegpt.admin_set_flag('stop_ai', true, 'incident') r`)).r !== "on") throw new Error("helper stop_ai");
  await as("authenticated", owner);
  if ((await one(`select horsegpt.admin_set_flag('parent_pays_for_child', true, 'yes') r`)).r !== "confirm_needed") throw new Error("no confirm step");
  if ((await one(`select enabled from horsegpt.feature_flags where key = 'parent_pays_for_child'`)).enabled) throw new Error("on before confirm");
  if ((await one(`select horsegpt.admin_set_flag('parent_pays_for_child', true, 'confirmed') r`)).r !== "on") throw new Error("confirm failed");
  // a member sees the switches through flags(), not the table
  const a = await member();
  await as("authenticated", a);
  const f = await db.query(`select * from horsegpt.flags()`);
  if (!f.rows.find((x) => x.key === "stop_ai").enabled) throw new Error("member flags");
  if ((await one(`select count(*)::int n from horsegpt.feature_flags`)).n !== 0) throw new Error("member reads flag table");
});

await check("plans editor: Owner changes a cap (next question uses it), price change is noted, every change audited", async () => {
  const owner = await admin("owner");
  const a = await member();
  await as("authenticated", owner);
  await db.query(`select horsegpt.admin_update_plan('free', '{"daily_cap": 5}', 'launch week')`);
  await db.query(`select horsegpt.admin_update_plan('plus', '{"price_cents": 2200, "recommended": true}', 'price test')`);
  await mustFail(`select horsegpt.admin_update_plan('plus', '{"slug": "x"}', 'no')`, [], /HG_BAD_FIELD/);
  await mustFail(`select horsegpt.admin_update_plan('free', '{"price_cents": 100}', 'no')`, [], /HG_BAD_FIELD/);
  await mustFail(`select horsegpt.admin_update_plan('plus', '{"stripe_price_id_month": "price_live!!"}', 'no')`, [], /check constraint/);
  await db.query(`select horsegpt.admin_set_plan_feature('plus', 'web_search', true, null, 'decided')`);
  await db.query(`select horsegpt.admin_set_feature_status('web_search', 'decided', 'Kinnon said yes')`);
  await as("authenticated", a);
  if ((await one(`select daily_cap from horsegpt.my_plan()`)).daily_cap !== 5) throw new Error("new cap not applied");
  await as("authenticated", owner);
  const pc = await one(`select count(*)::int n from horsegpt.price_changes where plan_slug = 'plus' and old_cents = 2000 and new_cents = 2200`);
  if (pc.n !== 1) throw new Error("price change not noted");
  const log = await db.query(`select action, actor, before, after from horsegpt.audit_log where actor = $1 order by id`, [owner]);
  const actions = log.rows.map((r) => r.action).join(",");
  if (actions !== "plan.update,plan.update,plan.feature,feature.status") throw new Error(actions);
  if (log.rows[0].before.daily_cap !== 3 || log.rows[0].after.daily_cap !== 5) throw new Error("before/after");
});

await check("freeze and ban: reason required, paid plan cancelled at once (job queued), member locked out; unfreeze logged", async () => {
  await setPrices();
  const a = await member(), helper = await admin("helper");
  const { sub } = await subscribe(a, "plus");
  await as("authenticated", helper);
  await mustFail(`select horsegpt.admin_set_member_status($1, 'frozen', '')`, [a], /HG_REASON_REQUIRED/);
  await mustFail(`select horsegpt.admin_set_member_status($1, 'frozen', 'self freeze')`, [helper], /HG_NOT_ALLOWED/);
  const n = (await one(`select horsegpt.admin_set_member_status($1, 'frozen', 'chargeback abuse') n`, [a])).n;
  if (n !== 1) throw new Error(`cancels queued ${n}`);
  await asService();
  const jobs = await db.query(`select * from horsegpt.svc_pending_jobs()`);
  if (!jobs.rows.some((j) => j.stripe_subscription_id === sub && j.kind === "cancel_now")) throw new Error("no cancel job");
  await db.query(`select horsegpt.svc_job_done($1)`, [jobs.rows[0].id]);
  if ((await db.query(`select * from horsegpt.svc_pending_jobs()`)).rowCount !== jobs.rowCount - 1) throw new Error("job not done");
  await as("authenticated", a);
  if ((await one(`select horsegpt.is_member() m`)).m) throw new Error("frozen member still a member");
  if ((await db.query(`select * from horsegpt.my_plan()`)).rowCount !== 0) throw new Error("frozen member has a plan");
  await as("authenticated", helper);
  await db.query(`select horsegpt.admin_set_member_status($1, 'active', 'resolved with member')`, [a]);
  const log = await db.query(`select action, reason from horsegpt.audit_log where target_id = $1 order by id`, [a]);
  if (log.rows.map((r) => r.action).join(",") !== "member.freeze,member.unfreeze" || log.rows[0].reason !== "chargeback abuse") throw new Error("audit");
  // a helper cannot freeze an admin; members still cannot change their own status
  const other = await admin("helper");
  await mustFail(`select horsegpt.admin_set_member_status($1, 'banned', 'not allowed')`, [other], /only the Owner/);
  await as("authenticated", a);
  await mustFail(`update horsegpt.accounts set status = 'active' where user_id = $1`, [a], /permission denied|cannot be changed/);
});

await check("deleting an account queues an immediate Stripe cancel", async () => {
  await setPrices();
  const a = await member();
  const { sub } = await subscribe(a, "plus");
  await asOwner();
  await db.query(`delete from auth.users where id = $1`, [a]);
  const j = await one(`select count(*)::int n from horsegpt_lockbox.billing_jobs where stripe_subscription_id = $1 and done_at is null`, [sub]);
  if (j.n !== 1) throw new Error("no cancel job");
  const s = await one(`select account_id from horsegpt.subscriptions where stripe_subscription_id = $1`, [sub]);
  if (s.account_id !== null) throw new Error("subscription still tied to the deleted account");
  const r = await one(`select reason from horsegpt_lockbox.billing_jobs where stripe_subscription_id = $1`, [sub]);
  if (r.reason !== "account_deleted") throw new Error(r.reason);
});

await check("settings rules are data: the Owner changes chat limits on the admin panel, each checked by its own row", async () => {
  const owner = await admin("owner"), helper = await admin("helper");
  await as("authenticated", helper);
  await mustFail(`select horsegpt.admin_set_setting('chat_per_minute_limit', '5')`, [], /Only the Owner/);
  await as("authenticated", owner);
  await mustFail(`select horsegpt.admin_set_setting('chat_per_minute_limit', '0')`, [], /HG_BAD_VALUE/);
  await mustFail(`select horsegpt.admin_set_setting('chat_per_minute_limit', '2.5')`, [], /HG_BAD_VALUE/);
  await mustFail(`select horsegpt.admin_set_setting('chat_daily_safety_limit', '"lots"')`, [], /HG_BAD_VALUE/);
  await db.query(`select horsegpt.admin_set_setting('chat_per_minute_limit', '7', 'tighter for launch')`);
  if ((await one(`select horsegpt.setting_int('chat_per_minute_limit') n`)).n !== 7) throw new Error("not saved");
  await db.query(`select horsegpt.admin_set_setting('chat_per_minute_limit', '10', 'back')`);
  await asOwner();
  await mustFail(`update horsegpt.system_settings set value = '-1' where key = 'grace_days'`, [], /HG_BAD_VALUE/);
});

await check("plans.daily_cap is the only home of a plan's daily questions; the old copies follow it", async () => {
  await asOwner();
  await db.query(`update horsegpt.plans set daily_cap = 4 where slug = 'free'`);
  const f = await one(`select limit_value n from horsegpt.plan_features where plan_slug = 'free' and feature_key = 'chat_questions'`);
  const l = await one(`select daily_questions n from horsegpt.plan_limits where plan_code = 'free'`);
  const c = await one(`select horsegpt.plan_daily_cap('free') n`);
  await db.query(`update horsegpt.plans set daily_cap = 3 where slug = 'free'`);
  if (f.n !== 4 || l.n !== 4 || c.n !== 4) throw new Error(`mirror ${f.n} ${l.n} cap ${c.n}`);
  if ((await one(`select horsegpt.plan_daily_cap('no_such_plan') n`)).n !== null) throw new Error("unknown plan has a cap");
});

await check("settings: Helpers change the banner, not Owner-only settings; values checked; members read only public ones", async () => {
  const helper = await admin("helper"), owner = await admin("owner"), a = await member();
  await as("authenticated", helper);
  await db.query(`select horsegpt.admin_set_setting('site_banner', '"Maintenance tonight at 10"', 'heads up')`);
  await mustFail(`select horsegpt.admin_set_setting('site_banner', to_jsonb(repeat('x', 300)))`, [], /HG_BAD_VALUE/);
  await mustFail(`select horsegpt.admin_set_setting('quota_timezone', '"America/Chicago"')`, [], /Only the Owner/);
  await as("authenticated", owner);
  await mustFail(`select horsegpt.admin_set_setting('quota_timezone', '"Mars/Base"')`, [], /HG_BAD_VALUE/);
  await mustFail(`select horsegpt.admin_set_setting('grace_days', '"seven"')`, [], /HG_BAD_VALUE/);
  await db.query(`select horsegpt.admin_set_setting('grace_days', '10', 'longer grace')`);
  await db.query(`select horsegpt.admin_set_setting('brand_draft', '{"logo":"gold-rope","colors":{"primary":"#b8860b"}}')`);
  await db.query(`select horsegpt.admin_publish_brand('launch')`);
  await as("authenticated", a);
  const s = await db.query(`select * from horsegpt.public_settings()`);
  const keys = s.rows.map((r) => r.key).sort().join(",");
  if (keys !== "brand,renewal_terms_version,site_banner") throw new Error(keys);
  if (s.rows.find((r) => r.key === "brand").value.colors.primary !== "#b8860b") throw new Error("brand not published");
  if (s.rows.find((r) => r.key === "site_banner").value !== "Maintenance tonight at 10") throw new Error("banner");
  if ((await one(`select count(*)::int n from horsegpt.system_settings`)).n !== 0) throw new Error("member reads settings table");
});

await check("impersonation: consent note required, 30 minutes at most, member can see it, audited; never on admins", async () => {
  const helper = await admin("helper"), a = await member(), b = await member(), other = await admin("helper");
  await as("authenticated", helper);
  await mustFail(`select * from horsegpt.admin_impersonation_start($1, '')`, [a], /HG_CONSENT_REQUIRED/);
  await mustFail(`select * from horsegpt.admin_impersonation_start($1, 'consent in ticket 12')`, [other], /HG_NOT_ALLOWED/);
  const s = await one(`select * from horsegpt.admin_impersonation_start($1, 'consent in ticket 12', 90)`, [a]);
  const mins = (new Date(s.expires_at) - Date.now()) / 60000;
  if (mins > 30.1 || mins < 29) throw new Error(`expires in ${mins} min`);
  await as("authenticated", a);
  if ((await one(`select count(*)::int n from horsegpt.impersonation_sessions where ended_at is null and expires_at > now()`)).n !== 1) throw new Error("member can't see banner row");
  await as("authenticated", b);
  if ((await one(`select count(*)::int n from horsegpt.impersonation_sessions`)).n !== 0) throw new Error("b sees a's session");
  await as("authenticated", helper);
  await db.query(`select horsegpt.admin_impersonation_end($1)`, [s.session_id]);
  const log = await db.query(`select action from horsegpt.audit_log where target_id = $1 order by id`, [a]);
  if (log.rows.map((r) => r.action).join(",") !== "impersonation.start,impersonation.end") throw new Error("audit");
});

await check("existing admin actions (report resolved, inviter corrected) land in the audit log with the right actor", async () => {
  const boss = await admin("helper"), a = await member(), b = await member();
  await as("authenticated", a);
  await db.query(`select horsegpt.report_item('member', $1, 'spam', 'x')`, [b]);
  await as("authenticated", boss);
  const rep = (await one(`select id from horsegpt.reports limit 1`)).id;
  await db.query(`select horsegpt.admin_resolve_report($1, 'no_action', 'fine')`, [rep]);
  await db.query(`select horsegpt.admin_correct_inviter($1, $2, 'wrong inviter fixed')`, [b, a]);
  const log = await db.query(`select action, actor from horsegpt.audit_log where actor = $1 order by id`, [boss]);
  if (log.rows.map((r) => r.action).join(",") !== "report.no_action,inviter.correct") throw new Error(log.rows.map((r) => r.action).join(","));
  const lg = await db.query(`select * from horsegpt.admin_audit_log('report')`);
  if (lg.rowCount !== 1) throw new Error("audit filter");
});

await check("member lookup by name, email or member number; detail shows plan, invoices, counts; dashboards answer", async () => {
  await setPrices();
  const email = `${randomUUID()}@example.test`;
  const a = await member(email), boss = await admin("helper");
  const { sub, cus } = await subscribe(a, "plus");
  await payInvoice(cus, sub, 2000);
  await as("authenticated", boss);
  const byEmail = await db.query(`select * from horsegpt.admin_find_members($1)`, [email.slice(0, 12)]);
  if (byEmail.rowCount !== 1 || byEmail.rows[0].user_id !== a || byEmail.rows[0].plan_slug !== "plus") throw new Error("by email");
  const no = byEmail.rows[0].member_no;
  const byNo = await db.query(`select * from horsegpt.admin_find_members($1)`, [`#${no}`]);
  if (byNo.rowCount !== 1) throw new Error("by number");
  const d = (await one(`select horsegpt.admin_member_detail($1) d`, [a])).d;
  if (d.email !== email || d.plan.plan_slug !== "plus" || d.invoices.length !== 1 || d.invoices[0].payer_fingerprint !== "fpTEST123") throw new Error(JSON.stringify(d));
  const home = (await one(`select horsegpt.admin_home() h`)).h;
  for (const k of ["members_total", "new_members_today", "invites_accepted_today", "open_reports", "paid_members", "failed_payments_7d", "stop_ai"]) {
    if (!(k in home)) throw new Error(`home missing ${k}`);
  }
  if (home.paid_members !== 1) throw new Error("paid members");
  const days = await db.query(`select * from horsegpt.admin_usage_daily(current_date - 6, current_date)`);
  if (days.rowCount !== 7) throw new Error("usage days");
  const plans = await db.query(`select * from horsegpt.admin_plan_counts()`);
  const plus = plans.rows.find((r) => r.plan_slug === "plus");
  if (plus.active !== 1 || Number(plus.mrr_cents) !== 2000 || plus.members !== 1) throw new Error(JSON.stringify(plus));
  await mustFail(`select * from horsegpt.admin_revenue_daily(current_date - 400, current_date)`, [], /HG_BAD_RANGE/);
});

await check("revenue by day and Stripe notice log for admins", async () => {
  await setPrices();
  const a = await member(), boss = await admin("helper");
  const { sub, cus } = await subscribe(a, "plus");
  await payInvoice(cus, sub, 2000);
  await as("authenticated", boss);
  const rev = await db.query(`select sum(gross_cents)::int g from horsegpt.admin_revenue_daily(current_date - 30, current_date + 30)`);
  if (rev.rows[0].g !== 2000) throw new Error(`revenue ${rev.rows[0].g}`);
  const ev = await db.query(`select * from horsegpt.admin_stripe_events(10)`);
  if (ev.rowCount !== 3 || ev.rows.some((r) => "payload" in r)) throw new Error("event log");
  const admins = await db.query(`select * from horsegpt.admin_list_admins()`);
  if (!admins.rows.some((r) => r.user_id === boss && r.role === "helper")) throw new Error("admin list");
});

await check("renewal and trial notices: due once, gone after marked sent; service only", async () => {
  await setPrices();
  const a = await member();
  const { sub, cus, subId } = await subscribe(a, "plus", 1, "year");
  await apply(evt("customer.subscription.updated", subObject({ id: sub, customer: cus, interval: "year", periodEnd: Math.floor(Date.now() / 1000) + 10 * 86400 })));
  await as("authenticated", a);
  await mustFail(`select * from horsegpt.svc_billing_notices_due()`, [], /permission denied/);
  await asService();
  const due = await db.query(`select * from horsegpt.svc_billing_notices_due() where subscription_id = $1`, [subId]);
  if (due.rowCount !== 1 || due.rows[0].kind !== "yearly_renewal") throw new Error(JSON.stringify(due.rows));
  await db.query(`select horsegpt.svc_mark_notice_sent($1, $2, $3)`, [subId, "yearly_renewal", due.rows[0].due_at]);
  if ((await db.query(`select * from horsegpt.svc_billing_notices_due() where subscription_id = $1`, [subId])).rowCount !== 0) throw new Error("sent twice");
});

await check("webhook stores the customer id only in the lockbox; portal lookup is service-only", async () => {
  await setPrices();
  const a = await member();
  const { cus } = await subscribe(a, "plus");
  await asService();
  if ((await one(`select horsegpt.svc_customer_for($1) c`, [a])).c !== cus) throw new Error("customer not linked");
  await as("authenticated", a);
  const cols = await db.query(`select column_name from information_schema.columns where table_schema = 'horsegpt' and column_name like '%customer%'`);
  if (cols.rowCount !== 0) throw new Error("customer id column exposed in horsegpt");
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
