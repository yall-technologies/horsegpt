// Shared seeding helpers for the screen_gaps database tests (rls_screen_gaps_*.mjs).
import { randomUUID } from "node:crypto";
import { db, as, asOwner } from "./rls-harness.mjs";

export function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}
export async function one(sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}
export async function rows(sql, params = []) {
  return (await db.query(sql, params)).rows;
}
export async function n(sql, params = []) {
  return Number((await db.query(sql, params)).rows[0].n);
}
export async function makeInvite(email) {
  const r = await db.query(
    `insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning id, code`, [email]);
  await db.query(`insert into horsegpt_lockbox.invite_contacts (invite_id, email) values ($1, $2)`, [r.rows[0].id, email]);
  return r.rows[0].code;
}
export async function member(email = `${randomUUID()}@example.test`) {
  await asOwner();
  const code = await makeInvite(email);
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Sample", last_name: "Rider", residence_state: "UT", is_18_plus: true };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
export async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
// may vote: account 14+ days old with 10 accepted items
export async function voter() {
  const id = await member();
  await db.query(`update horsegpt.accounts set created_at = now() - interval '30 days' where user_id = $1`, [id]);
  await db.query(`insert into horsegpt.record_reputation (user_id, accepted) values ($1, 10)`, [id]);
  return id;
}
export async function horse(owner, visibility = "members", name = null) {
  await as("authenticated", owner);
  const r = await one(`insert into horsegpt.animals (name, visibility) values ($1, $2) returning id`,
    [name || "Sample " + randomUUID().slice(0, 6), visibility]);
  await asOwner();
  return r.id;
}
export async function barn(owner) {
  await as("authenticated", owner);
  const r = await one(`insert into horsegpt.profiles (kind, slug, name, visibility) values ('farm', $1, 'Sample Barn', 'private') returning id`,
    ["barn-" + randomUUID().slice(0, 8)]);
  await asOwner();
  return r.id;
}
export async function event(owner) {
  await asOwner(); // an approved producer publishes the event
  await db.query(`insert into horsegpt.producer_applications (user_id, org_name, status) values ($1, 'Sample Producer', 'approved')`, [owner]);
  await as("authenticated", owner);
  const e = await one(`insert into horsegpt.events (name, slug, starts_on, status, kind) values ('Sample Jackpot', $1, '2026-11-01', 'published', 'jackpot') returning id`,
    [`ev-${randomUUID().slice(0, 8)}`]);
  const c = await one(`insert into horsegpt.classes (event_id, name, discipline, kind) values ($1, 'Open 4D', 'barrels', '4d') returning id`, [e.id]);
  await asOwner();
  return { event: e.id, cls: c.id };
}
export async function result(ev, animal, money) {
  await asOwner();
  return (await one(`insert into horsegpt.results (event_id, class_id, animal_id, horse_name, place, money_cents, status)
    values ($1, $2, $3, 'Sample', 1, $4, 'official') returning id`, [ev.event, ev.cls, animal, money])).id;
}
export async function tie(owner, animal, role, who, accept = true) {
  await as("authenticated", owner);
  const t = (await one(`select horsegpt.tie_add($1, $2, $3) id`, [animal, role, who])).id;
  if (accept) {
    await as("authenticated", who);
    await db.query(`select horsegpt.tie_respond($1, true)`, [t]);
  }
  await asOwner();
  return t;
}
export const TABLES = ["trust_levels", "data_fix_events", "record_votes", "record_reputation", "event_claims", "ownership_changes",
  "ownership_change_lines", "animal_leases", "animal_liens", "animal_disputes", "people_history"];
export const VIEWS = ["sire_stats_v", "sire_offspring_results_v"];
