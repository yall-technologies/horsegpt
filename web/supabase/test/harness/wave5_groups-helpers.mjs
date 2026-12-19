// Shared seeding helpers for the wave5_groups database tests (rls_wave5_groups_*.mjs).
import { randomUUID } from "node:crypto";
import { db, as, asOwner } from "./rls-harness.mjs";

export function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
export async function one(sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}
export async function rows(sql, params = []) {
  return (await db.query(sql, params)).rows;
}
export async function count(sql, params = []) {
  return Number((await db.query(sql, params)).rows[0].n);
}
export function birthDate(yearsAgo) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - yearsAgo);
  d.setDate(d.getDate() - 2);
  return d.toISOString().slice(0, 10);
}
export async function member(extra = {}) {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const r = await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  const id = randomUUID();
  const meta = { invite_code: r.code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
export const minor = () => member({ is_18_plus: false, birth_date: birthDate(15), first_name: "Jamie", last_name: "Young" });
export async function admin() {
  const id = await member();
  await asOwner();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
export async function memberNo(uid) {
  await asOwner();
  return (await one(`select member_no from horsegpt.accounts where user_id = $1`, [uid])).member_no;
}
export async function makeGroup(owner, name = "Sample Riders Club", rule = "ask", visibility = "members") {
  await as("authenticated", owner);
  return one(`select * from horsegpt.group_create($1, 'club', 'We ride on Saturdays', $2, $3, 'Ogden', 'UT', 'https://example.org/give')`,
    [name, rule, visibility]);
}
export async function joinActive(groupId, user) {
  await asOwner();
  await db.query(`insert into horsegpt.group_members (group_id, user_id, status, joined_at) values ($1, $2, 'active', now())`, [groupId, user]);
}
export async function block(blocker, blocked) {
  await asOwner();
  await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [blocker, blocked]);
}
// ---------------------------------------------------------------------------
// barn announcements
// ---------------------------------------------------------------------------
export async function barnWithPeople() {
  const owner = await member(); const client = await member(); const staff = await member(); const out = await member();
  const mgr = await member();
  await as("authenticated", owner);
  const barn = (await one(`insert into horsegpt.profiles (kind, slug, name) values ('farm', $1, 'Sample Creek Barn') returning id`, [`b-${randomUUID().slice(0, 8)}`])).id;
  await asOwner();
  await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, accepted_at) values ($1, $2, 'client', now()), ($1, $3, 'staff', now()), ($1, $4, 'manager', now())`, [barn, client, staff, mgr]);
  return { owner, client, staff, out, mgr, barn };
}
// ---------------------------------------------------------------------------
// fan judging and fantasy
// ---------------------------------------------------------------------------
// Seeded as the database owner (as a producer's show office would), so the rules under test are the readers'.
export async function showWithField(owner, starts = 7) {
  await asOwner();
  await db.query(`set local session_replication_role = replica`); // skip the producer check (seed only)
  const ev = (await one(`insert into horsegpt.events (owner_id, name, slug, starts_on, status) values ($3, 'Sample Fall Classic', $1, current_date + $2::int, 'published') returning id`,
    [`ev-${randomUUID().slice(0, 8)}`, starts, owner])).id;
  await db.query(`set local session_replication_role = origin`);
  const cls = (await one(`insert into horsegpt.classes (event_id, name, discipline, show_on_horsegpt) values ($1, 'Open Reining', 'reining', true) returning id`, [ev])).id;
  const hidden = (await one(`insert into horsegpt.classes (event_id, name, show_on_horsegpt) values ($1, 'Private Class', false) returning id`, [ev])).id;
  await db.query(`insert into horsegpt.entries (event_id, class_id, entrant_id, horse_name, rider_name, status) values
    ($1, $2, $4, 'Sample Spin Doctor', 'Sample Rider A', 'entered'), ($1, $2, $4, 'Sample Slide Away', 'Sample Rider B', 'entered'),
    ($1, $2, $4, 'Sample Gold Chip', 'Sample Rider C', 'entered'), ($1, $3, $4, 'Sample Secret', 'Sample Rider D', 'entered')`, [ev, cls, hidden, owner]);
  return { ev, cls };
}
export async function postResults(owner, ev, cls) {
  await asOwner();
  await db.query(`insert into horsegpt.results (event_id, class_id, horse_name, rider_name, place, score, status, run_order) values
    ($1, $2, 'Sample Spin Doctor', 'Sample Rider A', 1, 74.5, 'official', 1),
    ($1, $2, 'Sample Slide Away', 'Sample Rider B', 3, 72.0, 'official', 2),
    ($1, $2, 'Sample Gold Chip', 'Sample Rider C', null, null, 'official', 3)`, [ev, cls]);
}
