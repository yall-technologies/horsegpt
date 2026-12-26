// Payment notices (20261226140000): gifts are counted by the server only, failed notices are kept, shown and sent again.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_payment_notices.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
async function check(name, fn) {
  await db.query("begin");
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

const evt = () => "evt_" + randomUUID().replace(/-/g, "");
async function gift(cents = 2500) {
  const owner = await member(), giver = await member();
  await as("authenticated", owner);
  const page = (await one(`insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, 'farm', 'Sample Farm', $2) returning id`, [owner, "farm-" + randomUUID().slice(0, 8)])).id;
  const fund = (await one(`insert into horsegpt.fundraisers (profile_id, title, story, goal_cents) values ($1, 'Hay', 'Hay story', 100000) returning id`, [page])).id;
  await as("authenticated", giver);
  const id = (await one(`select horsegpt.donation_start($1, $2, true, null) id`, [fund, cents])).id;
  const session = "cs_test_" + randomUUID().replace(/-/g, "");
  await db.query(`select horsegpt.donation_set_session($1, $2)`, [id, session]);
  return { owner, giver, id, session };
}
const confirm = `select horsegpt.svc_gift_paid($1, $2, $3)`;

await check("only the server can mark a gift paid, never the giver or a visitor", async () => {
  const g = await gift();
  for (const [role, uid] of [["authenticated", g.giver], ["authenticated", g.owner], ["anon", null]]) {
    await as(role, uid);
    await mustFail(confirm, [g.id, g.session, 2500], /permission denied/);
    await mustFail(`select horsegpt.donation_confirm($1, $2)`, [g.id, g.session], /permission denied/);
  }
});
await check("the server counts a gift once, and refuses a wrong amount, a wrong checkout and a gift that isn't there", async () => {
  const g = await gift();
  await asService();
  await mustFail(confirm, [g.id, g.session, 2499], /HG_WRONG_AMOUNT/);
  await mustFail(confirm, [g.id, "cs_test_other", 2500], /HG_WRONG_SESSION/);
  await mustFail(confirm, [randomUUID(), g.session, 2500], /HG_NOT_FOUND/);
  await db.query(confirm, [g.id, g.session, 2500]);
  await db.query(confirm, [g.id, g.session, 2500]);
  await asOwner();
  const n = await one(`select count(*)::int n from horsegpt.notifications where user_id = $1 and kind = 'donation'`, [g.owner]);
  assert(n.n === 1, `the page owner was told ${n.n} times`);
});
await check("a failed notice is kept with its reason, counted on each try, shown to admins only, and leaves the list once settled", async () => {
  const id = evt(), admin = await member(), other = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [admin]);
  const event = { id, type: "checkout.session.completed", created: 1766600000, data: { object: {} } };
  await asService();
  await db.query(`select horsegpt.svc_notice_failed($1, 'first')`, [event]);
  await db.query(`select horsegpt.svc_notice_failed($1, 'second')`, [event]);
  await as("authenticated", other);
  await mustFail(`select * from horsegpt.admin_failed_notices()`, [], /Only an admin/);
  await as("authenticated", admin);
  const list = async () => (await rows(`select problem, tries from horsegpt.admin_failed_notices() where event_id = $1`, [id]));
  assert(JSON.stringify(await list()) === JSON.stringify([{ problem: "second", tries: 2 }]), "list " + JSON.stringify(await list()));
  await db.query(`select horsegpt.admin_log_notice_resend($1, 'gift_paid', 'Trying it again for the member')`, [id]);
  await asService();
  await db.query(`select horsegpt.svc_notice_settled($1, 'gift_paid')`, [id]);
  await db.query(`select horsegpt.svc_notice_failed($1, 'late')`, [event]);
  await as("authenticated", admin);
  assert((await list()).length === 0, "still listed after it was settled");
});
await check("a retried notice stays failed until it works, and a replayed job goes back in line", async () => {
  const admin = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [admin]);
  const hook = (await one(`insert into horsegpt.webhook_events (provider, event_id, payload_hash, status, attempts) values ('stripe', $1, 'x', 'dead', 8) returning id`, [evt()])).id;
  const job = (await one(`select horsegpt.lane4_enqueue_outbox('refund', $1, '{}'::jsonb) r`, [randomUUID()])) && (await one(`select id from horsegpt.lane4_outbox order by created_at desc limit 1`)).id;
  await db.query(`select horsegpt.lane4_outbox_result($1, false, 'down')`, [job]);
  const dlq = (await one(`select dlq_uuid from core.event_dlq where payload ->> 'outbox_id' = $1`, [job])).dlq_uuid;
  await as("authenticated", admin);
  await db.query(`select horsegpt.studio_retry_webhook($1, 'Trying it again now')`, [hook]);
  await db.query(`select horsegpt.graph_replay_dlq($1, 'Trying it again now')`, [dlq]);
  await asOwner();
  assert((await one(`select status from horsegpt.webhook_events where id = $1`, [hook])).status === "failed", "retry");
  assert((await one(`select status from horsegpt.lane4_outbox where id = $1`, [job])).status === "pending", "job");
});
await check("the server can save, find and forget a payment key; members can't", async () => {
  const m = await member(), key = randomUUID();
  await asService();
  await db.query(`insert into horsegpt.idempotency_keys (key, route, status) values ($1, '/pay', 'started')`, [key]);
  await mustFail(`insert into horsegpt.idempotency_keys (key, route, status) values ($1, '/pay', 'started')`, [key], /duplicate key/);
  await db.query(`delete from horsegpt.idempotency_keys where key = $1`, [key]);
  await as("authenticated", m);
  await mustFail(`insert into horsegpt.idempotency_keys (key, route, status) values ($1, '/pay', 'started')`, [key], /permission denied/);
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
if (failures.length) process.exit(1);
