// Card ticket sales (migration 20261217260000_horsegpt_event_ticket_orders.sql): server-only writes keyed on the Checkout
// session (repeats change nothing), buyer reads own, event owner/secretary reads the event's sales, strangers nothing, refunds stick.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_ticket_orders.mjs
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

async function setup() {
  const [P, B, S, X] = [await member(), await member(), await member(), await member()];
  await asOwner();
  await db.query(`insert into horsegpt.producer_applications (user_id, org_name, status) values ($1, 'Sample Productions', 'approved')`, [P]);
  await as("authenticated", P);
  const ev = (await one(`insert into horsegpt.events (name, slug, starts_on, status) values ('Ticket Test Show', $1, current_date + 3, 'published') returning id`,
    ["tix-" + randomUUID().slice(0, 8)])).id;
  await asOwner();
  await db.query(`insert into horsegpt.event_staff (event_id, user_id, role) values ($1, $2, 'secretary')`, [ev, S]);
  const tk = (await one(`insert into horsegpt.event_ticket_types (event_id, name, price_cents, sale) values ($1, 'Adult day pass', 1500, 'stripe') returning id`, [ev])).id;
  return { P, B, S, X, ev, tk };
}
const rec = (sess, s, qty = 2) => db.query(`select * from horsegpt.record_ticket_order($1, $2, $3, $4, $5, $6, 'usd', 'pi_' || $1, 'meta name', true)`,
  [sess, s.tk, s.ev, s.B, qty, qty * 1500]);

await check("server records a sale once per Checkout session; repeats change nothing", async () => {
  const s = await setup();
  await asService();
  const a = (await rec("cs_test_one", s)).rows[0];
  const b = (await rec("cs_test_one", s)).rows[0];
  assert(a.inserted === true && b.inserted === false && a.order_id === b.order_id, "second call must be a duplicate");
  await asOwner();
  const r = await one(`select count(*)::int n, max(ticket_name) name from horsegpt.event_ticket_orders where event_id = $1`, [s.ev]);
  assert(r.n === 1 && r.name === "Adult day pass", "one row, name taken from the ticket");
});

await check("buyer sees own; owner and secretary see the event's sales; stranger sees nothing", async () => {
  const s = await setup();
  await asService(); await rec("cs_test_two", s);
  for (const [who, n] of [[s.B, 1], [s.P, 1], [s.S, 1], [s.X, 0]]) {
    await as("authenticated", who);
    const c = (await one(`select count(*)::int n from horsegpt.event_ticket_orders`)).n;
    assert(c === n, `expected ${n} rows, got ${c}`);
  }
  await as("anon", null);
  await mustFail(`select 1 from horsegpt.event_ticket_orders`, [], /permission denied/);
});

await check("members can't write orders or call the server functions", async () => {
  const s = await setup();
  await as("authenticated", s.B);
  await mustFail(`insert into horsegpt.event_ticket_orders (event_id, ticket_name, buyer_id, qty, amount_cents, stripe_session_id) values ($1, 'x', $2, 1, 0, 'cs_test_free')`, [s.ev, s.B], /permission denied/);
  await mustFail(`select * from horsegpt.record_ticket_order('cs_test_x', $1, $2, $3, 1, 0, 'usd', null, 'x', true)`, [s.tk, s.ev, s.B], /permission denied/);
  await mustFail(`select horsegpt.refund_ticket_order('pi_x')`, [], /permission denied/);
});

await check("a ticket can't be recorded against another event; refunds stick through repeats", async () => {
  const s = await setup();
  const other = await setup();
  await asService();
  await mustFail(`select * from horsegpt.record_ticket_order('cs_test_bad', $1, $2, $3, 1, 1500, 'usd', null, 'x', true)`, [s.tk, other.ev, s.B], /is not on event/);
  await rec("cs_test_ref", s);
  const n = (await one(`select horsegpt.refund_ticket_order('pi_cs_test_ref') n`)).n;
  assert(n === 1, "one row refunded");
  await rec("cs_test_ref", s);
  const st = (await one(`select status from horsegpt.event_ticket_orders where stripe_session_id = 'cs_test_ref'`)).status;
  assert(st === "refunded", "a repeat must not undo the refund");
  assert((await one(`select horsegpt.refund_ticket_order('pi_unknown') n`)).n === 0, "unknown payment is not a ticket");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
if (failures.length) process.exit(1);
