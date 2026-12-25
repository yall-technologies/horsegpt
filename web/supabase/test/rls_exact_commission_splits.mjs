// Commission shares add up to the penny (migration 20261224132000), on a sale, a part refund and a full refund.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_exact_commission_splits.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
const assert = (c, m) => { if (!c) throw new Error(m); };
const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const one = async (sql, p = []) => (await rows(sql, p))[0];
async function check(name, fn) {
  await db.query("begin");
  try { await fn(); passed++; console.log("ok   -", name); }
  catch (e) { failures.push(name); console.log("FAIL -", name, "\n      ", e.message); }
  finally { await db.query("rollback"); }
}
async function member() {
  const id = randomUUID();
  const email = `${id}@example.test`;
  const { code } = await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true }]);
  return id;
}
// A buyer with four inviters above them, each invited by the next.
async function buyerWithUpline() {
  const people = [];
  for (let i = 0; i < 5; i++) people.push(await member());
  await db.query(`select set_config('horsegpt.allow_inviter_change', 'on', true)`);
  for (let i = 0; i < 4; i++) await db.query(`update horsegpt.accounts set invited_by = $2 where user_id = $1`, [people[i], people[i + 1]]);
  return people;
}
const setting = (key, value) => db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, JSON.stringify(value)]);
async function earn(kind, gross, creator, buyer, item) {
  const ref = `${kind}:${randomUUID()}`;
  await db.query(`select horsegpt.learn_add_earning($1, $2, 'membership', null, $3, $4, 'Test', $5, $6, true, 10000)`,
    [creator, kind, item, buyer, gross, ref]);
  return (await one(`select id from horsegpt.creator_earnings where stripe_ref = $1`, [ref])).id;
}
const shares = async (id) => (await rows(`select amount_cents c from horsegpt.learn_affiliate_earnings where earning_id = $1 order by tier`, [id])).map((r) => r.c);
const sum = (list) => list.reduce((a, b) => a + b, 0);
async function membership(creator, member) {
  return (await one(`insert into horsegpt.learn_memberships (creator_id, member_id, monthly_cents) values ($1, $2, 500) returning id`, [creator, member])).id;
}

await check("every pool from 1 to 2,000 cents is paid out whole", async () => {
  const [buyer] = await buyerWithUpline();
  const creator = await member();
  await setting("learn_affiliate_pool_bps", 10000);
  const item = await membership(creator, buyer);
  for (const pool of [1, 2, 3, 7, 33, 99, 101, 333, 1999]) {
    const got = await shares(await earn("sale", pool, creator, buyer, item));
    assert(got.length === 4 && sum(got) === pool && got.every((c) => c >= 0), `${pool} cents paid ${got.join("+")}`);
  }
  const { bad } = await one(`select count(*)::int bad from generate_series(1, 2000) p where p <>
    horsegpt.affiliate_tier_cents(p, 0, 4000) + horsegpt.affiliate_tier_cents(p, 4000, 3000)
    + horsegpt.affiliate_tier_cents(p, 7000, 2000) + horsegpt.affiliate_tier_cents(p, 9000, 1000)`);
  assert(bad === 0, `${bad} pools don't add up`);
});

await check("refunded in parts or at once, every inviter ends at exactly zero and never pays back more than they got", async () => {
  const creator = await member();
  await setting("learn_affiliate_pool_bps", 10000);
  for (const parts of [[333], [1, 332], [111, 111, 111], [100, 7, 226]]) {
    const [buyer] = await buyerWithUpline();
    const item = await membership(creator, buyer);
    const left = await shares(await earn("sale", 333, creator, buyer, item));
    for (const part of parts) {
      const back = await shares(await earn("refund", -part, creator, buyer, item));
      back.forEach((c, i) => { left[i] += c; });
      assert(back.every((c) => c <= 0) && left.every((c) => c >= 0), `after ${part}: ${left.join()}`);
    }
    assert(left.every((c) => c === 0), `${parts.join("+")} left ${left.join()}`);
  }
});

await check("a marketplace count adds up on a $25,000 sale, with whatever split Admin sets", async () => {
  const chain = await buyerWithUpline();
  for (let i = 0; i < 4; i++) await db.query(`select horsegpt.lane4_bind_downline($1, $2, 'person')`, [chain[i], chain[i + 1]]);
  for (const tiers of [[4000, 3000, 2000, 1000], [5000, 2500, 1500, 1000]]) {
    await setting("learn_affiliate_tier_bps", tiers);
    const tx = randomUUID();
    await db.query(`select horsegpt.lane4_accrue_tiers($1, $2, 2500033)`, [tx, chain[0]]);
    const got = await rows(`select amount_cents c from horsegpt.affiliate_ledger where tx_id = $1 order by tier`, [tx]);
    const pool = (await one(`select round(2500033::numeric * horsegpt.setting_int('learn_affiliate_pool_bps', 0) / 10000)::int p`)).p;
    assert(got.length === 4 && sum(got.map((r) => r.c)) === pool, `${tiers.join("/")}: ${got.map((r) => r.c).join("+")} of ${pool}`);
  }
});

// Migration 20261224136000. Both people have four inviters, so a second payout above the seller would show.
await check("a marketplace sale pays one third of our fee, once, and nothing while no fee is set", async () => {
  const [buyers, sellers] = [await buyerWithUpline(), await buyerWithUpline()];
  for (const chain of [buyers, sellers]) for (let i = 0; i < 4; i++) await db.query(`select horsegpt.lane4_bind_downline($1, $2, 'person')`, [chain[i], chain[i + 1]]);
  const price = 2500000;
  for (const { bps, fee, pool } of [{ bps: 0, fee: 0, pool: 0 }, { bps: 500, fee: 125000, pool: 41663 }]) {
    await setting("marketplace_fee_bps", bps);
    const order = randomUUID();
    await db.query(`insert into horsegpt.tradingpost_orders (id, seller_id, buyer_id, amount_cents, status, idempotency_key, released_at)
      values ($1, $2, $3, $4, 'paid', $5, now())`, [order, sellers[0], buyers[0], price, `third-${order}`]);
    await db.query(`select horsegpt.lane4_settle_marketplace_sale($1)`, [order]);
    const paid = await rows(`select recipient_id r, amount_cents c from horsegpt.affiliate_ledger where tx_id = $1 order by tier`, [order]);
    assert(sum(paid.map((x) => x.c)) === pool && paid.every((x) => buyers.includes(x.r)), `fee ${bps}: ${JSON.stringify(paid)}`);
    const seller = (await one(`select sum(credit_cents)::int c from horsegpt.ledger_entries where tx_id = $1 and account_code = 'payable:seller'`, [order])).c;
    assert(seller === price - fee, `seller is owed ${seller}`);
  }
});

await db.end();
console.log(`exact commission splits: ${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
