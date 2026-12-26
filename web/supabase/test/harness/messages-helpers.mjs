// Shared helpers for the Messages database tests (rls_messages_*.mjs).
import { db, as, asOwner } from "./rls-harness.mjs";
import { one, member, birthDate } from "./profiles_social-helpers.mjs";
import { makeGroup, joinActive } from "./wave5_groups-helpers.mjs";

export const teenAccount = (age = 15) => member({ is_18_plus: false, birth_date: birthDate(age) });
export async function follow(who, whom, kind = "member") {
  await as("authenticated", who);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ($1, $2)`, [kind, whom]);
}
export async function send(who, chat, body, extra = {}) {
  await as("authenticated", who);
  return (await one(`select horsegpt.msg_send($1, $2, $3) as id`, [chat, body, extra])).id;
}
export async function rows(who, sql, params = []) {
  await as("authenticated", who);
  return (await db.query(sql, params)).rows;
}
export const list = (who, chat) => rows(who, `select * from horsegpt.msg_list($1)`, [chat]);
export const head = async (who, chat) => (await rows(who, `select * from horsegpt.msg_head($1)`, [chat]))[0];
export const inbox = (who, box = "main", q = null) => rows(who, `select * from horsegpt.msg_inbox($1, null, $2)`, [box, q]);
/** Two adults who follow each other, with a private chat open. */
export async function friends() {
  await asOwner();
  const [a, b] = [await member(), await member()];
  await follow(b, a);
  await follow(a, b);
  const chat = (await one(`select horsegpt.dm_open($1) as id`, [b])).id;
  return { a, b, chat };
}
export async function groupOf(owner, ...people) {
  const id = (await makeGroup(owner)).id;
  for (const p of people) {
    await asOwner();
    await joinActive(id, p);
  }
  return id;
}
/** A test runs in one moment of database time, so older things are moved back by hand. */
export async function ago(table, id, minutes, column = "created_at") {
  await asOwner();
  await db.query(`update ${table} set ${column} = ${column} - make_interval(mins => $2) where ${table.endsWith("extras") ? "message_id" : "id"} = $1`, [id, minutes]);
}
export async function setting(key, value) {
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = to_jsonb($2::int) where key = $1`, [key, value]);
}
export async function flag(key, on) {
  await asOwner();
  await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]);
}
