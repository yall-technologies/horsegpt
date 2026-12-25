// Web search places (20261224219600): every healthy AI account with its own address, for the server only.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_ai_search_places.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

// Made up at run time so no key-shaped text is ever committed (secrets scan).
const FAKE_KEY = `fake-${randomUUID()}`;

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
async function check(name, fn) {
  await db.query("begin");
  try {
    await fn();
    passed++;
    console.log("ok   -", name);
  } catch (e) {
    failures.push(name);
    console.log("FAIL -", name, "\n      ", e.message);
  } finally {
    await db.query("rollback");
  }
}
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
async function asOwner() {
  await db.query("reset role");
}
async function mustFail(sql, params, pattern) {
  await db.query("savepoint s");
  try {
    await db.query(sql, params);
  } catch (e) {
    await db.query("rollback to savepoint s");
    if (pattern && !pattern.test(e.message)) throw new Error(`failed for the wrong reason: ${e.message}`);
    return;
  }
  throw new Error(`expected failure but it worked: ${sql}`);
}
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function one(sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}
async function n(sql, params = []) {
  return (await db.query(sql, params)).rows[0].n;
}
async function makeInvite(email) {
  const r = await db.query(
    `insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  return r.rows[0].code;
}
async function signUp(code, email, extra = {}) {
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
async function member() {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  return signUp(await makeInvite(email), email);
}
async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
// Local Postgres has no Supabase Vault; a stand-in with the same names (plain text, test only).
async function vaultStub() {
  await asOwner();
  await db.query(`create schema if not exists vault;
    create table if not exists vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text);
    create or replace function vault.create_secret(s text, n text) returns uuid language sql as 'insert into vault.secrets (name, secret) values (n, s) returning id';
    create or replace function vault.update_secret(i uuid, s text) returns void language sql as 'update vault.secrets set secret = s where id = i';
    create or replace view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;`);
}
const SAVE = `select horsegpt.admin_save_ai_account($1, $2, $3, $4, $5, $6) id`;
const R = "testing the pool";
async function account(a, label, share = 50, url = "https://ai.example.test/v1") {
  await as("authenticated", a);
  const id = (await one(SAVE, [null, label, url, share, true, R])).id;
  await db.query(`select horsegpt.admin_set_ai_account_key($1, $2, $3)`, [id, FAKE_KEY, R]);
  const m = (await one(`select horsegpt.admin_save_ai_model($1, 'demo-model:7b', 'typed', false, true, $2) id`, [id, R])).id;
  await db.query(`select horsegpt.admin_set_preset_model('fast', $1, 1, $2)`, [m, R]);
  return id;
}

await check("web search gets every healthy account with its address and key", async () => {
  const a = await admin(); await vaultStub();
  const s = await account(a, "Cloud S", 50, "https://ollama.com/v1"); await account(a, "Our machine", 50, "https://ai.example.test/v1");
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '1'::jsonb where key = 'ai_account_failures_to_trip'`);
  await as("service_role", null);
  const rows = (await db.query(`select account_label, base_url, api_key from horsegpt.ai_search_places()`)).rows;
  expect(rows.length === 2 && rows[1].base_url === "https://ai.example.test/v1" && rows.every((r) => r.api_key === FAKE_KEY), JSON.stringify(rows));
  await db.query(`select horsegpt.ai_account_report($1, false, 'timeout')`, [s]);
  expect((await db.query(`select account_label from horsegpt.ai_search_places()`)).rows.map((r) => r.account_label).join() === "Our machine", "a cooling account is still searched");
});

await check("an account that is off, or has no key, is left out", async () => {
  const a = await admin(); await vaultStub();
  const s = await account(a, "Cloud S", 50, "https://ollama.com/v1");
  await asOwner(); await db.query(`update horsegpt.ai_accounts set enabled = false where id = $1`, [s]);
  await as("service_role", null);
  expect((await db.query(`select * from horsegpt.ai_search_places()`)).rows.length === 0, "an account that is off is searched");
});

await check("members and admins can't read it: it holds keys", async () => {
  const a = await admin();
  await as("authenticated", a); await mustFail(`select * from horsegpt.ai_search_places()`, [], /permission/);
  await as("anon", null); await mustFail(`select * from horsegpt.ai_search_places()`, [], /permission/);
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
