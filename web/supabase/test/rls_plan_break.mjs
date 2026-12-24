// Taking a break from a plan and saying why when cancelling (SAAS-139), run AS the member, a stranger, an admin and the service.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_plan_break.mjs
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, asService, one, member, admin, setPrices, subscribe, evt, subObject, apply } from "./harness/billing_admin-helpers.mjs";

const HOUR = 3600;
const MONTH_END = Math.floor(Date.now() / 1000) + 20 * 86400;
let at = Math.floor(Date.now() / 1000);
const state = async (sub, over) => { await asService(); return (await one(`select horsegpt.svc_subscription_state($1, $2) ok`, [{ id: sub, cancel_at_period_end: false, cancel_at: null, pause_collection: null, status: "active", ...over }, ++at])).ok; };
const pausedFor = (until) => ({ pause_collection: { behavior: "void", resumes_at: until } });
const planOf = async (u) => { await as("authenticated", u); return (await one(`select plan_slug from horsegpt.my_plan()`)).plan_slug; };
const askBreak = async (u, n) => { await as("authenticated", u); return one(`select stripe_subscription_id, extract(epoch from resumes_at)::bigint::text t from horsegpt.billing_request_break($1)`, [n]); };
const change = async (u) => { await as("authenticated", u); return one(`select * from horsegpt.my_plan_change()`); };
const shift = async (sub, from, until, end) => { await asOwner(); await db.query(`update horsegpt.subscriptions set pause_from = to_timestamp($2), pause_until = to_timestamp($3), current_period_end = to_timestamp($4) where stripe_subscription_id = $1`, [sub, from, until, end]); };
async function payer(plan = "plus", seats = 1, interval = "month") {
  await setPrices();
  const u = await member();
  const s = await subscribe(u, plan, seats, interval);
  await asOwner();
  await db.query(`update horsegpt.subscriptions set current_period_end = to_timestamp($2) where stripe_subscription_id = $1`, [s.sub, MONTH_END]);
  return { u, ...s };
}
const now = () => Math.floor(Date.now() / 1000);

await check("a break keeps the plan until the paid time ends, drops to Free during it, then brings the plan back", async () => {
  const p = await payer();
  const r = await askBreak(p.u, 2);
  const want = (await one(`select extract(epoch from to_timestamp($1) + interval '2 months' - interval '1 hour')::bigint::text t`, [MONTH_END])).t;
  if (r.stripe_subscription_id !== p.sub || r.t !== want) throw new Error(JSON.stringify(r));
  if ((await change(p.u)).pause_until) throw new Error("saved a break before Stripe agreed");
  await state(p.sub, pausedFor(Number(want)));
  let c = await change(p.u);
  if (c.on_break || !c.pause_until || c.break_months.length) throw new Error(JSON.stringify(c));
  if ((await planOf(p.u)) !== "plus") throw new Error("lost time already paid for");
  await shift(p.sub, now() - HOUR, now() + HOUR, now() + 5 * 86400);
  c = await change(p.u);
  if (!c.on_break || (await planOf(p.u)) !== "free") throw new Error("still on the plan during the break");
  await shift(p.sub, now() - 2 * HOUR, now() - HOUR, now() + 5 * 86400);
  if ((await planOf(p.u)) !== "plus") throw new Error("plan did not come back");
});
await check("a renewal notice during the break does not move its start", async () => {
  const p = await payer();
  await state(p.sub, pausedFor(MONTH_END + 30 * 86400));
  await apply(evt("customer.subscription.updated", subObject({ id: p.sub, customer: p.cus, periodEnd: MONTH_END + 30 * 86400 })));
  await state(p.sub, pausedFor(MONTH_END + 30 * 86400));
  await asOwner();
  const r = await one(`select extract(epoch from pause_from)::bigint::text f from horsegpt.subscriptions where stripe_subscription_id = $1`, [p.sub]);
  if (Number(r.f) !== MONTH_END) throw new Error(r.f);
});
await check("ending a break: before it starts it is just called off; inside it, the plan waits for the next bill, so no month is free", async () => {
  const p = await payer();
  await state(p.sub, pausedFor(MONTH_END + 60 * 86400));
  if ((await askBreak(p.u, 0)).t !== null) throw new Error("a break not started should end now");
  const end = now() + 9 * 86400;
  await shift(p.sub, now() - HOUR, now() + 50 * 86400, end);
  if (Number((await askBreak(p.u, 0)).t) !== end - HOUR) throw new Error("wrong come-back time");
  await shift(p.sub, null, null, end);
  await as("authenticated", p.u);
  await mustFail(`select * from horsegpt.billing_request_break(0)`, [], /HG_NO_BREAK/);
});
await check("refused: no plan, a length not on the list, yearly, cancelling, unpaid, a second break", async () => {
  const none = await member();
  await as("authenticated", none);
  await mustFail(`select * from horsegpt.billing_request_break(1)`, [], /HG_NO_PLAN/);
  const p = await payer();
  await as("authenticated", p.u);
  for (const n of [4, -1, null]) await mustFail(`select * from horsegpt.billing_request_break($1)`, [n], /HG_BAD_BREAK/);
  const set = async (sql) => { await asOwner(); await db.query(`update horsegpt.subscriptions set ${sql} where stripe_subscription_id = $1`, [p.sub]); await as("authenticated", p.u); };
  await set("cancel_at_period_end = true");
  await mustFail(`select * from horsegpt.billing_request_break(1)`, [], /HG_CANCELLING/);
  await set("cancel_at_period_end = false, status = 'past_due', grace_until = now() + interval '1 day'");
  await mustFail(`select * from horsegpt.billing_request_break(1)`, [], /HG_UNPAID/);
  await set("status = 'active', pause_until = now() + interval '40 days', pause_from = now() + interval '9 days'");
  await mustFail(`select * from horsegpt.billing_request_break(1)`, [], /HG_ON_BREAK/);
  const y = await payer("plus", 1, "year");
  await as("authenticated", y.u);
  await mustFail(`select * from horsegpt.billing_request_break(1)`, [], /HG_YEARLY/);
  if ((await change(y.u)).break_months.length) throw new Error("yearly offered a break");
});
await check("Admin sets the lengths; an empty list turns breaks off", async () => {
  const p = await payer();
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '" 6, 2,x, 2"' where key = 'plan_break_months'`);
  if ((await change(p.u)).break_months.join() !== "2,6") throw new Error("lengths");
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '""' where key = 'plan_break_months'`);
  if ((await change(p.u)).break_months.length) throw new Error("still offered");
  await mustFail(`select * from horsegpt.billing_request_break(2)`, [], /HG_BAD_BREAK/);
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '"1,2,3"' where key = 'plan_break_months'`);
});
await check("a team's seats rest with the payer's break", async () => {
  const p = await payer("business", 2);
  const mate = await member();
  await asOwner();
  await db.query(`insert into horsegpt.team_seats (subscription_id, user_id, role, invited_by, accepted_at) values ($1, $2, 'member', $3, now())`, [p.subId, mate, p.u]);
  if ((await planOf(mate)) !== "business") throw new Error("seat");
  await shift(p.sub, now() - HOUR, now() + HOUR, now() + 86400);
  if ((await planOf(mate)) !== "free") throw new Error("seat still paid during the break");
});
await check("cancelling saves the reason and note; a made-up reason is refused; keeping the plan clears them", async () => {
  const p = await payer();
  await as("authenticated", p.u);
  await mustFail(`select * from horsegpt.billing_request_cancel('because', null)`, [], /HG_BAD_REASON/);
  await mustFail(`select * from horsegpt.billing_request_cancel(null, repeat('x', 1001))`, [], /HG_TOO_LONG/);
  const r = await one(`select * from horsegpt.billing_request_cancel('unused', ' sold my mare ')`);
  if (r.stripe_subscription_id !== p.sub) throw new Error("wrong plan");
  await state(p.sub, { cancel_at_period_end: true, cancel_at: MONTH_END, cancellation_details: { feedback: "unused", comment: null } });
  if (!(await change(p.u)).cancelling || (await planOf(p.u)) !== "plus") throw new Error("cancel state");
  await asOwner();
  let s = await one(`select cancel_reason r, cancel_comment c from horsegpt.subscriptions where stripe_subscription_id = $1`, [p.sub]);
  if (s.r !== "unused" || s.c !== "sold my mare") throw new Error(JSON.stringify(s));
  const boss = await admin();
  await as("authenticated", boss);
  const row = (await db.query(`select * from horsegpt.admin_cancel_reasons(365)`)).rows.find((x) => x.reason === "unused");
  if (!row || row.people < 1 || !row.notes.includes("sold my mare")) throw new Error(JSON.stringify(row));
  await state(p.sub, {});
  await asOwner();
  s = await one(`select cancel_reason r, cancel_comment c from horsegpt.subscriptions where stripe_subscription_id = $1`, [p.sub]);
  if (s.r || s.c || (await change(p.u)).cancelling) throw new Error("keeping the plan left the reason");
});
await check("old news never overwrites newer news", async () => {
  const p = await payer();
  await state(p.sub, pausedFor(MONTH_END + 30 * 86400));
  await asService();
  const r = await one(`select horsegpt.svc_subscription_state($1, 5) ok`, [{ id: p.sub, pause_collection: null }]);
  if (r.ok || !(await change(p.u)).pause_until) throw new Error("stale event applied");
});
await check("nobody else gets in: signed-out, another member, a member on the service or admin doors", async () => {
  const p = await payer();
  const other = await member();
  if (await change(other)) throw new Error("saw someone else's plan");
  await as("authenticated", other);
  await mustFail(`select * from horsegpt.admin_cancel_reasons(30)`, [], /Only an admin/);
  await mustFail(`select horsegpt.svc_subscription_state('{}'::jsonb, 1)`, [], /permission denied/);
  await mustFail(`select horsegpt.setting_list('cancel_reasons')`, [], /permission denied/);
  await mustFail(`update horsegpt.subscriptions set pause_until = null where stripe_subscription_id = $1`, [p.sub], /permission denied/);
  await as("anon", null);
  for (const f of ["my_plan_change()", "billing_request_break(1)", "billing_request_cancel(null, null)", "admin_cancel_reasons(1)"]) await mustFail(`select * from horsegpt.${f}`, [], /permission denied/);
});
await finish();
