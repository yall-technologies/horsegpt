// What the Travel access tests share: made-up members, a teen with a linked parent, trips and hauls. Each check runs in its own rolled-back transaction.
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
export const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
export const assert = (c, m) => { if (!c) throw new Error(m); };
export const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
export const count = async (sql, p = []) => (await db.query(sql, p)).rowCount;
export async function check(name, fn) {
  await db.query("begin");
  try { await fn(); passed++; console.log("ok   -", name); }
  catch (e) { failures.push(name); console.log("FAIL -", name, "\n      ", e.message); }
  finally { await db.query("rollback"); }
}
export async function asOwner() {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', '', true)`);
}
export async function as(uid) {
  await asOwner();
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: "authenticated" })]);
  await db.query("set local role authenticated");
}
export async function refusal(sql, params) {
  await db.query("savepoint s");
  try { await db.query(sql, params); await db.query("release savepoint s"); return null; }
  catch (e) { await db.query("rollback to savepoint s"); return e.message; }
}
export async function member() {
  await asOwner();
  const id = randomUUID();
  const email = `${id}@example.test`;
  const { code } = await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true }]);
  return id;
}
export async function admin() { const id = await member(); await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; }
export async function horse(owner) { await as(owner); return (await one(`insert into horsegpt.animals (name, visibility) values ('Sample Dusty Echo', 'private') returning id`)).id; }
export async function trip(owner, ids = []) {
  await as(owner);
  return (await one(`insert into horsegpt.trips (created_by, title, leave_on, animal_ids, notes) values ($1, 'Sample haul', current_date, $2, 'Gate code 1234') returning id`, [owner, ids])).id;
}
export const setting = async (key, value) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, value]); };
export const off = async (key) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = false where key = $1`, [key]); };
export const says = async (sql, p, word, why) => { const m = await refusal(sql, p); assert(m?.includes(word), `${why}: ${m ?? "it went through"}`); };
export const ADD = `select horsegpt.trip_person_add($1, $2, $3, $4) as id`;
export const ANSWER = `select horsegpt.trip_person_answer($1, $2)`;
export const SHARED = `select horsegpt.trip_shared($1) as t`;

// Under 18, with a linked parent, following the adults named: the youth rule says yes to those and to nobody else.
export async function teenOf(parent, ...follows) {
  const id = await member();
  await asOwner();
  await db.query("set local session_replication_role = replica");
  await db.query(`update horsegpt.accounts set first_name = 'Tina', last_name = 'Sample', adult_on = current_date + 900, is_18_plus = false, age_group = '13_17' where user_id = $1`, [id]);
  await db.query("set local session_replication_role = origin");
  for (const u of [parent, id]) await db.query(`insert into horsegpt_lockbox.links (user_id) values ($1) on conflict do nothing`, [u]);
  await db.query(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at) select p.link_id, c.link_id, now() from horsegpt_lockbox.links p, horsegpt_lockbox.links c where p.user_id = $1 and c.user_id = $2`, [parent, id]);
  for (const f of follows) await db.query(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'member', $2)`, [id, f]);
  return id;
}
export const block = async (a, b) => { await asOwner(); await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [a, b]); };
export const all = async (sql, p = []) => (await db.query(sql, p)).rows;
export const UPDATES = `select * from horsegpt.trip_updates_list($1)`;
export const CHECKIN = `select horsegpt.trip_update_add($1, 'stopped', 'At the red barn', 32.75, -97.8)`;
export const SAFE = "Young rider T. S.";
export async function join(owner, t, who, role) { await as(owner); await db.query(ADD, [t, who, null, role]); await as(who); await db.query(ANSWER, [t, true]); }
export const told = async (who) => { await asOwner(); return all(`select title, body, actor from horsegpt.notifications where user_id = $1 order by created_at`, [who]); };

export const SEND = `select horsegpt.haul_request_send($1, $2::jsonb, null, 'Barn', 'Arena', 'Room for one?', $3) as id`;
export const DO = `select horsegpt.haul_request_answer($1, $2) as s`;
export async function post(owner, spaces = 1) {
  await as(owner);
  return (await one(`insert into horsegpt.haul_posts (created_by, kind, from_state, to_state, leave_on, spaces) values ($1, 'have_room', 'TX', 'OK', current_date, $2) returning id`, [owner, spaces])).id;
}
// A haul agreed and put on the hauler's trip, and one both sides marked done.
export async function haulOn(hauler, rider) {
  const p = await post(hauler); await as(rider); const r = (await one(SEND, [p, JSON.stringify([{ name: "Dusty" }]), null])).id;
  await as(hauler); await db.query(`select horsegpt.haul_request_quote($1, 15000)`, [r]); await as(rider); await db.query(DO, [r, "accept"]);
  const t = await trip(hauler); await as(hauler); await db.query(`select horsegpt.haul_request_to_trip($1, $2)`, [r, t]);
  return { r, t };
}
export async function haulDone(hauler, rider) { const { r } = await haulOn(hauler, rider); for (const u of [hauler, rider]) { await as(u); await db.query(DO, [r, "done"]); } return r; }

export async function finish() {
  console.log(`\n${passed} passed, ${failures.length} failed`);
  await db.end();
  process.exit(failures.length ? 1 : 0);
}
