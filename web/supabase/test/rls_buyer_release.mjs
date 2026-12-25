// A sale pays the seller only after the buyer releases it (migration 20261224133000).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_buyer_release.mjs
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

const RELEASE = `select horsegpt.tradingpost_release($1)`;
const PROBLEM = `select horsegpt.tradingpost_problem($1, $2)`;
const DECIDE = `select horsegpt.tradingpost_decide($1, $2, $3)`;
const SETTLE = `select horsegpt.lane4_settle_marketplace_sale($1)`;
async function paidSale() {
  const [seller, buyer] = [await member(), await member()];
  const order = randomUUID();
  await asOwner();
  await db.query(`insert into horsegpt.tradingpost_orders (id, seller_id, buyer_id, amount_cents, status, idempotency_key)
    values ($1, $2, $3, 2500, 'paid', $4)`, [order, seller, buyer, `release-${order}`]);
  return { order, seller, buyer };
}
async function settle(order) {
  await asOwner();
  const refused = await refusal(SETTLE, [order]);
  const { n } = await one(`select count(*)::int as n from horsegpt.ledger_entries where tx_id = $1`, [order]);
  assert(n === 0, "a refused settle wrote to the ledger");
  return refused;
}

await check("a paid sale can't settle before the buyer releases it, and settles after", async () => {
  const s = await paidSale();
  assert(/HG_NOT_RELEASED/.test(await settle(s.order) ?? ""), "settled with no word from the buyer");
  await as(s.seller);
  assert(/HG_BUYER_ONLY/.test(await refusal(RELEASE, [s.order]) ?? ""), "the seller released their own sale");
  assert(/permission denied/.test(await refusal(`update horsegpt.tradingpost_orders set released_at = now() where id = $1`, [s.order]) ?? ""), "the seller wrote the release straight in");
  await as(s.buyer);
  await db.query(RELEASE, [s.order]);
  await db.query(RELEASE, [s.order]);
  await asOwner();
  await db.query(SETTLE, [s.order]);
  assert((await one(`select status from horsegpt.tradingpost_orders where id = $1`, [s.order])).status === "settled", "didn't settle");
  const told = await one(`select count(*)::int as n from horsegpt.notifications where user_id = $1 and kind = 'order_released'`, [s.seller]);
  assert(told.n === 1, `seller told ${told.n} times`);
});

await check("a problem from either side freezes the sale, even one already released, until an admin decides", async () => {
  for (const side of ["buyer", "seller"]) {
    const s = await paidSale();
    await as(s.buyer);
    await db.query(RELEASE, [s.order]);
    await as(s[side]);
    assert(/HG_REASON/.test(await refusal(PROBLEM, [s.order, "  "]) ?? ""), "an empty problem was taken");
    await db.query(PROBLEM, [s.order, "The X-rays show a chip"]);
    assert(/HG_FROZEN/.test(await refusal(PROBLEM, [s.order, "again"]) ?? ""), "a second problem replaced the first");
    assert(/HG_ADMIN_ONLY/.test(await refusal(DECIDE, [s.order, true, "me"]) ?? ""), `the ${side} decided it`);
    assert(/HG_FROZEN/.test(await settle(s.order) ?? ""), "a frozen sale settled");
    const boss = await admin();
    await as(boss);
    assert(/HG_REASON/.test(await refusal(DECIDE, [s.order, true, ""]) ?? ""), "decided with no reason");
    await db.query(DECIDE, [s.order, side === "seller", "Vet report read"]);
    const after = await settle(s.order);
    if (side === "buyer") assert(/HG_NOT_RELEASED/.test(after ?? ""), "going back to the buyer kept the old release");
    else assert(after === null, `an admin's release didn't settle: ${after}`);
  }
});

await check("a stranger, a signed-out visitor and an admin who is the seller get nowhere", async () => {
  const s = await paidSale();
  await as(await member());
  for (const [sql, args] of [[RELEASE, [s.order]], [PROBLEM, [s.order, "x"]]]) {
    assert(/HG_NOT_FOUND/.test(await refusal(sql, args) ?? ""), "a stranger reached the order");
  }
  await asOwner();
  await db.query("set local role anon");
  assert(/permission denied/.test(await refusal(RELEASE, [s.order]) ?? ""), "signed out reached it");
  await asOwner();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [s.seller]);
  await as(s.seller);
  assert(/HG_OWN_ORDER/.test(await refusal(DECIDE, [s.order, true, "mine"]) ?? ""), "an admin released their own sale");
});

await check("Admin can switch either step off, and only then does a sale settle without it", async () => {
  const flip = async (key, on) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, JSON.stringify(on)]); };
  const s = await paidSale();
  await flip("sale_problem_freezes", false);
  await as(s.buyer);
  await db.query(PROBLEM, [s.order, "Late papers"]);
  assert(/HG_NOT_RELEASED/.test(await settle(s.order) ?? ""), "a sale settled with no release while the release step is on");
  await flip("sale_needs_buyer_release", false);
  await flip("sale_problem_freezes", true);
  assert(/HG_FROZEN/.test(await settle(s.order) ?? ""), "a frozen sale settled while the freeze is on");
  await flip("sale_problem_freezes", false);
  await as(s.seller);
  const rules = await one(`select * from horsegpt.sale_rules()`);
  assert(rules.needs_release === false && rules.problem_freezes === false, JSON.stringify(rules));
  assert(await settle(s.order) === null, "both steps off, and it still didn't settle");
});

await db.end();
console.log(`buyer release: ${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
