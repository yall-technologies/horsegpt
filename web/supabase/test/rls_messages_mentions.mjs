// Messages W17 (20261219118000_horsegpt_messages_mentions_typing.sql + M8 side threads): side threads, @mentions,
// @all, mention-only alerts, typing/online choices and who may join a conversation's live channel.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_mentions.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember } from "./harness/profiles_social-helpers.mjs";
import { makeGroup, joinActive } from "./harness/wave5_groups-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const member = async (extra) => { await asOwner(); return newMember(extra); };
const handle = async (u) => { await asOwner(); return (await one(`select public_handle h from horsegpt.accounts where user_id = $1`, [u])).h; };
const alerts = async (u, kind) => {
  await asOwner();
  return Number((await one(`select count(*) n from horsegpt.notifications where user_id = $1 and kind = $2`, [u, kind])).n);
};
async function groupOf3() {
  const [owner, a, b] = [await member(), await member(), await member()];
  const g = await makeGroup(owner, "Mention Club", "open");
  await joinActive(g.id, a);
  await joinActive(g.id, b);
  await as("authenticated", owner);
  const t = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t;
  for (const u of [a, b]) { await as("authenticated", u); await db.query(`select horsegpt.dm_send_ex($1, 'hi')`, [t]); }
  return { owner, a, b, t };
}

await check("side thread: answers stay out of the main list, counted on the first message, listed in the thread", async () => {
  const { owner, a, t } = await groupOf3();
  await as("authenticated", owner);
  const root = (await one(`select horsegpt.dm_send_ex($1, 'Who needs stalls?') id`, [t])).id;
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_send_v2($1, 'Me, two', '[]'::jsonb, null, null, $2, 'plain', true)`, [t, root]);
  await mustFail(`select horsegpt.dm_send_v2($1, 'x', '[]'::jsonb, null, null, null, 'plain', true)`, [t], /HG_BAD_REPLY/);
  const main = await rows(`select * from horsegpt.dm_thread_messages($1)`, [t]);
  assert(!main.some((m) => m.body === "Me, two"), "thread answer in main list");
  assert(main.find((m) => m.id === root).thread_replies === 1, "thread count wrong");
  const side = await rows(`select * from horsegpt.dm_thread_messages($1, null, null, $2)`, [t, root]);
  assert(side.length === 2 && side.some((m) => m.body === "Me, two"), "side thread wrong");
});

await check("@handle alerts that member even on 'mentions only'; plain messages don't; 'none' gets nothing", async () => {
  const { owner, a, b, t } = await groupOf3();
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_notify_level_set($1, 'mentions')`, [t]);
  await as("authenticated", b);
  await db.query(`select horsegpt.dm_notify_level_set($1, 'none')`, [t]);
  const before = { a: await alerts(a, "new_group_message"), am: await alerts(a, "mention"), bm: await alerts(b, "mention") };
  const text = `@${await handle(a)} and @${await handle(b)} bring halters`;
  await as("authenticated", owner);
  await db.query(`select horsegpt.dm_send_ex($1, 'plain note')`, [t]);
  await db.query(`select horsegpt.dm_send_ex($1, $2)`, [t, text]);
  assert(await alerts(a, "new_group_message") === before.a, "mentions-only member got a plain alert");
  assert(await alerts(a, "mention") === before.am + 1, "mention alert missing");
  assert(await alerts(b, "mention") === before.bm, "'none' member alerted");
  await as("authenticated", a);
  assert((await one(`select horsegpt.dm_notify_level($1) l`, [t])).l === "mentions", "level not kept");
});

await check("@all reaches every member of a group chat; outsiders' handles are never mentioned", async () => {
  const { owner, a, b, t } = await groupOf3();
  const out = await member();
  const text = `@all meeting moved; @${await handle(out)} too`;
  await as("authenticated", owner);
  const id = (await one(`select horsegpt.dm_send_ex($1, $2) id`, [t, text])).id;
  await asOwner();
  const ms = await rows(`select horsegpt.user_of_link(link_id) u, kind from horsegpt_lockbox.dm_mentions where message_id = $1`, [id]);
  const us = ms.map((m) => m.u);
  assert(us.includes(a) && us.includes(b) && !us.includes(out) && !us.includes(owner), `mentions wrong ${JSON.stringify(ms)}`);
  await as("authenticated", owner);
  assert((await rows(`select * from horsegpt.dm_mention_choices($1)`, [t])).length === 2, "mention choices wrong");
});

await check("typing and online: Admin default until the member chooses; live channel only for members", async () => {
  const { a, t } = await groupOf3();
  const out = await member();
  await as("authenticated", a);
  let p = await one(`select * from horsegpt.dm_chat_prefs()`);
  assert(p.show_typing === true && p.show_online === true, "defaults wrong");
  await db.query(`select horsegpt.dm_chat_prefs_set(false, true)`);
  p = await one(`select * from horsegpt.dm_chat_prefs()`);
  assert(p.show_typing === false && p.show_online === true, "choice not kept");
  assert((await one(`select horsegpt.dm_realtime_ok($1) ok`, [`dm:${t}`])).ok === true, "member refused");
  assert((await one(`select horsegpt.dm_realtime_ok('dm:nope') ok`)).ok === false, "bad topic allowed");
  await as("authenticated", out);
  assert((await one(`select horsegpt.dm_realtime_ok($1) ok`, [`dm:${t}`])).ok === false, "outsider allowed on live channel");
});

await check("1:1 mute now holds back the alert", async () => {
  const [a, b] = [await member(), await member()];
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  await db.query(`select horsegpt.dm_send_ex($1, 'first')`, [t]);
  await as("authenticated", b);
  await db.query(`select horsegpt.dm_member_prefs_set($1, now() + interval '1 day', null, null)`, [t]);
  const n = await alerts(b, "new_message");
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_send_ex($1, 'second')`, [t]);
  assert(await alerts(b, "new_message") === n, "muted member alerted");
});

await finish();
