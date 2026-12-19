// Shared seeding helpers for the wave5_content database tests (rls_wave5_content_*.mjs).
import { randomUUID } from "node:crypto";
import { db, as, asOwner } from "./rls-harness.mjs";

export function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
export async function one(sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}
export async function count(sql, params = []) {
  return Number((await db.query(sql, params)).rows[0].n);
}
export async function makeInvite(email, createdBy = null) {
  const r = await db.query(
    `insert into horsegpt.invite_links (invitee_email_hash, created_by) values (horsegpt.email_hash($1), $2) returning code`,
    [email, createdBy]);
  return r.rows[0].code;
}
export async function signUp(code, email, extra = {}) {
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
export async function member(extra = {}, invitedBy = null) {
  const email = `${randomUUID()}@example.test`;
  return signUp(await makeInvite(email, invitedBy), email, extra);
}
export async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
export function birthDate(yearsAgo) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - yearsAgo);
  d.setDate(d.getDate() - 2);
  return d.toISOString().slice(0, 10);
}
export async function page(owner, kind = "farm", extra = "") {
  await as("authenticated", owner);
  const slug = `p-${randomUUID().slice(0, 8)}`;
  const r = await one(`insert into horsegpt.profiles (kind, slug, name ${extra ? ", visibility" : ""}) values ($1, $2, 'Test Page' ${extra ? ", $3" : ""}) returning id`,
    extra ? [kind, slug, extra] : [kind, slug]);
  return r.id;
}
export async function memberNo(uid) {
  await asOwner();
  return (await one(`select member_no from horsegpt.accounts where user_id = $1`, [uid])).member_no;
}
export async function block(blocker, blocked) {
  await as("authenticated", blocker);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [blocked]);
}
export async function follow(a, b) {
  await as("authenticated", a);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [b]);
}
export const TABLES = ["news_sources", "news_items", "news_follows", "sponsors", "job_posts", "job_reports", "job_contacts",
  "video_shares", "service_requests"];
// ---------------------------------------------------------------------------
// jobs
// ---------------------------------------------------------------------------
export const JOB = `insert into horsegpt.job_posts (title, kind, state, pay_text, description) values ($1, 'working_student', 'TX', 'Room and board', $2) returning id`;
// ---------------------------------------------------------------------------
// coaching
// ---------------------------------------------------------------------------
export async function rideWithVideo(rider) {
  await as("authenticated", rider);
  const path = `user/${rider}/coaching/${randomUUID()}.mp4`;
  const log = (await one(`insert into horsegpt.training_logs (kind, what, notes, video_path, route) values ('ride', 'Pattern 4 practice', 'Late lead change', $1, '{"home": [1,2]}') returning id`, [path])).id;
  await db.query(`insert into storage.objects (bucket_id, name) values ('care-files', $1)`, [path]);
  return { log, path };
}
