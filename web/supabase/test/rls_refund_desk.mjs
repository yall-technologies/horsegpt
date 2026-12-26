// The refund desk (20261226150000): staff see payments and give them back, once, inside their limit.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_refund_desk.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
let deskOn = true; // the refund switch starts off; most checks need it on
async function check(name, fn) {
  await db.query("begin");
  if (deskOn) await db.query(`update horsegpt.feature_flags set enabled = true where key = 'refund_desk'`);
  try { await fn(); passed++; console.log("ok   -", name); }
  catch (e) { failures.push(name); console.log("FAIL -", name, "\n      ", e.message); if (process.env.DEBUG) console.log(e.stack); }
  finally { await db.query("rollback"); }
}
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
async function asOwner() { await db.query("reset role"); await db.query(`select set_config('request.jwt.claims', '', true)`); }
async function asService() { await db.query("reset role"); await db.query(`select set_config('request.jwt.claims', '', true)`); await db.query("set local role service_role"); }
async function mustFail(sql, params, pattern) {
  await db.query("savepoint s");
  try { await db.query(sql, params); } catch (e) {
    await db.query("rollback to savepoint s");
    if (pattern && !pattern.test(e.message)) throw new Error(`failed for the wrong reason: ${e.message}`);
    return;
  }
  throw new Error(`expected failure but it worked: ${sql}`);
}
const assert = (c, m) => { if (!c) throw new Error(m); };
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
async function member(extra = {}) {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const code = (await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email])).code;
  const id = randomUUID();
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra }]);
  return id;
}

async function gift(cents = 2500) {
  const owner = await member(), giver = await member();
  await as("authenticated", owner);
  const page = (await one(`insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, 'farm', 'Sample Farm', $2) returning id`, [owner, "farm-" + randomUUID().slice(0, 8)])).id;
  const fund = (await one(`insert into horsegpt.fundraisers (profile_id, title, story, goal_cents) values ($1, 'Hay', 'Hay story', 100000) returning id`, [page])).id;
  await as("authenticated", giver);
  const id = (await one(`select horsegpt.donation_start($1, $2, true, null) id`, [fund, cents])).id;
  const session = "cs_test_" + randomUUID().replace(/-/g, "");
  await db.query(`select horsegpt.donation_set_session($1, $2)`, [id, session]);
  return { owner, giver, fund, id, session };
}
const pi = () => "pi_" + randomUUID().replace(/-/g, "");
const re = () => "re_" + randomUUID().replace(/-/g, "");
const start = `select * from horsegpt.admin_start_refund($1, $2, $3, $4)`;
const WHY = "The member asked for it back";
async function staff(limit = 1_000_000) {
  const id = await member();
  await asOwner();
  await db.query(`insert into horsegpt.admins (user_id, role, refund_limit_cents) values ($1, 'helper', $2)`, [id, limit]);
  return id;
}
async function paidGift(cents = 2500) {
  const g = await gift(cents);
  await asService();
  await db.query(`select horsegpt.svc_gift_paid($1, $2, $3, $4)`, [g.id, g.session, cents, g.intent = pi()]);
  return g;
}
const list = (uid) => rows(`select * from horsegpt.admin_member_payments($1)`, [uid]);

deskOn = false;
await check("the refund switch starts off, so no refund can start until it is turned on", async () => {
  const g = await paidGift(), a = await staff();
  await as("authenticated", a);
  assert((await list(g.giver))[0].can_refund === false, "no button");
  await mustFail(start, ["gift", g.id, 2500, WHY], /HG_REFUNDS_OFF/);
});
deskOn = true;
await check("members and visitors can't see payments or start a refund", async () => {
  const g = await paidGift();
  for (const [role, uid] of [["authenticated", g.giver], ["anon", null]]) {
    await as(role, uid);
    await mustFail(`select * from horsegpt.admin_member_payments($1)`, [g.giver], /Only an admin|permission denied/);
    await mustFail(start, ["gift", g.id, 2500, WHY], /Only an admin|permission denied/);
    await mustFail(`select horsegpt.svc_refund_answer($1, $2, 'succeeded')`, [g.id, re()], /permission denied/);
    await mustFail(`select * from horsegpt.member_payments($1)`, [g.giver], /permission denied/);
  }
});
await check("a gift goes back once: listed, started, answered, no longer counted, and the giver is told once", async () => {
  const g = await paidGift(), a = await staff();
  await as("authenticated", a);
  const before = (await list(g.giver))[0];
  assert(before.kind === "gift" && before.can_refund && before.left_cents === 2500, JSON.stringify(before));
  await mustFail(start, ["gift", g.id, 2400, WHY], /HG_FULL_ONLY/);
  await mustFail(start, ["gift", g.id, 2500, "x"], /HG_REASON_REQUIRED/);
  const job = await one(start, ["gift", g.id, 2500, WHY]);
  assert(job.payment_intent === g.intent && job.amount_cents === 2500, JSON.stringify(job));
  await mustFail(start, ["gift", g.id, 2500, WHY], /HG_NOT_REFUNDABLE/);
  const again = await one(`select * from horsegpt.admin_refund_again($1, $2)`, [job.refund_id, WHY]);
  assert(again.refund_id === job.refund_id && again.payment_intent === g.intent, "asking again is about the same refund");
  await asService();
  const ref = re();
  for (let i = 0; i < 2; i++) await db.query(`select horsegpt.svc_refund_answer($1, $2, 'succeeded')`, [job.refund_id, ref]);
  await db.query(`select horsegpt.svc_gift_paid($1, $2, $3, $4)`, [g.id, g.session, 2500, g.intent]);
  await as("authenticated", a);
  const after = (await list(g.giver))[0];
  assert(!after.can_refund && after.refund_status === "succeeded" && after.left_cents === 0, JSON.stringify(after));
  await mustFail(`select * from horsegpt.admin_refund_again($1, $2)`, [job.refund_id, WHY], /HG_NOT_REFUNDABLE/);
  await asOwner();
  assert((await one(`select refunded_at from horsegpt.fundraiser_donations where id = $1`, [g.id])).refunded_at !== null, "a late paid notice must not bring it back");
  assert((await one(`select count(*)::int n from horsegpt.notifications where user_id = $1 and kind = 'refund'`, [g.giver])).n === 1, "one note");
});
await check("a refund Stripe refused can be tried again", async () => {
  const g = await paidGift(), a = await staff();
  await as("authenticated", a);
  const job = await one(start, ["gift", g.id, 2500, WHY]);
  await asService();
  await db.query(`select horsegpt.svc_refund_answer($1, null, 'failed')`, [job.refund_id]);
  await as("authenticated", a);
  assert((await list(g.giver))[0].can_refund, "can try again");
  assert((await one(start, ["gift", g.id, 2500, WHY])).refund_id !== job.refund_id, "a new refund");
});
await check("with the switch off nothing new is refunded, and one already sent can still be checked", async () => {
  const g = await paidGift(), later = await paidGift(), a = await staff();
  await as("authenticated", a);
  const job = await one(start, ["gift", g.id, 2500, WHY]);
  await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = false where key = 'refund_desk'`);
  await as("authenticated", a);
  const [row] = await list(later.giver);
  assert(row.paid_cents === 2500 && !row.can_refund, "listed without the button");
  await mustFail(start, ["gift", later.id, 2500, WHY], /HG_REFUNDS_OFF/);
  assert((await one(`select * from horsegpt.admin_refund_again($1, $2)`, [job.refund_id, WHY])).refund_id === job.refund_id, "checked again");
});
await check("a helper can't go over their limit", async () => {
  const g = await paidGift(), a = await staff(2499);
  await as("authenticated", a);
  await mustFail(start, ["gift", g.id, 2500, WHY], /HG_OVER_LIMIT: your refund limit is 2499/);
});
await check("a plan bill goes back in parts, never more than was paid", async () => {
  const m = await member(), a = await staff();
  const inv = (await one(`insert into horsegpt.invoices (account_id, stripe_invoice_id, stripe_payment_intent_id, status, gross_cents, paid_at) values ($1, $2, $3, 'paid', 2000, now()) returning id`,
    [m, "in_" + randomUUID().replace(/-/g, ""), pi()])).id;
  await as("authenticated", a);
  await one(start, ["plan", inv, 1500, WHY]);
  await mustFail(start, ["plan", inv, 501, WHY], /HG_BAD_AMOUNT: between 1 and 500/);
  assert((await list(m))[0].left_cents === 500, "left");
});
await check("a refund made on Stripe's own screen takes the gift off the fundraiser", async () => {
  const g = await paidGift();
  await as("authenticated", g.giver);
  assert(Number((await one(`select raised_cents from horsegpt.fundraiser_progress(array[$1]::uuid[])`, [g.fund])).raised_cents) === 2500, "counts before the refund");
  await asService();
  assert((await one(`select horsegpt.svc_gift_refunded($1) ok`, [g.intent])).ok === true, "known gift");
  assert((await one(`select horsegpt.svc_gift_refunded('pi_unknown') ok`)).ok === false, "someone else's payment");
  await as("authenticated", g.giver);
  const sum = await one(`select raised_cents, donors from horsegpt.fundraiser_progress(array[$1]::uuid[])`, [g.fund]);
  assert(Number(sum.raised_cents) === 0 && sum.donors === 0, "still counted " + JSON.stringify(sum));
  assert((await rows(`select id from horsegpt.fundraiser_donors($1)`, [g.fund])).length === 0, "still listed as a giver");
  await asOwner();
  assert((await one(`select refunded_at from horsegpt.fundraiser_donations where id = $1`, [g.id])).refunded_at !== null, "status");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
if (failures.length) process.exit(1);
