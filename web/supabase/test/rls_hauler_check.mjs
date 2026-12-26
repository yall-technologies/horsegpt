// A member's federal hauling record (migration 20261224142000): only the server writes it, others see it only once proven.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_hauler_check.mjs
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


const WRITE = `insert into horsegpt.hauler_records (user_id, usdot_number, legal_name, company_active, for_hire, insured_cents, required_cents, proven)
  values ($1, '1234567', 'Sample Horse Transport', true, true, 100000000, 75000000, $2)`;
const seen = async (uid) => (await db.query(`select 1 from horsegpt.hauler_records where user_id = $1`, [uid])).rowCount;

await check("other members see a proven record, and only the hauler and staff see one that isn't", async () => {
  const [hauler, faker, other, staff] = [await member(), await member(), await member(), await admin()];
  await asOwner();
  await db.query(WRITE, [hauler, true]);
  await db.query(WRITE, [faker, false]);
  await as(other);
  assert(await seen(hauler) === 1 && await seen(faker) === 0, "wrong records shown to a member");
  await as(faker);
  assert(await seen(faker) === 1, "the hauler can't see their own");
  await as(staff);
  assert(await seen(faker) === 1, "staff can't see it");
  await asOwner();
  await db.query("set local role anon");
  assert(/permission denied/.test(await refusal(`select 1 from horsegpt.hauler_records`) ?? ""), "signed-out visitors can read it");
});

await check("nobody can write or prove their own record; they can take down only their own", async () => {
  const [hauler, other] = [await member(), await member()];
  await asOwner();
  await db.query(WRITE, [hauler, false]);
  await db.query(WRITE, [other, true]);
  await as(hauler);
  assert(/permission denied/.test(await refusal(`update horsegpt.hauler_records set proven = true`) ?? ""), "a member proved themselves");
  await db.query(`delete from horsegpt.hauler_records`);
  assert(/permission denied/.test(await refusal(WRITE, [hauler, true]) ?? ""), "a member wrote a record");
  await asOwner();
  assert(await seen(hauler) === 0 && await seen(other) === 1, "the wrong record was taken down");
});

await check("a blocked hauler's record is hidden, and the server can write and refresh one", async () => {
  const [hauler, other] = [await member(), await member()];
  await asOwner();
  await db.query("set local role service_role");
  await db.query(WRITE, [hauler, true]);
  await db.query(`update horsegpt.hauler_records set insured_cents = 0 where user_id = $1`, [hauler]);
  await as(other);
  await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [other, hauler]);
  assert(await seen(hauler) === 0, "a blocked hauler is shown");
  await asOwner();
  assert(/check constraint/.test(await refusal(`update horsegpt.hauler_records set usdot_number = '0x1' where user_id = $1`, [hauler]) ?? ""), "a bad number was kept");
});

await db.end();
console.log(`hauler check: ${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
