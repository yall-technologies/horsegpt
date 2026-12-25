// The nightly check of the money books (20261224220000): each way they can be wrong is found, true books pass, admins are told once.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_books_check.mjs
import { randomUUID } from "node:crypto";
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one, rows } from "./harness/wave4-helpers.mjs";

const admin = async () => { const id = await member(); await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };
const problems = async () => { await asOwner(); return rows(`select problem, ref, off_by::int from horsegpt.books_problems() order by problem`); };
const run = async () => { await as("service_role", null); return (await one(`select horsegpt.run_books_check() n`)).n; };
const line = (tx, debit, credit, account = "cash:buyer") => db.query(`insert into horsegpt.ledger_entries (tx_id, account_code, debit_cents, credit_cents) values ($1, $2, $3, $4)`, [tx, account, debit, credit]);

/** A sale of $500 in the given state, put in as the owner so any state can be tried. */
async function sale(status, cents = 50000) {
  const [seller, buyer] = [await member(), await member()];
  await asOwner();
  return (await one(`insert into horsegpt.tradingpost_orders (seller_id, buyer_id, amount_cents, status, idempotency_key) values ($1, $2, $3, $4, $5) returning id`,
    [seller, buyer, cents, status, randomUUID()])).id;
}
async function only(kind, ref, off) {
  const found = await problems();
  assert(found.length === 1 && found[0].problem === kind && found[0].ref === ref && found[0].off_by === off, `${kind}: ${JSON.stringify(found)}`);
}

await check("a real sale settled by the app and a real wallet transfer pass", async () => {
  const id = await sale("paid");
  await db.query(`select horsegpt.lane4_settle_marketplace_sale($1)`, [id]);
  await as("authenticated", await member());
  await db.query(`select horsegpt.lane4_cash_transfer('onramp', 2500, null, $1)`, [randomUUID()]);
  assert((await problems()).length === 0, JSON.stringify(await problems()));
});

await check("two sides that don't match", async () => {
  const id = await sale("settled");
  await line(id, 50000, 0); await line(id, 0, 49900, "payable:seller");
  await only("two_sides_differ", id, 100);
});

await check("a finished sale missing from the books, or booked twice", async () => {
  const id = await sale("settled");
  await only("sale_not_booked", id, 50000);
  for (let i = 0; i < 2; i++) { await line(id, 50000, 0); await line(id, 0, 50000, "payable:seller"); }
  await only("sale_not_booked", id, -50000);
});

await check("a sale booked before it finished", async () => {
  const id = await sale("open");
  await line(id, 50000, 0); await line(id, 0, 50000, "payable:seller");
  await only("booked_before_settled", id, 50000);
});

await check("a refund with no undo in the books, and one with it", async () => {
  const id = await sale("refunded");
  await line(id, 50000, 0); await line(id, 0, 50000, "payable:seller");
  await only("refund_not_booked", id, 50000);
  const undo = randomUUID();
  await line(undo, 0, 50000); await line(undo, 50000, 0, "payable:seller");
  await db.query(`select horsegpt.audit_write('wallet.ledger_reverse', 'ledger_tx', $1, null, jsonb_build_object('reversal', $2::text), 'test')`, [id, undo]);
  assert((await problems()).length === 0, JSON.stringify(await problems()));
});

await check("a transfer not in the books, and money with nothing behind it", async () => {
  const from = await member();
  await asOwner();
  const id = (await one(`insert into horsegpt.cash_transfers (from_owner_id, kind, amount_cents, idempotency_key) values ($1, 'send', 900, $2) returning id`, [from, randomUUID()])).id;
  await only("transfer_not_booked", id, 900);
  await line(id, 900, 0); await line(id, 0, 900);
  const stray = randomUUID();
  await line(stray, 300, 0); await line(stray, 0, 300);
  await only("no_known_reason", stray, 300);
});

await check("invite shares bigger than the sale", async () => {
  const id = await sale("settled");
  await line(id, 50000, 0); await line(id, 0, 50000, "payable:seller");
  const who = await member();
  await asOwner();
  await db.query(`insert into horsegpt.affiliate_ledger (tx_id, recipient_id, tier, split_bps, amount_cents) values ($1, $2, 1, 4000, 50001)`, [id, who]);
  await only("shares_over_sale", id, 1);
});

await check("the nightly run keeps one line a day and tells each admin once", async () => {
  const boss = await admin();
  assert((await run()) === 0, "true books");
  const bell = async () => { await asOwner(); return rows(`select title, link from horsegpt.notifications where user_id = $1 and kind = 'books_off'`, [boss]); };
  assert((await bell()).length === 0, "nobody is told when it all adds up");
  const id = await sale("settled");
  assert((await run()) === 1 && (await run()) === 1, "found");
  const told = await bell();
  assert(told.length === 1 && told[0].link === "/admin#books" && /1 to look at/.test(told[0].title), JSON.stringify(told));
  const kept = await rows(`select problems, detail from horsegpt.books_checks`);
  assert(kept.length === 1 && kept[0].problems === 1 && kept[0].detail[0].ref === id, JSON.stringify(kept));
  assert(Object.keys(kept[0].detail[0]).sort().join() === "off_by,problem,ref", "no names kept");
});

await check("admins read it, members see nothing and can't run it", async () => {
  await run();
  await as("authenticated", await admin());
  assert((await rows(`select 1 from horsegpt.books_checks`)).length === 1, "an admin");
  await as("authenticated", await member());
  assert((await rows(`select 1 from horsegpt.books_checks`)).length === 0, "a member");
  await mustFail(`select horsegpt.run_books_check()`);
  await mustFail(`select * from horsegpt.books_problems()`);
  await mustFail(`insert into horsegpt.books_checks (checked_on, entries, problems) values (current_date + 1, 0, 0)`);
});

await finish();
