// Shared seeding helpers for the billing_admin database tests (rls_billing_admin_*.mjs).
import { randomUUID } from "node:crypto";
import { db, as } from "./rls-harness.mjs";

export async function asOwner() { await db.query("reset role"); }
export async function asService() { await as("service_role", null); }
export async function one(sql, params) { return (await db.query(sql, params)).rows[0]; }
export async function makeInvite(email) {
  const r = await db.query(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  return r.rows[0].code;
}
export async function signUp(code, email) {
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
export async function member(email = `${randomUUID()}@example.test`) { await asOwner(); return signUp(await makeInvite(email), email); }
export async function admin(role = "helper", limit = null) {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id, role, refund_limit_cents) values ($1, $2, $3)`, [id, role, limit]);
  return id;
}
export const HASH = "a".repeat(64);
let clock = 1_800_000_000;
export const tick = () => ++clock;
export const rid = (p) => p + randomUUID().replace(/-/g, "").slice(0, 20);
export const evt = (type, object, extra = {}) => ({ id: rid("evt_"), object: "event", type, livemode: false, created: ++clock,
  data: { object: { livemode: false, ...object } }, ...extra });
export async function apply(event, extra = {}) {
  await asService();
  return (await one(`select horsegpt.stripe_apply_event($1, $2) r`, [event, extra])).r;
}
export async function setPrices() {
  await asOwner();
  await db.query(`update horsegpt.plans set stripe_price_id_month = 'price_' || slug || 'Month01', stripe_price_id_year = 'price_' || slug || 'Year0001'
                  where slug <> 'free'`);
  await db.query(`update horsegpt.plans set price_cents = 2500, yearly_price_cents = 25000 where slug = 'business'`);
}
export function subObject({ id, customer, status = "active", plan = "plus", interval = "month", seats = 1, intent = null, cancelAtEnd = false, periodEnd }) {
  const start = clock;
  const end = periodEnd ?? start + 30 * 86400;
  return { id, object: "subscription", customer, status, cancel_at_period_end: cancelAtEnd, cancel_at: cancelAtEnd ? end : null,
    current_period_start: start, current_period_end: end, trial_end: status === "trialing" ? end : null,
    items: { data: [{ id: rid("si_"), quantity: seats, price: { id: `price_${plan}${interval === "year" ? "Year0001" : "Month01"}`, recurring: { interval } } }] },
    metadata: intent ? { intent_id: intent, plan_slug: plan } : {} };
}
// Full test-mode purchase: consent + intent as the member, then Stripe's notices as the service.
export async function subscribe(uid, plan = "plus", seats = 1, interval = "month") {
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
export async function payInvoice(cus, sub, amount = 2000, extra = { charge_id: null, fee_cents: 88, payer_fingerprint: "fpTEST123" }) {
  const inv = rid("in_"), ch = rid("ch_");
  const e = evt("invoice.paid", { id: inv, object: "invoice", customer: cus, subscription: sub, amount_paid: amount, amount_due: amount,
    currency: "usd", tax: 0, charge: ch, payment_intent: rid("pi_"), status: "paid", status_transitions: { paid_at: clock } });
  const r = await apply(e, { ...extra, charge_id: ch });
  return { inv, ch, event: e, result: r };
}
export const NEW_TABLES = ["audit_log", "feature_flags", "system_settings", "admin_alerts", "plans", "features", "plan_features",
  "checkout_intents", "subscriptions", "team_seats", "invoices", "refunds", "sale_events", "price_changes",
  "billing_notices_sent", "impersonation_sessions"];
export const LOCKBOX = ["billing_customers", "seat_contacts", "billing_jobs", "stripe_events"];
