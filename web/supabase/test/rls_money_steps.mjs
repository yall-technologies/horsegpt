// Money moves only by real steps (migration 20261224209000). Every pair of statuses is tried on every money table.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_money_steps.mjs
import { randomUUID } from "node:crypto";
import { check, db, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { q, one, expect, member } from "./harness/horses_results-helpers.mjs";

// What a person would call right. Written out here, apart from the database, so a slip there shows up.
const RIGHT = {
  tradingpost_orders: { open: ["paid"], paid: ["settled", "refunded"], settled: ["refunded"] },
  event_ticket_orders: { paid: ["refunded"] },
  learn_purchases: { pending: ["paid", "canceled"], canceled: ["paid"], paid: ["refunded"] },
  listing_feature_orders: { pending: ["paid", "cancelled"], cancelled: ["paid"] },
  fundraiser_donations: { pending: ["paid", "failed"], failed: ["paid"] },
  client_invoices: { draft: ["sent", "void"], sent: ["paid", "overdue", "void"], overdue: ["paid", "void"] },
  barnledger_invoices: { open: ["paid", "void"] },
  countertop_tickets: { quoted: ["paid", "void"] },
  crewpay_runs: { held: ["paid"] },
  affiliate_ledger: { held: ["payable", "reversed"], payable: ["held", "reversed", "paid"] },
  pay_intents: { started: ["paid", "failed", "held"], held: ["started", "paid", "failed"], failed: ["started"] },
  cash_transfers: { pending: ["held", "released", "failed"], held: ["released", "failed"] },
};

for (const [table, right] of Object.entries(RIGHT)) {
  await check(`${table}: only the real steps go through`, async () => {
    const { def } = await one(`select pg_get_triggerdef(oid) def from pg_trigger where tgrelid = $1::regclass and tgname = $2`, [`horsegpt.${table}`, `${table}_steps`]);
    const allowed = await one(`select pg_get_constraintdef(oid) d from pg_constraint where conrelid = $1::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ~ '\\(status = ANY'`, [`horsegpt.${table}`]);
    const all = [...allowed.d.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1]);
    expect(all.length > 1, "status list not found");
    await db.query("create temp table steps_try (status text) on commit drop");
    await db.query(def.replace(`horsegpt.${table}`, "steps_try"));
    for (const from of all) for (const to of all) {
      await db.query("truncate steps_try"); await db.query("insert into steps_try values ($1)", [from]);
      const go = "update steps_try set status = $1";
      if (from === to || right[from]?.includes(to)) await db.query(go, [to]);
      else await mustFail(go, [to], /HG_BAD_STEP/);
    }
  });
}

await check("a real finished sale can't be opened again, not even by the server", async () => {
  const seller = await member(), buyer = await member();
  await asOwner();
  const { id } = await one(`insert into horsegpt.tradingpost_orders (seller_id, buyer_id, amount_cents, status, idempotency_key)
    values ($1, $2, 5000, 'paid', $3) returning id`, [seller, buyer, randomUUID()]);
  await db.query("select horsegpt.lane4_settle_marketplace_sale($1)", [id]);
  // the test database gives the server role no table rights, so the table owner stands in: a stronger case
  for (const back of ["open", "paid"]) await mustFail("update horsegpt.tradingpost_orders set status = $2 where id = $1", [id, back], /HG_BAD_STEP/);
  expect((await q("select status from horsegpt.tradingpost_orders where id = $1", [id]))[0].status === "settled", "the sale moved");
});
await finish();
