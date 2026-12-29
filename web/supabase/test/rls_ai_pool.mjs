// Admin AI accounts pool (change file 20261219042400): who can read and change accounts, models and presets, the
// write-only key, the healthy-candidate list and the circuit breaker. Each check is rolled back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_ai_pool.mjs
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

await check("members read preset names only; accounts and models are hidden", async () => {
  const a = await admin(); const u = await member(); await vaultStub();
  await account(a, "Pool A");
  await as("authenticated", u);
  expect((await n(`select count(*)::int n from horsegpt.ai_presets`)) === 5, "member sees 5 presets");
  expect((await n(`select count(*)::int n from horsegpt.ai_accounts`)) === 0, "member saw accounts");
  expect((await n(`select count(*)::int n from horsegpt.ai_models`)) === 0, "member saw models");
  await mustFail(`select horsegpt.admin_save_ai_account(null, 'X1', 'https://x.example.test', 10, true, 'a reason')`, [], /admin/);
  await mustFail(`select * from horsegpt.ai_pool('fast')`, [], /permission/);
  await mustFail(`select horsegpt.ai_account_secret(gen_random_uuid())`, [], /permission/);
  await mustFail(`select * from horsegpt.ai_search_accounts()`, [], /permission/);
  await as("anon", null);
  await mustFail(`select slug from horsegpt.ai_presets`, [], /permission/);
});

await check("account addresses must be https; a reason is needed", async () => {
  const a = await admin(); await as("authenticated", a);
  await mustFail(SAVE, [null, "Plain", "http://ai.example.test", 10, true, R], /check constraint/);
  await mustFail(SAVE, [null, "Creds", "https://u:p@ai.example.test", 10, true, R], /check constraint/);
  await mustFail(SAVE, [null, "Short", "https://ai.example.test", 10, true, "no"], /HG_NEED_REASON/);
  await mustFail(SAVE, [null, "Share", "https://ai.example.test", 101, true, R], /check constraint/);
});

await check("key is write-only: admins never read it, the log never holds it", async () => {
  const a = await admin(); await vaultStub(); const id = await account(a, "Pool K");
  await as("authenticated", a);
  const row = await one(`select * from horsegpt.ai_accounts where id = $1`, [id]);
  expect(row.has_key === true && !JSON.stringify(row).includes(FAKE_KEY), "key leaked in row");
  await asOwner();
  expect((await n(`select count(*)::int n from horsegpt.audit_log where strpos(after::text, $1) > 0`, [FAKE_KEY])) === 0, "key in audit log");
});

await check("changing the address forgets the stored key; keeping it keeps the key", async () => {
  const a = await admin(); await vaultStub(); const id = await account(a, "Pool U", 50, "https://one.example.test/v1");
  const secrets = `select count(*)::int n from vault.secrets where name = 'horsegpt_ai_account_' || $1::text`;
  await as("authenticated", a);
  await db.query(SAVE, [id, "Pool U", "https://one.example.test/v1", 70, true, R]);
  expect((await one(`select has_key from horsegpt.ai_accounts where id = $1`, [id])).has_key === true, "same address lost its key");
  await asOwner();
  expect((await n(secrets, [id])) === 1, "same address lost its vault secret");
  await as("authenticated", a);
  await db.query(SAVE, [id, "Pool U", "https://two.example.test/v1", 70, true, R]);
  expect((await one(`select has_key from horsegpt.ai_accounts where id = $1`, [id])).has_key === false, "new address kept has_key");
  await asOwner();
  expect((await n(secrets, [id])) === 0, "new address kept the old vault secret");
  expect((await n(`select count(*)::int n from horsegpt.ai_pool('fast') where account_id = $1`, [id])) === 0, "account without a key still served traffic");
  await as("authenticated", a);
  await db.query(`select horsegpt.admin_set_ai_account_key($1, $2, $3)`, [id, FAKE_KEY, R]);
  expect((await one(`select has_key from horsegpt.ai_accounts where id = $1`, [id])).has_key === true, "a new key was not accepted after the change");
});

await check("pool lists healthy accounts; breaker trips after the set failures and skips the account", async () => {
  const a = await admin(); await vaultStub();
  const x = await account(a, "Pool X", 60); await account(a, "Pool Y", 40);
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '2'::jsonb where key = 'ai_account_failures_to_trip'`);
  await as("service_role", null);
  expect((await db.query(`select * from horsegpt.ai_pool('fast')`)).rows.length === 2, "two healthy");
  await db.query(`select horsegpt.ai_account_report($1, false, 'timeout')`, [x]);
  expect((await db.query(`select * from horsegpt.ai_pool('fast')`)).rows.length === 2, "tripped too early");
  await db.query(`select horsegpt.ai_account_report($1, false, 'timeout')`, [x]);
  const left = (await db.query(`select account_label, api_key from horsegpt.ai_pool('fast')`)).rows;
  expect(left.length === 1 && left[0].account_label === "Pool Y" && left[0].api_key === FAKE_KEY, "breaker did not skip X");
  await asOwner();
  await db.query(`update horsegpt.ai_accounts set cooldown_until = now() - interval '1 second' where id = $1`, [x]);
  await as("service_role", null);
  expect((await db.query(`select * from horsegpt.ai_pool('fast')`)).rows.length === 2, "X back after cool-down");
});

await check("success resets the failure count; off accounts and presets drop out", async () => {
  const a = await admin(); await vaultStub(); const x = await account(a, "Pool Z");
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '3'::jsonb where key = 'ai_account_failures_to_trip'`);
  await as("service_role", null);
  await db.query(`select horsegpt.ai_account_report($1, false, 'x')`, [x]);
  await db.query(`select horsegpt.ai_account_report($1, true)`, [x]);
  expect((await one(`select failures from horsegpt.ai_accounts where id = $1`, [x])).failures === 0, "not reset");
  await as("authenticated", a);
  await db.query(`select horsegpt.admin_save_ai_preset('fast', 'HorseGPT Fast', '', false, 10, $1)`, [R]);
  await as("service_role", null);
  expect((await db.query(`select * from horsegpt.ai_pool('fast')`)).rows.length === 0, "off preset still served");
});

await check("web search reads healthy ollama.com accounts and their keys only", async () => {
  const a = await admin(); await vaultStub();
  const s = await account(a, "Search S", 50, "https://ollama.com"); await account(a, "Other O", 50);
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '1'::jsonb where key = 'ai_account_failures_to_trip'`);
  await as("service_role", null);
  const rows = (await db.query(`select account_label, api_key from horsegpt.ai_search_accounts()`)).rows;
  expect(rows.length === 1 && rows[0].account_label === "Search S" && rows[0].api_key === FAKE_KEY, "wrong search accounts");
  await db.query(`select horsegpt.ai_account_report($1, false, 'timeout')`, [s]);
  expect((await db.query(`select * from horsegpt.ai_search_accounts()`)).rows.length === 0, "cooling account still searched");
});

await check("a model's own wait is saved, logged, bounded and handed to the server; blank means the usual wait", async () => {
  const a = await admin(); await vaultStub(); const id = await account(a, "Pool W");
  const m = (await one(`select id from horsegpt.ai_models where account_id = $1`, [id])).id;
  const SET = `select horsegpt.admin_set_preset_model_wait('fast', $1, 2, $2, $3)`;
  await as("authenticated", a);
  await db.query(SET, [m, R, 4000]);
  await mustFail(SET, [m, R, 100], /check constraint/);
  await mustFail(SET, [m, R, 200000], /check constraint/);
  await as("service_role", null);
  const row = async () => one(`select priority, timeout_ms from horsegpt.ai_pool_waits('fast') where account_id = $1`, [id]);
  expect((await row()).timeout_ms === 4000 && (await row()).priority === 2, "wait not handed over");
  await asOwner();
  expect((await n(`select count(*)::int n from horsegpt.audit_log where actor = $1 and action = 'ai_preset.model' and after ->> 'timeout_ms' = '4000'`, [a])) === 1, "wait not logged");
  await as("authenticated", a);
  // The older function, which the code before this one calls: still there, and it leaves a saved wait alone.
  await db.query(`select horsegpt.admin_set_preset_model(p_preset => 'fast', p_model => $1, p_priority => 1, p_reason => $2)`, [m, R]);
  await as("service_role", null);
  expect((await row()).timeout_ms === 4000 && (await row()).priority === 1, "the older function lost the wait");
  const older = (await db.query(`select * from horsegpt.ai_pool('fast') where account_id = $1`, [id])).rows[0];
  const { timeout_ms: wait, ...rest } = await one(`select * from horsegpt.ai_pool_waits('fast') where account_id = $1`, [id]);
  expect(wait === 4000 && JSON.stringify(older) === JSON.stringify(rest), "the two pools disagree");
  await as("authenticated", a);
  await mustFail(`select * from horsegpt.ai_pool_waits('fast')`, [], /permission/);
  await db.query(SET, [m, R, null]);
  await as("service_role", null);
  expect((await row()).timeout_ms === null, "blank is not the usual wait");
  await as("authenticated", await member());
  await mustFail(SET, [m, R, 4000], /admin/);
});

await check("the longest account name and model id Admin can save also fit where an answer is recorded", async () => {
  await asOwner();
  const provider = "Barn AI (backup key) ".padEnd(60, "x"), model = "org/model:".padEnd(120, "x");
  await db.query(`insert into horsegpt.ai_usage (provider, provider_label, model, outcome) values (left($1, 30), $1, $2, 'backup')`, [provider, model]);
  await mustFail(`insert into horsegpt.ai_usage (provider_label) values ($1)`, [provider + "x"], /ai_usage_provider_label_check/);
});

await check("cool-down and trip count are bounded admin settings", async () => {
  const a = await admin(); await as("authenticated", a);
  await mustFail(`select horsegpt.admin_set_setting('ai_account_cooldown_seconds', '1'::jsonb, 'too short test')`, [], /./);
  await mustFail(`select horsegpt.admin_set_setting('ai_account_failures_to_trip', '50'::jsonb, 'too many test')`, [], /./);
});

await check("admin AI chats: an admin lists and opens a member's chat and it is logged; members, anon and the service key can't", async () => {
  const boss = await admin(); const a = await member();
  await as("authenticated", a);
  const c = (await one(`select horsegpt.chat_new('Test chat') id`)).id;
  await db.query(`select horsegpt.chat_add_message($1, 'user', 'Who sired Sample High Blaze?')`, [c]);
  await mustFail(`select * from horsegpt.admin_ai_chats()`, [], /Not allowed/);
  await mustFail(`select * from horsegpt.admin_ai_chat_open($1)`, [c], /Not allowed/);
  for (const role of ["anon", "service_role"]) {
    await as(role, null);
    await mustFail(`select * from horsegpt.admin_ai_chats()`, [], /permission denied/);
    await mustFail(`select * from horsegpt.admin_ai_chat_open($1)`, [c], /permission denied/);
  }
  await asOwner();
  await db.query(`insert into horsegpt.ai_usage (user_id, conversation_id, model, outcome) values ($1, $2, 'sample-model', 'failed')`, [a, c]);
  await as("authenticated", boss);
  const row = (await db.query(`select * from horsegpt.admin_ai_chats(true, 100)`)).rows.find((r) => r.id === c);
  expect(row?.failed_calls === 1 && row.last_model === "sample-model", "failed chat not listed");
  expect((await db.query(`select * from horsegpt.admin_ai_chat_open($1)`, [c])).rowCount === 1, "message not returned");
  expect((await db.query(`select * from horsegpt.admin_ai_chat_open(gen_random_uuid())`)).rowCount === 0, "unknown chat returned rows");
  await asOwner();
  expect((await n(`select count(*)::int n from horsegpt.audit_log where actor = $1 and action = 'ai_chat.open'`, [boss])) === 1, "opening not logged once");
});

await check("AI tools: an admin changes what loads a tool and it is logged; members and anon can't", async () => {
  const save = "select horsegpt.ai_save_tool($1, $2, $3, $4, $5, $6)";
  const args = ["add_reminder", true, ["add_reminder"], ["nudge"], ["/reminders"], R];
  const [a, boss] = [await member(), await admin()];
  await as("authenticated", a);
  await mustFail(save, args, /Only an admin/);
  await as("anon");
  await mustFail(save, args, /permission denied/);
  await as("authenticated", boss);
  await mustFail(save, ["no_such_tool", ...args.slice(1)], /No such AI tool/);
  await mustFail(save, [...args.slice(0, -1), null], /HG_REASON/);
  await db.query(save, args);
  const row = (await db.query(`select always_on, ai_tools, words, pages from horsegpt.ai_tool_registry where tool_key = 'add_reminder'`)).rows[0];
  expect(row.always_on && row.words.join() === "nudge" && row.ai_tools.join() === "add_reminder", "the change was not saved");
  await asOwner();
  expect((await n(`select count(*)::int n from horsegpt.audit_log where actor = $1 and action = 'ai.tool'`, [boss])) === 1, "change not logged once");
});

// Needs several real connections at once, so this one saves its member and removes it after.
await check("questions sent at the same instant can't get past the daily limit", async () => {
  await db.query("rollback");
  const id = await member();
  const line = async () => {
    const c = new pg.Client({ connectionString: url });
    await c.connect();
    await c.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: id, role: "authenticated" })]);
    await c.query("set role authenticated");
    return c;
  };
  const lines = await Promise.all(Array.from({ length: 10 }, line));
  try {
    const { rows: [chat] } = await lines[0].query("select horsegpt.chat_new('Sample') id");
    const cap = await n("select horsegpt.plan_daily_cap('free')::int n");
    const sent = await Promise.allSettled(lines.map((c) => c.query("select horsegpt.chat_add_message($1, 'user', 'Sample question')", [chat.id])));
    const saved = sent.filter((r) => r.status === "fulfilled").length;
    expect(cap < lines.length && saved === cap, `${saved} saved, the limit is ${cap}`);
    expect(sent.every((r) => r.status === "fulfilled" || /HG_CHAT_LIMIT/.test(r.reason.message)), "refused for another reason");
  } finally {
    await Promise.all(lines.map((c) => c.end()));
    await db.query("delete from auth.users where id = $1", [id]);
  }
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
