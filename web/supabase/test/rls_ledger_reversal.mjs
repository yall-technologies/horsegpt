// Undoing a settled marketplace sale (migration 20261224131000): once only, and everything the sale paid comes back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_ledger_reversal.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
const assert = (c, m) => { if (!c) throw new Error(m); };
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
async function check(name, fn) {
  await db.query("begin");
  try { await fn(); passed++; console.log("ok   -", name); }
  catch (e) { failures.push(name); console.log("FAIL -", name, "\n      ", e.message); }
  finally { await db.query("rollback"); }
}
async function asOwner() {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', '', true)`);
}
async function as(uid) {
  await asOwner();
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: "authenticated" })]);
  await db.query("set local role authenticated");
}
async function refusal(sql, params) {
  await db.query("savepoint s");
  try { await db.query(sql, params); return null; }
  catch (e) { return e.message; }
  finally { await db.query("rollback to savepoint s"); }
}
async function member() {
  await asOwner();
  const id = randomUUID();
  const email = `${id}@example.test`;
  const { code } = await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true }]);
  return id;
}
async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}

const CENTS = 200;
const REVERSE = `select horsegpt.lane4_reverse_ledger($1, 'buyer refunded') as id`;
// A sale of $2 settled the way the app settles it, with one inviter owed a share.
async function settledSale() {
  const [seller, buyer, inviter] = [await member(), await member(), await member()];
  const order = randomUUID();
  await asOwner();
  await db.query(`insert into horsegpt.tradingpost_orders (id, seller_id, buyer_id, amount_cents, status, idempotency_key, released_at)
    values ($1, $2, $3, $4, 'paid', $5, now())`, [order, seller, buyer, CENTS, `rev-${order}`]);
  await db.query(`select horsegpt.lane4_settle_marketplace_sale($1)`, [order]);
  // The share is written here, not worked out, so this test doesn't depend on how shares are counted.
  await db.query(`insert into horsegpt.affiliate_ledger (tx_id, recipient_id, tier, split_bps, amount_cents, hold_until, status)
    values ($1, $2, 1, 4000, 16, now(), 'held')`, [order, inviter]);
  return { order, seller, buyer, inviter };
}

await check("an admin undoes a sale: ledger, inviter's share, order and the seller's books all come back", async () => {
  const s = await settledSale();
  const before = await one(`select status, amount_cents from horsegpt.affiliate_ledger where tx_id = $1`, [s.order]);
  assert(before?.status === "held" && before.amount_cents > 0, `share before: ${JSON.stringify(before)}`);
  await as(await admin());
  const { id } = await one(REVERSE, [s.order]);
  await asOwner();
  const net = await one(`select count(*)::int n, max(abs(d)) worst from (select account_code, sum(debit_cents - credit_cents) d
    from horsegpt.ledger_entries where tx_id = any($1) group by 1) x`, [[s.order, id]]);
  assert(net.n === 2 && Number(net.worst) === 0, `accounts not back to zero: ${JSON.stringify(net)}`);
  assert((await one(`select status from horsegpt.affiliate_ledger where tx_id = $1`, [s.order])).status === "reversed", "share still owed");
  assert((await one(`select status from horsegpt.tradingpost_orders where id = $1`, [s.order])).status === "refunded", "order still settled");
  assert((await one(`select sum(amount_cents)::int c from horsegpt.barnledger_entries where owner_id = $1`, [s.seller])).c === 0, "seller's books keep the income");
  const log = await one(`select after from horsegpt.audit_log where action = 'wallet.ledger_reverse' and target_id = $1`, [s.order]);
  assert(log?.after.reversal === id && log.after.shares_cancelled === 1, `log: ${JSON.stringify(log)}`);
});

await check("a sale is undone once; an undo and an unknown ID are refused", async () => {
  const s = await settledSale();
  await as(await admin());
  const { id } = await one(REVERSE, [s.order]);
  assert(/HG_ALREADY_REVERSED/.test(await refusal(REVERSE, [s.order]) ?? ""), "undone twice");
  assert(/HG_IS_REVERSAL/.test(await refusal(REVERSE, [id]) ?? ""), "an undo was undone");
  assert(/HG_NOT_FOUND/.test(await refusal(REVERSE, [randomUUID()]) ?? ""), "unknown ID looked like a success");
});

await check("a share already paid out comes off the inviter's next payout", async () => {
  const s = await settledSale();
  const share = await one(`update horsegpt.affiliate_ledger set status = 'paid' where tx_id = $1 returning amount_cents`, [s.order]);
  await as(await admin());
  const { id } = await one(REVERSE, [s.order]);
  await asOwner();
  const back = await one(`select recipient_id, amount_cents, status from horsegpt.affiliate_ledger where tx_id = $1`, [id]);
  assert(back?.recipient_id === s.inviter && back.amount_cents === -share.amount_cents && back.status === "held", JSON.stringify(back));
  assert((await one(`select status from horsegpt.affiliate_ledger where tx_id = $1`, [s.order])).status === "paid", "paid history changed");
});

await check("the buyer, the seller and the inviter can't undo a sale, and a refunded order can't settle again", async () => {
  const s = await settledSale();
  for (const who of [s.buyer, s.seller, s.inviter]) {
    await as(who);
    assert(/Only an admin/.test(await refusal(REVERSE, [s.order]) ?? ""), "a member undid a sale");
  }
  await as(await admin());
  await db.query(REVERSE, [s.order]);
  await asOwner();
  assert(/HG_NOT_PAID/.test(await refusal(`select horsegpt.lane4_settle_marketplace_sale($1)`, [s.order]) ?? ""), "settled again");
});

await db.end();
console.log(`ledger reversal: ${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
