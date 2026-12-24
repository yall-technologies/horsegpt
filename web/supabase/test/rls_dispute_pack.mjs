// A disputed charge finds its sale, and an admin gets one evidence pack for it (SAAS-187).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_dispute_pack.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, asService, one, member, admin, setPrices, subscribe, payInvoice, evt, apply, rid } from "./harness/billing_admin-helpers.mjs";

const eq = (got, want, what) => { if (got !== want) throw new Error(`${what}: got ${got}, want ${want}`); };
const DUE = 1_900_000_000;
const dispute = (over) => ({ id: rid("dp_"), object: "dispute", charge: rid("ch_"), payment_intent: rid("pi_"), amount: 2000, currency: "usd",
  reason: "subscription_canceled", status: "needs_response", evidence_details: { due_by: DUE }, ...over });
const save = async (d, ref = null) => { await asService(); return (await one(`select horsegpt.svc_dispute_save($1, $2) k`, [d, ref])).k; };
const packOf = async (d, by) => {
  await asOwner();
  const { id } = await one(`select id from horsegpt.refunds where stripe_ref = $1`, [d.id]);
  await as("authenticated", by);
  return (await one(`select horsegpt.admin_dispute_pack($1) p`, [id])).p;
};
async function paidPlan() {
  await setPrices();
  const buyer = await member();
  const { sub, cus } = await subscribe(buyer, "plus");
  return { buyer, ...(await payInvoice(cus, sub, 2000)) };
}

await check("a plan dispute carries the sale, the agreement, the use and the reply-by date", async () => {
  const { buyer, ch, inv } = await paidPlan();
  await asOwner();
  await db.query(`update horsegpt.invoices set paid_at = now() - interval '5 days' where stripe_invoice_id = $1`, [inv]);
  await db.query(`insert into horsegpt.ai_usage (user_id, outcome, created_at) values ($1, 'ok', now() - interval '3 days'), ($1, 'backup', now() - interval '2 days'),
                  ($1, 'failed', now() - interval '1 day'), ($1, 'ok', now() - interval '9 days')`, [buyer]);
  await db.query(`insert into horsegpt.support_tickets (user_id, topic, subject, created_at) values ($1, 'plan', 'How do I cancel', now() - interval '1 day'),
                  ($1, 'safety', 'Private matter', now() - interval '1 day')`, [buyer]);
  const d = dispute({ charge: ch });
  eq(await apply(evt("charge.dispute.created", d)), "chargeback_needs_response", "existing handling");
  eq(await save(d), "plan", "matched");
  const p = await packOf(d, await admin());
  eq(p.sale.reference, inv, "invoice"); eq(p.buyer.name, "Test Rider", "buyer"); eq(p.consent.version, "terms-v1", "agreement");
  eq(p.use.count, 2, "answers after paying"); eq(new Date(p.dispute.respond_by).getTime() / 1000, DUE, "reply by");
  eq(p.support.length, 1, "only plan questions"); eq(JSON.stringify(p).includes("Private matter"), false, "private ticket left out");
});
await check("a ticket and a Learn item are matched by their payment", async () => {
  const [buyer, by] = [await member(), await admin()];
  await asOwner();
  const ev = await one(`insert into horsegpt.events (slug, name, kind, starts_on, ends_on, owner_id) values ($1, 'Sample Race', 'show', current_date, current_date, $2) returning id`, [rid("e").toLowerCase(), buyer]);
  const t = dispute(), l = dispute();
  await db.query(`insert into horsegpt.event_ticket_orders (event_id, ticket_name, buyer_id, qty, amount_cents, stripe_session_id, payment_intent) values ($1, 'Gate', $2, 2, 2000, $3, $4)`,
    [ev.id, buyer, rid("cs_test_"), t.payment_intent]);
  await db.query(`insert into horsegpt.learn_purchases (buyer_id, creator_id, item_kind, item_id, item_title, amount_cents, status, stripe_payment_intent, paid_at) values ($1, $2, 'video', gen_random_uuid(), 'Sample video', 2000, 'paid', $3, now())`,
    [buyer, by, l.payment_intent]);
  eq(await save(t), "ticket", "ticket"); eq(await save(l), "learn_item", "learn");
  eq((await packOf(t, by)).sale.what, "2 x Gate, Sample Race", "ticket name"); eq((await packOf(l, by)).sale.what, "Sample video", "video name");
});
await check("an unmatched dispute is kept, saving twice keeps one row, and the outcome updates", async () => {
  const d = dispute();
  eq(await save(d), "unmatched", "first");
  await save({ ...d, status: "won" });
  await asOwner();
  const r = await one(`select count(*)::int n, max(status) s from horsegpt.refunds where stripe_ref = $1`, [d.id]);
  eq(r.n, 1, "rows"); eq(r.s, "won", "status");
  eq((await packOf(d, await admin())).sale, null, "no sale");
});
await check("each look is in the audit log", async () => {
  const d = dispute(); await save(d);
  const by = await admin(); await packOf(d, by); await asOwner();
  eq((await one(`select count(*)::int n from horsegpt.audit_log where actor = $1 and action = 'dispute.pack'`, [by])).n, 1, "log rows");
});
await check("only admins see packs, and only the server files disputes", async () => {
  const { buyer, ch } = await paidPlan(); const d = dispute({ charge: ch }); await save(d);
  for (const [role, id] of [["authenticated", buyer], ["anon", null]]) {
    await as(role, id);
    await mustFail(`select horsegpt.admin_dispute_pack($1)`, [randomUUID()], /Only an admin|permission denied/);
    await mustFail(`select * from horsegpt.admin_disputes()`, [], /Only an admin|permission denied/);
    await mustFail(`select horsegpt.svc_dispute_save('{}')`, [], /permission denied/);
  }
});
await finish();
