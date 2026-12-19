// Shared seeding helpers for the wave5_learn database tests (rls_wave5_learn_*.mjs).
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
export async function makeInvite(email) {
  const r = await db.query(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  return r.rows[0].code;
}
export async function member(extra = {}) {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const id = randomUUID();
  const meta = { invite_code: await makeInvite(email), first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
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
export async function memberNo(uid) {
  await asOwner();
  return (await one(`select member_no from horsegpt.accounts where user_id = $1`, [uid])).member_no;
}
export async function course(author, title = "My test course", extra = {}) {
  await as("authenticated", author);
  const cols = ["title", ...Object.keys(extra)];
  const vals = [title, ...Object.values(extra)];
  return one(`insert into horsegpt.learn_courses (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")}) returning id, slug, status`, vals);
}
export async function putFile(uid, name) {
  await as("authenticated", uid);
  await db.query(`insert into storage.objects (bucket_id, name, owner) values ('learn-media', $1, $2)`, [name, uid]);
}
export const SEED_COURSE = "a1e40000-0000-4000-8000-000000000001";
export const SEED_QUIZ = "a1e40000-0000-4000-8100-000000000001";
export const SEED_LESSON = "a1e40000-0000-4000-8200-000000000011";
