// Stopping one partner key: admins only, with a reason, logged; and the switch for all of them exists, on.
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

const why = "Partner app leaked its key";
async function key() {
  const owner = await member(); await asOwner();
  return (await one(`insert into horsegpt.public_api_keys (owner_user_id, key_hash, label) values ($1, $2, 'Sample partner') returning id`, [owner, randomUUID()])).id;
}
await check("an admin stops one key and lets it back in, each logged with the reason", async () => {
  const id = await key(); const other = await key(); const ad = await admin();
  await as(ad);
  await db.query(`select horsegpt.admin_set_partner_key($1, false, $2)`, [id, why]);
  await asOwner();
  assert(!(await one(`select enabled from horsegpt.public_api_keys where id = $1`, [id])).enabled, "key still works");
  assert((await one(`select enabled from horsegpt.public_api_keys where id = $1`, [other])).enabled, "another key stopped too");
  await as(ad);
  await db.query(`select horsegpt.admin_set_partner_key($1, true, $2)`, [id, why]);
  await asOwner();
  const log = (await db.query(`select action, actor, reason from horsegpt.audit_log where target_id = $1 order by action`, [id])).rows;
  assert(log.length === 2 && log.every((r) => r.actor === ad && r.reason === why), JSON.stringify(log));
});
await check("no reason, no key or no admin: refused, and the key keeps working", async () => {
  const id = await key(); const ad = await admin(); const m = await member();
  await as(ad);
  assert(/reason/.test(await refusal(`select horsegpt.admin_set_partner_key($1, false, ' ')`, [id])), "no reason was let through");
  assert(/HG_NOT_FOUND/.test(await refusal(`select horsegpt.admin_set_partner_key($1, false, $2)`, [randomUUID(), why])), "a missing key was accepted");
  await as(m);
  assert(/Only an admin/.test(await refusal(`select horsegpt.admin_set_partner_key($1, false, $2)`, [id, why])), "a member stopped a key");
  assert(await refusal(`update horsegpt.public_api_keys set enabled = true where id = $1`, [id]), "a member can write keys directly");
});
await check("the switch for every partner exists, starts on, and an admin can turn it off with a reason", async () => {
  const ad = await admin();
  await asOwner();
  assert((await one(`select enabled from horsegpt.feature_flags where key = 'partner_api_on'`)).enabled, "starts off");
  await as(ad);
  assert((await one(`select horsegpt.admin_set_flag('partner_api_on', false, $1) r`, [why])).r === "off", "did not turn off");
});
console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);
