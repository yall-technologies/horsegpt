// Owners on the papers, the locked registry number and the two names: what the old StableBook box promised, held by the database.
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
const count = async (sql, p = []) => (await db.query(sql, p)).rowCount;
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
  try { await db.query(sql, params); await db.query("release savepoint s"); return null; }
  catch (e) { await db.query("rollback to savepoint s"); return e.message; }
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
async function horse(owner, visibility = "members") {
  await as(owner);
  return (await one(`insert into horsegpt.animals (name, visibility) values ('Sample Dusty Echo', $1) returning id`, [visibility])).id;
}
const record = `select horsegpt.stablebook_record_owner($1, $2, $3, 'papers')`;
const owners = async (id) => { await asOwner(); return (await db.query(`select owner_name, status, started_on::text as since, ended_on::text as until from horsegpt.stablebook_owner_history where animal_id = $1 order by started_on`, [id])).rows; };

await check("a new owner on the papers ends the one before, and never changes who has the horse", async () => {
  const me = await member(); const id = await horse(me);
  await db.query(record, [id, "Sample Ranch", "2020-01-05"]);
  await db.query(record, [id, "Sample Family", "2023-06-01"]);
  const rows = await owners(id);
  assert(rows.length === 2 && rows[0].status === "past" && rows[0].until === "2023-06-01", "the first owner wasn't ended");
  assert(rows[1].owner_name === "Sample Family" && rows[1].status === "current" && rows[1].until === null, "the newest owner isn't current");
  const h = await one(`select owner_id, current_owner from horsegpt.animals where id = $1`, [id]);
  assert(h.owner_id === me && h.current_owner === null, "the papers changed who has the horse");
});

await check("nobody else can add to the list or read it", async () => {
  const me = await member(); const id = await horse(me);
  await db.query(record, [id, "Sample Ranch", "2020-01-05"]);
  const other = await member(); await as(other);
  assert(/Only the owner/.test(await refusal(record, [id, "Someone", "2024-01-01"]) ?? ""), "a stranger added an owner");
  assert(await count(`select 1 from horsegpt.stablebook_owner_history where animal_id = $1`, [id]) === 0, "a stranger read the list");
});

await check("a checked registry number holds, and a new barn name leaves the registered name alone", async () => {
  const me = await member(); const id = await horse(me);
  await asOwner(); await db.query(`update horsegpt.animals set registry_ref = 'SAMPLE-1', registry_locked = true where id = $1`, [id]);
  await as(me);
  assert(/stays locked/.test(await refusal(`update horsegpt.animals set registry_ref = 'SAMPLE-2' where id = $1`, [id]) ?? ""), "a checked number was changed");
  await db.query(`update horsegpt.animals set barn_name = 'Echo' where id = $1`, [id]);
  await asOwner(); const h = await one(`select name, barn_name, registry_ref from horsegpt.animals where id = $1`, [id]);
  assert(h.name === "Sample Dusty Echo" && h.barn_name === "Echo" && h.registry_ref === "SAMPLE-1", "the names or the number moved");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);
