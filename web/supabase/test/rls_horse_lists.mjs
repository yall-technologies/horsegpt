// Stars, groups and saved searches: private to the member who made them, only horses they may see, and Admin's limits hold.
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
const setting = async (key, value) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, value]); };
const group = async (name) => (await one(`insert into horsegpt.horse_lists (kind, name) values ('group', $1) returning id`, [name])).id;
const PUT = `insert into horsegpt.horse_list_items (list_id, animal_id) values ($1, $2)`;

await check("a star is kept once on the account and comes off again", async () => {
  const me = await member(); const id = await horse(me); await as(me);
  await db.query(`select horsegpt.horse_star($1, true)`, [id]); await db.query(`select horsegpt.horse_star($1, true)`, [id]);
  assert(await count(`select 1 from horsegpt.horse_list_items where animal_id = $1`, [id]) === 1, "the star isn't there once");
  await asOwner(); assert(await count(`select 1 from core.graph_edges e join horsegpt.horse_list_items r on r.id = e.from_uuid where r.animal_id = $1 and e.to_uuid = $1 and e.relation_type = 'about' and e.is_active`, [id]) === 1, "the list line isn't linked to the horse");
  await as(me); await db.query(`select horsegpt.horse_star($1, false)`, [id]);
  assert(await count(`select 1 from horsegpt.horse_list_items where animal_id = $1`, [id]) === 0, "the star didn't come off");
});

await check("nobody else sees or fills my group, and I can't put a horse I may not see in it", async () => {
  const me = await member(); const other = await member(); const mine = await horse(me); const hidden = await horse(other, "private");
  await as(me); const g = await group("Sample string"); await db.query(PUT, [g, mine]);
  assert((await refusal(PUT, [g, hidden]))?.includes("row-level security"), "a horse I can't see went in my group");
  await as(other);
  assert(await count(`select 1 from horsegpt.horse_lists where id = $1`, [g]) === 0, "someone else sees my group");
  assert(await count(`select 1 from horsegpt.horse_list_items where list_id = $1`, [g]) === 0, "someone else sees what's in it");
  assert((await refusal(PUT, [g, mine]))?.includes("row-level security"), "someone else filled my group");
  assert(await count(`delete from horsegpt.horse_lists where id = $1`, [g]) === 0, "someone else removed my group");
  assert((await refusal(`insert into horsegpt.horse_lists (user_id, kind, name) values ($1, 'group', 'Theirs')`, [me]))?.includes("row-level security"), "someone made a list in my name");
});

await check("Admin's limits hold, two groups can't share a name, and a saved search holds no horses", async () => {
  const me = await member(); const id = await horse(me);
  await as(me); await group("Sample string");
  assert((await refusal(`insert into horsegpt.horse_lists (kind, name) values ('group', 'sample STRING')`))?.includes("horse_lists_one_name"), "two groups share a name");
  const s = (await one(`insert into horsegpt.horse_lists (kind, name, find) values ('search', 'Echo horses', 'Echo') returning id`)).id;
  assert((await refusal(PUT, [s, id]))?.includes("row-level security"), "a horse went on a saved search");
  await setting("horse_groups_max", "1"); await as(me);
  assert((await refusal(`insert into horsegpt.horse_lists (kind, name) values ('group', 'Second')`))?.includes("HG_LIMIT"), "more groups than Admin allows");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);
