// Shared by the social feed's database tests. Made-up people only.
import { as, asOwner, db } from "./rls-harness.mjs";
import { randomUUID } from "node:crypto";

export const same = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };
export const enter = async (uid) => { await asOwner(); await as("authenticated", uid); };
export const val = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0] ?? { x: null })[0];
export const setting = async (key, value) => { await asOwner(); await db.query("update horsegpt.system_settings set value = $2::jsonb where key = $1", [key, JSON.stringify(value)]); };

export async function write(uid, post = {}) {
  await enter(uid);
  const id = post.id ?? randomUUID();
  await db.query("select horsegpt.post_write($1)", [{ id, body: "Sample words", audience: "everyone", ...post }]);
  // Everything in one test runs in one transaction, where now() stands still: give each new post its own moment.
  await asOwner();
  await db.query("update horsegpt.posts set created_at = clock_timestamp() where id = $1 and state = 'live' and created_at = now()", [id]);
  await enter(uid);
  return id;
}
export const doTo = async (uid, id, what) => { await enter(uid); return val("select horsegpt.post_do($1, $2)", [id, what]); };
export async function follow(a, b, kind = "member") {
  await enter(a);
  await db.query("insert into horsegpt.follows (target_kind, target_id) values ($1, $2)", [kind, b]);
}
export const befriend = async (a, b) => { await follow(a, b); await follow(b, a); };
export async function feed(uid, tab, { key = null, ref = null, skip = 0, limit = 50, before = null } = {}) {
  await enter(uid);
  return (await db.query("select horsegpt.social_feed($1, $2, $3, $4, $5, $6) as c", [tab, key, ref, before, skip, limit])).rows.map((r) => r.c);
}
export const ids = async (...a) => (await feed(...a)).map((c) => c.id);
export const card = async (uid, id) => (await feed(uid, "post", { ref: id }))[0];
export const sees = async (uid, id) => Boolean(await card(uid, id));
export async function group(owner, { rule = "open", people = [] } = {}) {
  await enter(owner);
  const g = (await db.query("select * from horsegpt.group_create('Sample riders', 'club', null, $1)", [rule])).rows[0];
  for (const p of people) { await enter(p); await db.query("select horsegpt.group_join($1)", [g.id]); }
  return g.id;
}
export const rules = async (owner, id, { questions = [], approve = false, links = false } = {}) => { await enter(owner); await db.query("select horsegpt.group_rules_set($1, 'Be kind', $2, $3, $4)", [id, questions, approve, links]); };
