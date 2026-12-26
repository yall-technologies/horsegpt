// Face ID before a payout: held in the database, one check per release, and only the server writes keys and checks.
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

const rule = (v) => db.query(`update horsegpt.system_settings set value = to_jsonb($1::text) where key = 'payout_face_id'`, [v]);
async function ready() {
  const id = await member(); await asOwner();
  await db.query(`insert into horsegpt.affiliate_gate2 (owner_id, agreement_version, agreement_signed_at, lockbox_tax, kyc_kyb, ofac_clear, admin_qualified) values ($1, 'v1', now(), true, true, true, true)`, [id]);
  await db.query(`insert into horsegpt.payout_screens (payout_id, owner_id, ofac_status) values ($1, $1, 'clear')`, [id]);
  const need = Number((await one(`select coalesce(horsegpt.commerce_rule_int('payout_dual_key_count'), 2) n`)).n);
  for (let i = 0; i < need; i++) { const signer = await member(); await asOwner(); await db.query(`insert into horsegpt.payout_signatures (payout_id, signer_id) values ($1, $2)`, [id, signer]); }
  return id;
}
const link = async (id) => { await asOwner(); await db.query(`insert into horsegpt.user_passkeys (user_id, credential_id, public_key_spki, algorithm, device_label) values ($1, $2, 'key', -7, 'iPhone')`, [id, randomUUID()]); };
const prove = async (id, ago = "0 seconds") => { await asOwner(); await db.query(`insert into horsegpt.passkey_challenges (user_id, purpose, challenge, proven_at) values ($1, 'prove', $2, now() - $3::interval)`, [id, randomUUID(), ago]); };
const release = async (id) => { await as(id); return refusal(`select horsegpt.lane4_release_payout($1, $1)`, [id]); };
const keep = async (id) => { await as(id); return (await one(`select horsegpt.lane4_release_payout($1, $1) r`, [id])).r; };

await check("with no linked device nothing changes; once linked, a release needs a fresh check, and each check opens one", async () => {
  const id = await ready();
  assert((await keep(id)) === "released", "blocked a member with no device");
  await link(id);
  assert(/HG_FACE_ID/.test(await release(id)), "released with no check");
  await prove(id);
  assert((await keep(id)) === "released", "a fresh check did not open it");
  assert(/HG_FACE_ID/.test(await release(id)), "one check opened two releases");
});
await check("an old check or someone else's doesn't count", async () => {
  const id = await ready(); const other = await member();
  await link(id); await prove(other); await prove(id, "6 minutes");
  assert(/HG_FACE_ID/.test(await release(id)), "old or borrowed check counted");
});
await check("a sale under an inviter who was paid before settles with no check, and leaves a waiting check alone", async () => {
  const inviter = await ready(); const buyer = await member();
  assert((await keep(inviter)) === "released", "setup: the first release");
  await asOwner();
  await db.query(`insert into horsegpt.affiliate_downline (member_identity_id, inviter_identity_id, node_kind) values ($1, $2, 'person')`, [buyer, inviter]);
  await link(inviter);
  const accrue = async () => { await asOwner(); return refusal(`select horsegpt.lane4_accrue_tiers($1, $2, 1000)`, [randomUUID(), buyer]); };
  for (const v of ["member_choice", "always"]) { await asOwner(); await rule(v); const said = await accrue(); assert(said === null, `${v}: ${said}`); }
  await prove(inviter);
  await asOwner(); await db.query(`select horsegpt.lane4_accrue_tiers($1, $2, 1000)`, [randomUUID(), buyer]);
  assert((await keep(inviter)) === "released", "the sale used up the inviter's check");
  assert(/HG_FACE_ID/.test(await release(inviter)), "a second release needed no check");
});
await check("the Admin setting: always asks everyone, never asks nobody, a typo asks", async () => {
  const id = await ready();
  for (const v of ["always", "alwyas"]) { await asOwner(); await rule(v); assert(/HG_FACE_ID/.test(await release(id)), `${v} let it through`); }
  await asOwner(); await rule("never"); await link(id);
  assert((await keep(id)) === "released", "never still asked");
});
await check("a member can see only their own devices and can't write a device, a check or use one up", async () => {
  const id = await member(); const other = await member();
  await link(id); await link(other);
  await as(id);
  assert((await db.query(`select 1 from horsegpt.user_passkeys`)).rowCount === 1, "sees another member's device");
  for (const sql of [
    `insert into horsegpt.user_passkeys (user_id, credential_id, public_key_spki, algorithm, device_label) values ('${id}', 'x', 'k', -7, 'Mine')`,
    `delete from horsegpt.user_passkeys`, `select * from horsegpt.passkey_challenges`,
    `insert into horsegpt.passkey_challenges (user_id, purpose, challenge, proven_at) values ('${id}', 'prove', 'x', now())`,
    `select horsegpt.passkey_proof_use('${id}')`,
  ]) assert(/permission denied/.test(await refusal(sql)), `allowed: ${sql}`);
});
console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);
