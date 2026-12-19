// Plans, billing (Stripe TEST mode) and admin: row-level security tests run AS the signed-in role ("authenticated"
// with a JWT subject), never as the service key unless the test is about the service-only doors.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_billing_admin_4.mjs
// Part 4.
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asService, one, member, admin, evt, apply, setPrices, subObject, subscribe, payInvoice } from "./harness/billing_admin-helpers.mjs";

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

await finish();
