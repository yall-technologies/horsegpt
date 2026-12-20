// Plans, billing (Stripe TEST mode) and admin: row-level security tests run AS the signed-in role ("authenticated"
// with a JWT subject), never as the service key unless the test is about the service-only doors.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_billing_admin_2.mjs
// Part 2.
import { randomUUID } from "node:crypto";
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, asService, one, member, admin, HASH, tick, rid, evt, apply, setPrices, subObject, subscribe, payInvoice, NEW_TABLES, LOCKBOX } from "./harness/billing_admin-helpers.mjs";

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
  if ((await one(`select horsegpt.admin_set_flag('pause_paid_signups', true, 'testing') r`)).r !== "on") throw new Error("pause");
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
  const again = { ...event, id: rid("evt_"), created: tick() };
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

await finish();
