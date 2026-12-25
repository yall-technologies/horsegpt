// Money records stay put for seven years, their amounts can't change, and only admins can download them.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_money_records.mjs
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { member, ok, one, rows } from "./harness/barn_care-helpers.mjs";

const YEAR = new Date().getUTCFullYear();
const KEPT = /HG_MONEY_KEPT/;
const admin = async () => { const a = await member(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [a.id]); return a; };
const sale = async (buyer, seller, { paid = `${YEAR}-03-01T12:00:00Z`, test = false, cents = 2500 } = {}) => (await one(`insert into horsegpt.learn_purchases
  (buyer_id, creator_id, item_kind, item_id, item_title, amount_cents, currency, status, test_mode, paid_at) values ($1, $2, 'course', gen_random_uuid(), 'Turns', $3, 'usd', $4, $5, $6) returning id`,
  [buyer, seller, cents, paid ? "paid" : "pending", test, paid])).id;
const file = (after) => rows(`select r.*, r.moved_at::text as moved_at from horsegpt.admin_money_records($1, $2, $3) r`, [YEAR, after?.moved_at ?? null, after?.record_id ?? ""]);

await check("a paid order can't be removed or repriced, not even by the server; a refund still marks it", async () => {
  const [a, b] = [await member(), await member()];
  const id = await sale(a.id, b.id);
  await mustFail(`delete from horsegpt.learn_purchases where id = $1`, [id], KEPT);
  await mustFail(`update horsegpt.learn_purchases set amount_cents = 1 where id = $1`, [id], KEPT);
  await mustFail(`update horsegpt.learn_purchases set paid_at = null where id = $1`, [id], KEPT);
  await mustFail(`delete from auth.users where id = $1`, [a.id], KEPT);
  await db.query(`update horsegpt.learn_purchases set status = 'refunded', refunded_at = now() where id = $1`, [id]);
});
await check("an order nobody paid and a practice order can still go", async () => {
  const [a, b] = [await member(), await member()];
  for (const id of [await sale(a.id, b.id, { paid: null }), await sale(a.id, b.id, { test: true })]) ok((await db.query(`delete from horsegpt.learn_purchases where id = $1`, [id])).rowCount === 1, "still there");
});
await check("seven years is the least, whatever the setting says; a longer setting holds longer", async () => {
  const [a, b] = [await member(), await member()];
  const ago = async (years) => (await one(`select now() - make_interval(years => $1) - interval '1 day' as at`, [years])).at;
  const [six, eight] = [await sale(a.id, b.id, { paid: await ago(6) }), await sale(a.id, b.id, { paid: await ago(8) })];
  await db.query(`update horsegpt.system_settings set value = '9' where key = 'money_records_keep_years'`);
  await mustFail(`delete from horsegpt.learn_purchases where id = $1`, [eight], KEPT);
  ok((await one(`select greatest(horsegpt.money_keep_years(), 0) n`)).n === 9, "setting not used");
  await db.query(`update horsegpt.system_settings set value = '7' where key = 'money_records_keep_years'`);
  await mustFail(`delete from horsegpt.learn_purchases where id = $1`, [six], KEPT);
  ok((await db.query(`delete from horsegpt.learn_purchases where id = $1`, [eight])).rowCount === 1, "an eight year old record is held");
});
await check("every money table has the guard, and none can be emptied", async () => {
  const names = ["affiliate_ledger", "creator_earnings", "learn_affiliate_earnings", "refunds", "invoices", "learn_purchases", "event_ticket_orders", "fundraiser_donations", "listing_feature_orders", "ledger_entries"];
  for (const name of names) {
    await mustFail(`truncate horsegpt.${name} cascade`, [], KEPT);
    const { n } = await one(`select count(*)::int n from pg_trigger where tgrelid = $1::regclass and tgname in ($2, 'ledger_entries_no_update') and tgenabled = 'O'`, [`horsegpt.${name}`, `${name}_keep`]);
    ok(n === 1, `${name} has no guard`);
  }
});
await check("an admin's file has the year's real money once each, by member number, and the download is logged once", async () => {
  const [boss, a, b] = [await admin(), await member(), await member()];
  const id = await sale(a.id, b.id);
  await sale(a.id, b.id, { paid: null }); await sale(a.id, b.id, { test: true }); await sale(a.id, b.id, { paid: `${YEAR - 1}-06-01T12:00:00Z` });
  await db.query(`insert into horsegpt.refunds (account_id, kind, amount_cents, currency, status) values ($1, 'refund', 500, 'usd', 'succeeded')`, [a.id]);
  await db.query(`insert into horsegpt.ledger_entries (tx_id, account_code, debit_cents, credit_cents, status) values (gen_random_uuid(), 'platform_fee', 0, 250, 'posted')`);
  const no = (await one(`select member_no from horsegpt.accounts where user_id = $1`, [a.id])).member_no;
  await as("authenticated", boss.id);
  const first = await file();
  ok(first.length === 3, `lines: ${JSON.stringify(first)}`);
  const line = first.find((l) => l.record_id === id);
  ok(Number(line.amount_cents) === 2500 && String(line.member_no) === String(no) && line.record === "Lesson sale", JSON.stringify(line));
  ok(first.some((l) => Number(l.amount_cents) === -500) && first.some((l) => Number(l.credit_cents) === 250), "refund or ledger line missing");
  ok((await file(first.at(-1))).length === 0, "the next page repeats lines");
  ok((await file(first[0])).length === 2, "the next page skips lines");
  await asOwner();
  ok((await one(`select count(*)::int n from horsegpt.audit_log where action = 'money_records_download'`)).n === 1, "not logged once");
});
await check("members and visitors can't download it", async () => {
  const a = await member();
  await as("authenticated", a.id);
  await mustFail(`select * from horsegpt.admin_money_records($1)`, [YEAR], /HG_ADMIN_ONLY/);
  await as("anon", null);
  await mustFail(`select * from horsegpt.admin_money_records($1)`, [YEAR], /permission denied/);
});
await finish();
