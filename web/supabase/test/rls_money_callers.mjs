// A member can use the money functions only for themselves (migration 20261223086500).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_money_callers.mjs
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
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ ...(uid && { sub: uid }), role: "authenticated" })]);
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

const PNL = `select * from horsegpt.lane4_barn_pnl($1, current_date - 5, current_date + 1)`;
const TAX = `select * from horsegpt.lane4_tax_package($1, extract(year from now())::int)`;
const TRACK = `select horsegpt.lane4_track_1099($1, $2)`;
const BIND = `select horsegpt.lane4_bind_downline($1, $2, 'person')`;
const HOW_MANY = async (sql, args = []) => (await db.query(sql, args)).rows.length;

async function withBooks() {
  const owner = await member();
  await asOwner();
  await db.query(`insert into horsegpt.barnledger_entries (owner_id, category_key, amount_cents, occurred_on, memo) values ($1, 'sale', 900, current_date, 'x')`, [owner]);
  await db.query(`select horsegpt.lane4_post_ledger(gen_random_uuid(), 'cash:buyer', 'payable:seller', 900)`);
  return owner;
}

await check("barn books, tax totals and the whole ledger: the owner and an admin see them, another member sees nothing", async () => {
  const owner = await withBooks();
  await as(await member());
  assert(await HOW_MANY(PNL, [owner]) === 0, "another member read the barn books");
  assert(await HOW_MANY(TAX, [owner]) === 0, "another member read the tax totals");
  assert(await HOW_MANY(`select * from horsegpt.lane4_reconcile_ledger()`) === 0, "a member read every sale's totals");
  await as(owner);
  assert(await HOW_MANY(PNL, [owner]) === 1 && await HOW_MANY(TAX, [owner]) === 1, "the owner lost their own books");
  await as(await admin());
  assert(await HOW_MANY(PNL, [owner]) === 1 && await HOW_MANY(`select * from horsegpt.lane4_reconcile_ledger()`) >= 1, "an admin lost the view");
});

await check("nobody can add to a 1099 total from the app, theirs or anyone's; the wallet's start at zero still works", async () => {
  const [me, other] = [await member(), await member()];
  await as(me);
  for (const [who, cents] of [[other, 0], [other, 500000], [me, 500000], [me, -5], [me, null]]) {
    assert(/HG_FORBIDDEN/.test(await refusal(TRACK, [who, cents]) ?? ""), `${who === me ? "own" : "other"} total took ${cents}`);
  }
  await db.query(TRACK, [me, 0]);
  await asOwner();
  assert((await one(`${TRACK} as s`, [me, 200000])).s === "over", "the server can't count a payout");
});

await check("an inviter can only be the person who really invited you, and only you can say so", async () => {
  const [me, other, inviter] = [await member(), await member(), await member()];
  await asOwner();
  await db.query("set local session_replication_role = replica"); // the guard on this column isn't what's being tested
  await db.query(`update horsegpt.accounts set invited_by = $2 where user_id = $1`, [me, inviter]);
  await db.query("set local session_replication_role = origin");
  await as(me);
  assert(/only your own invite/.test(await refusal(BIND, [other, me]) ?? ""), "made themselves someone's inviter");
  assert(/only your own invite/.test(await refusal(BIND, [other, null]) ?? ""), "filled in someone else's place with no inviter");
  assert(/HG_FORBIDDEN/.test(await refusal(BIND, [me, other]) ?? ""), "picked their own inviter");
  await db.query(BIND, [me, inviter]);
});

await check("another member's payout stays held, even when it is ready to go", async () => {
  const [me, owner] = [await member(), await member()];
  const payout = randomUUID();
  await asOwner();
  await db.query(`insert into horsegpt.affiliate_gate2 (owner_id, agreement_version, agreement_signed_at, lockbox_tax, kyc_kyb, ofac_clear, admin_qualified, hold_until, stage)
    values ($1, 'v1', now(), true, true, true, true, now() - interval '1 day', 'held')`, [owner]);
  await db.query(`insert into horsegpt.payout_screens (payout_id, owner_id, ofac_status) values ($1, $2, 'clear')`, [payout, owner]);
  await as(me);
  const r = await one(`select horsegpt.lane4_gate2_ready($1) as ready, horsegpt.lane4_release_payout($1, $2) as out`, [owner, payout]);
  assert(r.ready === false && r.out === "held", JSON.stringify(r));
  await as(owner);
  assert((await one(`select horsegpt.lane4_gate2_ready($1) as ready`, [owner])).ready === true, "the owner isn't ready");
});

await check("a payout is released only to the member it was made for, and a sign-in that names nobody gets nothing", async () => {
  const [me, owner] = [await member(), await member()];
  const [mine, theirs] = [randomUUID(), randomUUID()];
  await asOwner();
  for (const [who, payout] of [[me, mine], [owner, theirs]]) {
    await db.query(`insert into horsegpt.affiliate_gate2 (owner_id, agreement_version, agreement_signed_at, lockbox_tax, kyc_kyb, ofac_clear, admin_qualified, hold_until, stage)
      values ($1, 'v1', now(), true, true, true, true, now() - interval '1 day', 'held')`, [who]);
    await db.query(`insert into horsegpt.payout_screens (payout_id, owner_id, ofac_status) values ($1, $2, 'clear')`, [payout, who]);
    for (const signer of [await member(), await member()]) {
      await asOwner();
      await db.query(`insert into horsegpt.payout_signatures (payout_id, signer_id) values ($1, $2)`, [payout, signer]);
    }
  }
  const release = async (payout) => (await one(`select horsegpt.lane4_release_payout($1, $2) as out`, [me, payout])).out;
  await as(me);
  assert(await release(theirs) === "held", "released on another member's payout");
  await as("");
  assert(await release(mine) === "held" && await HOW_MANY(PNL, [me]) === 0, "a sign-in with no member passed as the server");
  await as(me);
  assert(await release(mine) === "released", "their own payout stayed held");
  await asOwner();
  await db.query(`insert into horsegpt.payout_screens (payout_id, owner_id, ofac_status, created_at) values ($1, $2, 'hit', now() + interval '1 minute')`, [mine, owner]);
  await as(me);
  assert(await release(mine) === "held", "an older clear screen hid a newer hit");
});

await check("members can't run the helpers only the database uses", async () => {
  const other = await member();
  await as(await member());
  assert(/permission denied/.test(await refusal(`select horsegpt.lane4_require_idempotency('k', 'r', $1)`, [other]) ?? ""), "saved a key for another member");
  assert(/permission denied/.test(await refusal(`select * from horsegpt.lane4_coowner_splits($1, current_date)`, [other]) ?? ""), "read a horse's shares");
  assert(/permission denied/.test(await refusal(`select horsegpt.lane1_crm_contact_allowed($1, $1)`, [other]) ?? ""), "asked whether a member can be contacted");
  assert(/permission denied/.test(await refusal(`select horsegpt.lane4_share_verified_records($1, $2)`, [randomUUID(), other]) ?? ""), "shared a horse's records without owning it");
  await db.query(`select horsegpt.lane4_cash_transfer('send', 100, null, $1)`, [randomUUID()]);
});

await db.end();
console.log(`money callers: ${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
