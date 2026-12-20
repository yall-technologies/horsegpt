// Plans, billing (Stripe TEST mode) and admin: row-level security tests run AS the signed-in role ("authenticated"
// with a JWT subject), never as the service key unless the test is about the service-only doors.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_billing_admin_3.mjs
// Part 3.
import { randomUUID } from "node:crypto";
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, asService, one, member, admin, tick, rid, evt, apply, setPrices, subscribe, payInvoice } from "./harness/billing_admin-helpers.mjs";

await check("chargeback: refund row of kind chargeback, one chargeback event, alert", async () => {
  await setPrices();
  const a = await member();
  const { sub, cus } = await subscribe(a, "plus");
  const { ch } = await payInvoice(cus, sub, 2000);
  const dp = rid("dp_");
  const e = evt("charge.dispute.created", { id: dp, object: "dispute", charge: ch, amount: 2000, currency: "usd", reason: "fraudulent", status: "needs_response" });
  if ((await apply(e)) !== "chargeback_needs_response") throw new Error("dispute");
  await apply({ ...e, id: rid("evt_"), created: tick() });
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
  await db.query(`select horsegpt.admin_set_setting('site_banner', '"Maintenance tonight"', 'testing')`);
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
  for (const t of ["audit_log", "feature_flags", "admin_alerts", "price_changes", "billing_notices_sent", "sale_events"]) {
    if ((await one(`select count(*)::int n from horsegpt.${t}`)).n !== 0) throw new Error(`member reads ${t}`);
  }
  const visible = await db.query(`select key from horsegpt.system_settings order by key`);
  if (visible.rows.length !== 16 || visible.rows.some((r) => !String(r.key).startsWith("daysheet_"))) throw new Error("member reads non-DaySheet settings");
  await mustFail(`select horsegpt.admin_set_setting('daysheet_due_week_days', '3')`, [], /Only|Not allowed/);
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
  if ((await one(`select horsegpt.admin_set_flag('parent_pays_for_child', true, 'yes go') r`)).r !== "confirm_needed") throw new Error("no confirm step");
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
  await mustFail(`select horsegpt.setting_int('chat_per_minute_limit')`, [], /permission denied/); // not callable by signed-in people
  await asService();
  if ((await one(`select horsegpt.setting_int('chat_per_minute_limit') n`)).n !== 7) throw new Error("not saved");
  await as("authenticated", owner);
  await db.query(`select horsegpt.admin_set_setting('chat_per_minute_limit', '10', 'restore')`);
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
  await db.query(`select horsegpt.admin_set_setting('brand_draft', '{"logo":"gold-rope","colors":{"primary":"#b8860b"}}', 'brand draft')`);
  await db.query(`select horsegpt.admin_publish_brand('launch')`);
  await as("authenticated", a);
  const s = await db.query(`select * from horsegpt.public_settings()`);
  const keys = s.rows.map((r) => r.key).sort().join(",");
  if (keys !== "brand,renewal_terms_version,site_banner") throw new Error(keys);
  if (s.rows.find((r) => r.key === "brand").value.colors.primary !== "#b8860b") throw new Error("brand not published");
  if (s.rows.find((r) => r.key === "site_banner").value !== "Maintenance tonight at 10") throw new Error("banner");
  const shown = await db.query(`select key from horsegpt.system_settings order by key`);
  if (shown.rows.length !== 16 || shown.rows.some((r) => !String(r.key).startsWith("daysheet_"))) throw new Error("member reads settings table");
  if ((await one(`select count(*)::int n from horsegpt.system_settings where key = 'grace_days'`)).n !== 0) throw new Error("member reads grace_days");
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

await finish();
