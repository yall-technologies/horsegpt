// Shared seeding helpers for the profiles_social database tests (rls_profiles_social_*.mjs).
import { randomUUID } from "node:crypto";
import { db, as } from "./rls-harness.mjs";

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
// Kinnon's parent rule (D-44): an approved, active link between a parent's and a teen's private ids.
export async function linkParent(parent, teen) {
  await db.query(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
                  select gp.link_id, gt.link_id, now() from horsegpt_lockbox.links gp, horsegpt_lockbox.links gt
                  where gp.user_id = $1 and gt.user_id = $2`, [parent, teen]);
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
