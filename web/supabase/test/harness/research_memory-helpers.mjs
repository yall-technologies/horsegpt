// Shared seeding helpers for the research_memory database tests (rls_research_memory_*.mjs).
import { randomUUID } from "node:crypto";
import { db, as, asOwner } from "./rls-harness.mjs";

export async function asService() {
  await as("service_role", null);
}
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
export const sha = (c) => c.repeat(64).slice(0, 64);
// service: record a page, return its id
export async function source(u, hash = sha("a"), cls = "other") {
  await asService();
  return (await one(`select source_id from horsegpt.svc_source_upsert($1, 'Title', 'Pub', $2, null, null, 200::smallint, $3, 'short extract', null)`,
    [u, hash, cls])).source_id;
}
export async function fact(kind, ref, field, value, src, trust = 2, cls = null, via = "research") {
  await asService();
  return one(`select fact_id, outcome from horsegpt.svc_fact_record($1, $2, $3, $4, null, null, $5, 'quote', 0.9, $6::smallint, $7, $8, null)`,
    [kind, ref, field, value, src, trust, cls, via]);
}
export async function cacheRow() {
  await asService();
  return (await one(`select horsegpt.cache_put($1, 'quick', 'en', '', 'Answer', '[]'::jsonb) id`, ["q " + randomUUID()])).id;
}
export async function cacheLive(id) {
  await asOwner();
  return (await one(`select expires_at > now() live from horsegpt.answer_cache where id = $1`, [id])).live;
}
export const TABLES = ["refresh_rules", "web_sources", "web_searches", "known_facts", "known_fact_sources", "fact_change_log",
  "fact_disputes", "answer_cache_deps", "research_log"];
export const SVC = [
  "horsegpt.svc_search_seen('x')",
  "horsegpt.svc_search_record('x','brave','{}')",
  "horsegpt.svc_source_upsert('https://x.test/a')",
  "horsegpt.svc_fact_record('horse','R1','sire','X',null,null,null,null,null,2::smallint,null,'admin',null)",
  "horsegpt.svc_cache_link(gen_random_uuid(),'{}','{}')",
  "horsegpt.svc_due_refresh(10)",
  "horsegpt.svc_research_log('fetch')",
];
