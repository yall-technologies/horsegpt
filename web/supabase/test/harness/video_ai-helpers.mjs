// Shared seeding helpers for the video app's database tests (rls_video_ai_*.mjs). Made-up names only.
import { randomUUID } from "node:crypto";
import { db, as, asOwner } from "./rls-harness.mjs";
import { birthDate, member, one } from "./profiles_social-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
export const grown = () => member();
export async function minor(age) {
  await asOwner();
  const id = await member({ is_18_plus: false, birth_date: birthDate(Math.max(age, 14)) });
  if (age < 14) {
    // Sign-up refuses under 13, so the age is set directly.
    await db.query(`set local session_replication_role = replica`);
    await db.query(`update horsegpt.accounts set adult_on = $2::date + interval '18 years' where user_id = $1`, [id, birthDate(age)]);
    await db.query(`set local session_replication_role = origin`);
  }
  return id;
}
export async function horse(owner, name = "Sample Dash", extra = {}) {
  await as("authenticated", owner);
  const r = await one(`insert into horsegpt.animals (name, visibility, sire) values ($1, $2, $3) returning id`, [name, extra.visibility ?? "members", extra.sire ?? null]);
  await asOwner();
  return r.id;
}
// The horse's team: people its owner shared it with.
export async function shareHorse(owner, animal, who) {
  await asOwner();
  await db.query(`insert into horsegpt.horse_shares (animal_id, user_id, role, granted_by) values ($1, $2, 'trainer', $3)`, [animal, who, owner]);
}
export async function follow(who, target, kind = "member") {
  await as("authenticated", who);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ($1, $2)`, [kind, target]);
}
export async function saveRow(owner, extra = {}) {
  await as("authenticated", owner);
  const path = `${owner}/video/${randomUUID()}.mp4`;
  const run = { video_path: path, video_ms: 17000, start_ms: 1000, finish_ms: 18000, plus_minus_ms: 4, pattern: "barrels", size: "standard", ...extra };
  const r = await one(`select horsegpt.video_run_save($1::jsonb) id`, [JSON.stringify(run)]);
  return { log: r.id, path };
}
export const save = async (owner, extra) => (await saveRow(owner, extra)).log;
export async function sees(who, log) {
  await as("authenticated", who);
  return (await one(`select horsegpt.video_run_get($1) r`, [log])).r !== null;
}
export async function file(who, path) {
  await as("authenticated", who);
  return (await one(`select horsegpt.video_file_open($1) ok`, [path])).ok === true;
}
export async function cards(who, scope, want = {}) {
  await as("authenticated", who);
  return rows(`select c.* from horsegpt.video_run_cards(array(select horsegpt.video_run_list($1, $2::jsonb))) c`, [scope, JSON.stringify(want)]);
}
export async function setAudience(who, log, audience) {
  await as("authenticated", who);
  await db.query(`select horsegpt.video_run_audience($1, $2)`, [log, audience]);
}
export async function coach(owner, who, log) {
  await asOwner();
  const { member_no } = await one(`select member_no from horsegpt.accounts where user_id = $1`, [who]);
  await as("authenticated", owner);
  await db.query(`select horsegpt.coaching_share($1, $2, 'Have a look')`, [log, member_no]);
}
