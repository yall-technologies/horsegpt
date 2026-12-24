// Daily limits on the AI readers outside chat and on the public waitlist form (migration 20261224151000).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_ai_reader_limits.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const connect = async () => { const c = new pg.Client({ connectionString: url }); await c.connect(); return c; };
const db = await connect();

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
async function member() {
  await db.query("reset role");
  const id = randomUUID();
  const email = `${id}@example.test`;
  const { code } = await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true }]);
  return id;
}
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
const set = (key, value) => db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, JSON.stringify(value)]);
const use = async () => (await one("select horsegpt.ai_reader_use() u")).u;
async function denied(sql, params) {
  await db.query("savepoint s");
  const message = await db.query(sql, params).then(() => null, (e) => e.message);
  await db.query("rollback to savepoint s");
  return /permission denied/.test(message ?? "");
}

await check("a member gets the day's uses, then stops; another member has their own", async () => {
  await set("ai_reader_daily_limit", 3);
  const [a, b] = [await member(), await member()];
  await as("authenticated", a);
  const got = [];
  for (let i = 0; i < 5; i++) got.push(await use());
  assert(got.join() === "ok,ok,ok,day,day", got.join());
  await as("authenticated", b);
  assert(await use() === "ok", "one member's uses counted against another");
});

await check("a missing limit stops the AI, and nobody signed out gets in", async () => {
  const a = await member();
  await db.query(`delete from horsegpt.system_settings where key = 'ai_reader_daily_limit'`);
  await as("authenticated", a);
  assert(await use() === "busy", "ran with no limit");
  await as("authenticated", randomUUID());
  assert(await use() === "signed_out", "a stranger got in");
  await as("anon", null);
  assert(await denied("select horsegpt.ai_reader_use()"), "signed out could call it");
});

await check("one visitor's waitlist tries stop at the limit, and only the server can count them", async () => {
  await set("waitlist_daily_per_visitor", 2);
  const [visitor, other] = [randomUUID(), randomUUID()];
  await as("service_role", null);
  const got = [];
  for (const who of [visitor, visitor, visitor, other]) got.push((await one("select horsegpt.waitlist_try($1) t", [who])).t);
  assert(got.join() === "true,true,false,true", got.join());
  await as("anon", null);
  assert(await denied("select horsegpt.waitlist_try($1)", [visitor]), "a visitor could use up someone's tries");
});

// Real connections at the same instant: this one has to save, so it cleans up after itself.
const key = `test-${randomUUID()}`;
const racers = await Promise.all(Array.from({ length: 10 }, connect));
try {
  const tries = await Promise.all(racers.map((c) => c.query(`select horsegpt_lockbox.rate_ok('race_test', $1, 3, interval '1 day') ok`, [key])));
  const let_in = tries.filter((t) => t.rows[0].ok).length;
  assert(let_in === 3, `${let_in} of 10 got in at once`);
  passed++; console.log("ok   - ten tries at the same instant still let in only three");
} catch (e) { failures.push("race"); console.log("FAIL - ten tries at the same instant\n      ", e.message); }
finally {
  await Promise.all(racers.map((c) => c.end()));
  await db.query(`delete from horsegpt_lockbox.rate_hits where bucket = 'race_test'`);
}

await db.end();
console.log(`ai reader limits: ${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
