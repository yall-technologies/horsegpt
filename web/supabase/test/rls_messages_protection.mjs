// Messages M17 / W32 (20261219131000_horsegpt_messages_protection.sql): disappearing timer, view once, tighter
// protection and sealed chats. Each is refused in a chat with a member under 18 (a linked parent sees every message).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_protection.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, birthDate } from "./harness/profiles_social-helpers.mjs";

const TEEN_AGE = 15;
const member = async (extra) => { await asOwner(); return newMember(extra); };
const teen = () => member({ is_18_plus: false, birth_date: birthDate(TEEN_AGE) });
const KEY = { kty: "EC", crv: "P-256", x: "f83OJ3D2xF1Bg8vub9tLe1gHMzV76e8Tus9uPHvRVEU", y: "x_FEzRu9m36HLN_tue659LNpXW6pCyStikYjKIWI5a0" };
const open = async (from, to) => { await as("authenticated", from); return (await one(`select horsegpt.dm_open($1) t`, [to])).t; };

await check("disappearing: timer stamps new messages, the job removes them (kept and reported stay); refused with a minor", async () => {
  const [a, b, kid] = [await member(), await member(), await teen()];
  const t = await open(a, b);
  await mustFail(`select horsegpt.dm_disappear_set($1, 5)`, [t], /HG_BAD_TIMER/);
  await db.query(`select horsegpt.dm_disappear_set($1, 24)`, [t]);
  const m1 = (await one(`select horsegpt.dm_send($1, 'Gate code is 4410') id`, [t])).id;
  const m2 = (await one(`select horsegpt.dm_send($1, 'Keep this one') id`, [t])).id;
  await db.query(`select horsegpt.dm_save($1, true)`, [m2]);
  await asOwner();
  const e = (await one(`select expires_at > now() + interval '23 hours' ok from horsegpt_lockbox.dm_messages where id = $1`, [m1])).ok;
  assert(e, "expires_at not stamped");
  await db.query(`update horsegpt_lockbox.dm_messages set expires_at = now() - interval '1 minute' where id = any($1)`, [[m1, m2]]);
  await as("service_role");
  await db.query(`select horsegpt.dm_disappear_run()`);
  await asOwner();
  const left = (await db.query(`select id from horsegpt_lockbox.dm_messages where id = any($1)`, [[m1, m2]])).rows.map((r) => r.id);
  assert(!left.includes(m1) && left.includes(m2), `disappear job wrong: ${left}`);
  const kt = await (async () => { await asOwner(); const kid2 = await teen(); await as("authenticated", kid); return (await one(`select horsegpt.dm_open($1) t`, [kid2])).t; })();
  await mustFail(`select horsegpt.dm_disappear_set($1, 24)`, [kt], /HG_YOUTH_RULE/);
});

await check("view once: pieces hidden from every reader, open once per person, never by the sender", async () => {
  const [a, b] = [await member(), await member()];
  const t = await open(a, b);
  const pieces = [{ kind: "photo", path: `${t}/${a}/gate.jpg` }];
  await mustFail(`select horsegpt.dm_send_view_once($1, $2::jsonb)`, [t, JSON.stringify([{ kind: "photo", path: `${t}/${b}/x.jpg` }])], /HG_BAD_ATTACHMENT/);
  const id = (await one(`select horsegpt.dm_send_view_once($1, $2::jsonb) id`, [t, JSON.stringify(pieces)])).id;
  await mustFail(`select horsegpt.dm_view_once_open($1)`, [id], /HG_VIEW_ONCE_MINE/);
  await as("authenticated", b);
  const row = await one(`select body, attachments from horsegpt.dm_thread_messages($1) where id = $2`, [t, id]);
  assert(row.body === "View once photo" && row.attachments.length === 0, "view once leaks in the list");
  const got = (await one(`select horsegpt.dm_view_once_open($1) p`, [id])).p;
  assert(got[0].path === pieces[0].path, "open returned wrong pieces");
  await mustFail(`select horsegpt.dm_view_once_open($1)`, [id], /HG_VIEW_ONCE_OPENED/);
  const st = await one(`select opened from horsegpt.dm_view_once_state($1)`, [[id]]);
  assert(st.opened === true, "state not opened");
});

await check("tighter protection: strangers can't start a chat; people I follow and people I wrote to can; dots hidden", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_protection_set(true)`);
  const prefs = await one(`select * from horsegpt.dm_chat_prefs()`);
  assert(!prefs.show_typing && !prefs.show_online, "dots still shared");
  await as("authenticated", b);
  assert((await one(`select horsegpt.dm_can_message($1) w`, [a])).w === "protected", "stranger let through");
  await as("authenticated", a);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [b]);
  await as("authenticated", b);
  assert((await one(`select horsegpt.dm_can_message($1) w`, [a])).w === "ok", "followed member refused");
  const t = await open(a, c);
  await db.query(`select horsegpt.dm_send($1, 'Is the trailer still for sale?')`, [t]);
  await as("authenticated", c);
  assert((await one(`select horsegpt.dm_can_message($1) w`, [a])).w === "ok", "can't answer someone who wrote first");
});

await check("sealed chats: two adults with keys; private key refused; only locked messages; never with a minor; no AI", async () => {
  const [a, b, kid] = [await member(), await member(), await teen()];
  await as("authenticated", a);
  await mustFail(`select horsegpt.sealed_key_add($1::jsonb)`, [JSON.stringify({ ...KEY, d: "secret" })], /HG_PRIVATE_KEY/);
  await db.query(`select horsegpt.sealed_key_add($1::jsonb, 'Phone')`, [JSON.stringify(KEY)]);
  await mustFail(`select horsegpt.dm_sealed_open($1)`, [b], /HG_NO_KEY/);
  await as("authenticated", b);
  await db.query(`select horsegpt.sealed_key_add($1::jsonb)`, [JSON.stringify({ ...KEY, x: "AAAA" + KEY.x.slice(4) })]);
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_sealed_open($1) t`, [b])).t;
  assert((await open(a, b)) !== t, "dm_open returned the sealed chat");
  await mustFail(`select horsegpt.dm_send($1, 'plain words')`, [t], /HG_SEALED/);
  const id = (await one(`select horsegpt.dm_sealed_send($1, '{"v":1,"iv":"x","ct":"y"}') id`, [t])).id;
  await as("authenticated", b);
  assert((await one(`select box from horsegpt.dm_sealed_boxes($1)`, [[id]])).box.startsWith("{"), "box not readable by member");
  assert((await db.query(`select * from horsegpt.dm_sealed_keys($1)`, [t])).rows.length === 2, "keys missing");
  assert((await one(`select horsegpt.dm_ai_ok($1) ok`, [t])).ok === false, "AI allowed in sealed chat");
  await as("authenticated", kid);
  await db.query(`select horsegpt.sealed_key_add($1::jsonb)`, [JSON.stringify({ ...KEY, x: "BBBB" + KEY.x.slice(4) })]);
  await mustFail(`select horsegpt.dm_sealed_open($1)`, [a], /youth_rule/);
  await asOwner();
  await mustFail(`insert into horsegpt_lockbox.dm_members (thread_id, link_id) select $1, link_id from horsegpt_lockbox.links where user_id = $2`, [t, kid], /HG_SEALED/);
});

await finish();
