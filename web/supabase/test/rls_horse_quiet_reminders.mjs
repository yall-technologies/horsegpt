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

const EVENT = `insert into horsegpt.calendar_events (animal_id, area_code, title, starts_at, visibility) values ($1, (select code from horsegpt.management_areas order by code limit 1), $2, now() + interval '3 days', $3) returning id`;
const LIFE = `insert into horsegpt.horse_life (animal_id, status) values ($1, $2) on conflict (animal_id) do update set status = excluded.status`;
const state = async (id) => { await asOwner(); return (await one(`select status from horsegpt.calendar_events where id = $1`, [id])).status; };

await check("marking a horse died stops its items, and taking it back opens the same ones", async () => {
  const me = await member(); const id = await horse(me); const mate = await horse(me);
  await as(me);
  const farrier = (await one(EVENT, [id, "Farrier", "shared"])).id; const both = (await one(EVENT, [id, "Vaccines for two", "shared"])).id;
  const done = (await one(EVENT, [id, "Already done", "shared"])).id; const other = (await one(EVENT, [mate, "Mate's farrier", "shared"])).id;
  await db.query(`insert into horsegpt.calendar_event_animals (event_id, animal_id) values ($1, $2)`, [both, mate]);
  await asOwner(); await db.query(`update horsegpt.calendar_events set status = 'done' where id = $1`, [done]);
  await db.query(`insert into horsegpt.care_notifications (user_id, kind, event_id, occurs_at, title, due_at, status) values ($1, 'care_due', $2, now() + interval '3 days', 'Farrier', now() + interval '2 days', 'pending'), ($1, 'care_due', $2, now(), 'Farrier today', now(), 'due')`, [me, farrier]);
  const waiting = async () => { await asOwner(); return count(`select 1 from horsegpt.care_notifications where event_id = $1 and status in ('pending', 'due')`, [farrier]); };
  await as(me); await db.query(LIFE, [id, "died"]);
  assert(await state(farrier) === "cancelled", "the farrier visit is still on");
  assert(await waiting() === 0, "a reminder for it still goes out");
  assert(await state(both) === "open" && await state(other) === "open", "another horse's item was stopped");
  assert(await count(`select 1 from core.graph_edges e join horsegpt.horse_quiet_events q on q.id = e.from_uuid where e.to_uuid = $1 and e.relation_type = 'about' and e.is_active`, [id]) === 1, "the stopped item isn't linked to the horse");
  await as(me); await db.query(LIFE, [id, "active"]);
  assert(await state(farrier) === "open" && await state(done) === "done", "taking it back didn't put things as they were");
  assert(await waiting() === 1, "the reminder still to come didn't come back");
  assert(await count(`select 1 from horsegpt.horse_quiet_events where animal_id = $1`, [id]) === 0, "a stopped item was left on the list");
});

await check("Admin can switch it off, and a member can't write the list", async () => {
  const me = await member(); const id = await horse(me);
  await as(me); const visit = (await one(EVENT, [id, "Farrier", "shared"])).id;
  assert((await refusal(`insert into horsegpt.horse_quiet_events (animal_id, event_id) values ($1, $2)`, [id, visit]))?.includes("permission denied"), "a member wrote the list");
  await asOwner(); await db.query(`update horsegpt.system_settings set value = 'false'::jsonb where key = 'horse_died_stops_reminders'`);
  await as(me); await db.query(LIFE, [id, "died"]);
  assert(await state(visit) === "open", "it stopped while switched off");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);
