// Shared seeding helpers for the chat_support database tests (rls_chat_support_*.mjs).
import { randomUUID } from "node:crypto";
import { db, as } from "./rls-harness.mjs";

export async function asOwner() {
  await db.query("reset role");
}
export function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}
export async function one(sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}
export async function n(sql, params = []) {
  return (await db.query(sql, params)).rows[0].n;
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
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  return signUp(await makeInvite(email), email);
}
export async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
export async function memberNo(uid) {
  await asOwner();
  return (await one(`select member_no from horsegpt.accounts where user_id = $1`, [uid])).member_no;
}
// a chat with one question and one answer, owned by uid
export async function chatWithAnswer(uid, q = "Who sired Sample High Blaze?", a = "Sample Dusty Grove [1]") {
  await as("authenticated", uid);
  const c = (await one(`select horsegpt.chat_new('Test chat') id`)).id;
  const u = (await one(`select horsegpt.chat_add_message($1,'user',$2) id`, [c, q])).id;
  const r = (await one(`select horsegpt.chat_add_message($1,'assistant',$2,'[{"id":1,"title":"Registry"}]','[]','test-model') id`, [c, a])).id;
  return { c, u, r };
}
export const NEW_TABLES = ["plan_limits", "feature_switches", "ai_jobs", "prompts", "ai_helpers", "helper_questions", "ai_usage",
  "ai_alerts", "answer_cache", "answer_feedback", "answer_reports", "research_jobs", "fact_proposals", "saved_alerts",
  "glossary_terms", "help_articles", "support_tickets", "support_messages", "data_requests"];
export const LOCKBOX_TABLES = ["projects", "project_members", "project_items", "message_citations", "question_log", "memory_items",
  "user_settings", "chat_documents", "shared_links"];
// accounts.plan_code is a read-only copy of the member's plan (20261217264000). Tests give plans the
// supported way: a horsegpt.plan_grants row; 'free' = no grant. Run as the owner.
export async function setPlan(userId, plan) {
  if (plan === "free") await db.query(`delete from horsegpt.plan_grants where user_id = $1`, [userId]);
  else await db.query(`insert into horsegpt.plan_grants (user_id, plan_slug, reason) values ($1, $2, 'rls test')
    on conflict (user_id) do update set plan_slug = excluded.plan_slug`, [userId, plan]);
}
