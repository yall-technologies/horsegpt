// Shared seeding helpers for the sign-up gate and day-one database tests (scripts/rls-test/part-*.mjs).
import { randomUUID } from "node:crypto";
import { db } from "./harness.mjs";

export async function asOwner() {
  await db.query("reset role");
}
export async function makeInvite(email) {
  const r = await db.query(
    `insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  return r.rows[0].code;
}
export async function signUp(code, email, extra = {}) {
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
export async function member() {
  const email = `${randomUUID()}@example.test`;
  return signUp(await makeInvite(email), email);
}
// ---------------------------------------------------------------------------
// Day one tracks: safety, support replies, answer test, knowledge search
// ---------------------------------------------------------------------------
export async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
