// Own AI key (BYOK, migration 20261219040000_horsegpt_byok_keys.sql): owner reads has_key/last4 only, the sealed key is
// service-role only, no other member sees or writes a row, writes only through byok_save / byok_delete.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_byok.mjs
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

const CAPS = { supports_tools: true, supports_vision: false, supports_json: true, max_context: 200000 };
const save = (last4) => db.query(`select horsegpt.byok_save('anthropic', '', 'model-x', $1, 'v1.aaaaaaaaaaaaaaaa.bbbb.cccc', $2)`, [CAPS, last4]);

await check("owner saves and reads has_key + last4, never the sealed key", async () => {
  const a = await member();
  await as("authenticated", a); await save("1234");
  const r = await one(`select last4, model from horsegpt.ai_own_keys`);
  assert(r?.last4 === "1234" && r.model === "model-x", "own row not readable");
  await mustFail(`select sealed_key from horsegpt.ai_own_keys`, [], /permission denied/);
});

await check("another member sees nothing and cannot write directly", async () => {
  const a = await member(); const b = await member();
  await as("authenticated", a); await save("1234");
  await as("authenticated", b);
  assert((await rows(`select user_id from horsegpt.ai_own_keys`)).length === 0, "other member saw a key row");
  await mustFail(`insert into horsegpt.ai_own_keys (user_id, kind, model, caps, sealed_key, last4) values ($1, 'gemini', 'm', '{}', 'v1.aaaaaaaaaaaaaaaaaaaa', '9999')`, [b], /permission denied/);
  await db.query(`select horsegpt.byok_delete()`);
  await asOwner();
  assert(Number((await one(`select count(*) n from horsegpt.ai_own_keys where user_id = $1`, [a])).n) === 1, "b deleted a's key");
});

await check("signed out cannot save; service role can read the sealed key", async () => {
  const a = await member();
  await as("anon", null);
  await mustFail(`select horsegpt.byok_save('anthropic', '', 'm', '{}', 'v1.aaaaaaaaaaaaaaaa.b.c', '1234')`, [], /permission denied/);
  await as("authenticated", a); await save("5678");
  await asService();
  assert((await one(`select sealed_key from horsegpt.ai_own_keys where user_id = $1`, [a]))?.sealed_key, "service could not read");
});

await check("save twice keeps one row (newest wins); delete removes it", async () => {
  const a = await member();
  await as("authenticated", a); await save("1111"); await save("2222");
  assert((await rows(`select last4 from horsegpt.ai_own_keys`)).map((x) => x.last4).join() === "2222", "not replaced");
  await db.query(`select horsegpt.byok_delete()`);
  assert((await rows(`select 1 from horsegpt.ai_own_keys`)).length === 0, "not deleted");
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
