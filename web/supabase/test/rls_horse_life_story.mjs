// A horse's milestones and life status: editors write, viewers read, strangers of a private horse see nothing, and Admin's limits hold.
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
const ADD = `insert into horsegpt.horse_milestones (animal_id, happened_on, kind, title, pinned) values ($1, '2024-05-01', 'Win', $2, $3) returning id, created_by`;

await check("the owner adds, changes and removes a milestone; another member reads it but can't touch it", async () => {
  const me = await member(); const other = await member();
  const id = await horse(me);
  const m = await one(ADD, [id, "First win", false]);
  assert(m.created_by === me, "the author isn't the person who added it");
  await as(other);
  assert(await count(`select 1 from horsegpt.horse_milestones where id = $1`, [m.id]) === 1, "a member can't read a shared horse's milestone");
  assert(await count(`update horsegpt.horse_milestones set title = 'x' where id = $1`, [m.id]) === 0, "a stranger changed it");
  assert(await count(`delete from horsegpt.horse_milestones where id = $1`, [m.id]) === 0, "a stranger removed it");
  assert((await refusal(ADD, [id, "Fake", false]))?.includes("row-level security"), "a stranger added one");
  await as(me);
  assert(await count(`update horsegpt.horse_milestones set title = 'First big win' where id = $1`, [m.id]) === 1, "the owner can't change it");
  assert(await count(`delete from horsegpt.horse_milestones where id = $1`, [m.id]) === 1, "the owner can't remove it");
});

await check("a private horse's story stays private", async () => {
  const me = await member(); const other = await member();
  const id = await horse(me, "private");
  await one(ADD, [id, "First win", false]);
  await db.query(`insert into horsegpt.horse_life (animal_id, status, about) values ($1, 'retired', 'Kind horse')`, [id]);
  await as(other);
  assert(await count(`select 1 from horsegpt.horse_milestones where animal_id = $1`, [id]) === 0, "a stranger read a private milestone");
  assert(await count(`select 1 from horsegpt.horse_life where animal_id = $1`, [id]) === 0, "a stranger read a private story");
});

await check("a milestone and a story can't be moved to another horse or signed as somebody else", async () => {
  const me = await member(); const other = await member();
  const a = await horse(me); const b = await horse(me);
  const m = await one(ADD, [a, "First win", false]);
  await db.query(`update horsegpt.horse_milestones set animal_id = $2, created_by = $3 where id = $1`, [m.id, b, other]);
  const now = await one(`select animal_id, created_by from horsegpt.horse_milestones where id = $1`, [m.id]);
  assert(now.animal_id === a && now.created_by === me, "it moved");
  await db.query(`insert into horsegpt.horse_life (animal_id, updated_by) values ($1, $2)`, [a, other]);
  assert((await one(`select updated_by from horsegpt.horse_life where animal_id = $1`, [a])).updated_by === me, "signed as somebody else");
});

await check("Admin's limits hold: milestones on a horse, and pinned ones", async () => {
  const me = await member();
  const id = await horse(me);
  await setting("horse_milestones_max", "3"); await setting("horse_milestones_pinned_max", "1");
  await as(me);
  const first = await one(ADD, [id, "One", true]);
  assert((await refusal(ADD, [id, "Two", true]))?.includes("HG_PINS_FULL: 1 "), "a second pin went in");
  await one(ADD, [id, "Two", false]);
  assert(await count(`update horsegpt.horse_milestones set note = 'still pinned' where id = $1`, [first.id]) === 1, "a pinned milestone can't be edited");
  await one(ADD, [id, "Three", false]);
  assert((await refusal(ADD, [id, "Four", false]))?.includes("HG_MILESTONES_FULL: 3 "), "a fourth milestone went in");
});

await check("both are linked to the horse on the graph, and go when the horse goes", async () => {
  const me = await member();
  const id = await horse(me);
  const m = await one(ADD, [id, "First win", false]);
  const life = await one(`insert into horsegpt.horse_life (animal_id, status) values ($1, 'died') returning id`, [id]);
  await asOwner();
  for (const from of [m.id, life.id]) assert(await count(`select 1 from core.graph_edges where from_uuid = $1 and to_uuid = $2 and relation_type = 'about' and is_active`, [from, id]) === 1, `${from} isn't linked`);
  await db.query(`delete from horsegpt.animals where id = $1`, [id]);
  assert(await count(`select 1 from ident.things where thing_uuid = any($1)`, [[m.id, life.id]]) === 0, "a node was left behind");
});

await check("the story settings stay with the server, and signed-out visitors can read neither table", async () => {
  const me = await member();
  await as(me);
  const keys = (await db.query(`select key from horsegpt.public_settings() where key like 'horse\\_%'`)).rows.map((r) => r.key);
  assert(keys.length === 0, `a member reads ${keys.join(", ")}`);
  await asOwner(); await db.query("set local role service_role");
  assert(await count(`select 1 from horsegpt.system_settings where key in ('horse_milestone_kinds', 'horse_birthday_days_ahead', 'horse_story_rows')`) === 3, "the server can't read them");
  await asOwner(); await db.query("set local role anon");
  for (const t of ["horse_milestones", "horse_life"]) assert((await refusal(`select 1 from horsegpt.${t}`))?.includes("permission denied"), `${t} is open`);
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);
