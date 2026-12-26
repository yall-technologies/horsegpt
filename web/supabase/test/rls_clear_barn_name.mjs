// Emptying the barn name keeps it empty, the old name stays in the horse's history, and a verified registry number is still locked.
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

await check("an owner can empty the barn name, and the history keeps the old one", async () => {
  const me = await member();
  await as(me);
  const { id } = await one(`insert into horsegpt.animals (name, barn_name) values ('Sample Dusty Echo', 'Dusty') returning id`);
  const now = await one(`update horsegpt.animals set barn_name = null where id = $1 returning barn_name`, [id]);
  assert(now.barn_name === null, `barn name is still ${now.barn_name}`);
  const kept = await one(`select old_value from horsegpt.horse_revisions where animal_id = $1 and field = 'barn_name'`, [id]);
  assert(kept?.old_value === "Dusty", "the old barn name is not in the history");
});

await check("a verified registry number still can't be changed", async () => {
  const me = await member();
  const { id } = await one(`insert into horsegpt.animals (owner_id, name, registry_ref, registry_locked) values ($1, 'Sample Dusty Echo', 'R-1', true) returning id`, [me]);
  await as(me);
  const said = await refusal(`update horsegpt.animals set registry_ref = 'R-2' where id = $1`, [id]);
  assert(said?.includes("stays locked"), `it was ${said ?? "accepted"}`);
});
console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);
