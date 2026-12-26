// DNA tests and registry record answers: who may see and change what, and that limits hold.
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
const test = (id, shown = false) => one(`insert into horsegpt.horse_dna_tests (animal_id, test, result, is_shown) values ($1, 'HERDA', 'N/N', $2) returning id`, [id, shown]);

await check("a DNA result shows to others only when its people show it, and only they change it", async () => {
  const me = await member(); const other = await member(); const id = await horse(me);
  await as(me); const hidden = await test(id); const shown = await test(id, true);
  await as(other);
  const { rows } = await db.query(`select id from horsegpt.horse_dna_tests where animal_id = $1`, [id]);
  assert(rows.length === 1 && rows[0].id === shown.id && hidden.id, "a hidden result shows, or a shown one doesn't");
  assert(await count(`update horsegpt.horse_dna_tests set result = 'x' where id = $1`, [shown.id]) === 0, "a stranger changed a result");
  assert((await refusal(`insert into horsegpt.horse_dna_tests (animal_id, test) values ($1, 'HYPP')`, [id]))?.includes("row-level security"), "a stranger added a test");
});

await check("Admin's most tests holds, and a test can't come back before it was sent", async () => {
  const me = await member(); const id = await horse(me);
  await setting("horse_dna_max", "1"); await as(me); await test(id);
  assert((await refusal(`insert into horsegpt.horse_dna_tests (animal_id, test) values ($1, 'HYPP')`, [id]))?.includes("HG_LIMIT"), "the limit didn't hold");
  assert(await refusal(`update horsegpt.horse_dna_tests set sent_on = '2026-02-02', back_on = '2026-01-01' where animal_id = $1`, [id]), "a result came back before it was sent");
});

await check("yes ties the horse to the record, no unties it, and a stranger can't answer", async () => {
  const me = await member(); const other = await member(); const id = await horse(me);
  const ref = async () => { await asOwner(); return (await one(`select registry_ref from horsegpt.animals where id = $1`, [id])).registry_ref; };
  const answer = `select horsegpt.horse_record_answer($1, '39616', $2, 85)`;
  await as(me); await db.query(answer, [id, true]); assert(await ref() === "39616", "yes didn't tie it");
  await as(me); await db.query(answer, [id, false]); assert(await ref() === null, "no didn't untie it");
  await as(me); assert(await count(`select 1 from horsegpt.horse_record_answers where animal_id = $1`, [id]) === 1, "the answer isn't kept once");
  await asOwner(); assert(await count(`select 1 from core.graph_edges e join horsegpt.horse_record_answers r on r.id = e.from_uuid where r.animal_id = $1 and e.to_uuid = $1 and e.relation_type = 'about' and e.is_active`, [id]) === 1, "the answer isn't linked to the horse");
  await as(other); assert((await refusal(answer, [id, true]))?.includes("Only an owner"), "a stranger answered");
  assert(await count(`select 1 from horsegpt.horse_record_answers where animal_id = $1`, [id]) === 0, "a stranger read the answer");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);
