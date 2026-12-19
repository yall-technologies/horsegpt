// Messages change file M3 (20261219112000_horsegpt_messages_thread_kinds.sql): one message store for direct, group and
// team chats; inbox tabs; each member's mute, pin and archive; the phone-made id stops double sends.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_kinds.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member, minor, makeGroup, joinActive, block } from "./harness/wave5_groups-helpers.mjs";
import { page } from "./harness/profiles_social-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const inbox = async (who, box) => { await as("authenticated", who); return rows(`select * from horsegpt.dm_inbox_ex($1)`, [box]); };
const send = async (who, t, body, cid = null) => {
  await as("authenticated", who);
  return (await one(`select horsegpt.dm_send_ex($1, $2, '[]', null, $3) id`, [t, body, cid])).id;
};

await check("group chat: members open one shared chat, write and read with names; outsiders cannot", async () => {
  const owner = await member();
  const rider = await member();
  const outsider = await member();
  const g = await makeGroup(owner, "Kinds Test Club", "open");
  await joinActive(g.id, rider);
  await as("authenticated", owner);
  const t = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t;
  await as("authenticated", rider);
  assert((await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t === t, "two chats for one group");
  await send(owner, t, "Ride Saturday at nine");
  await send(rider, t, "I'll be there");
  await as("authenticated", rider);
  const msgs = await rows(`select * from horsegpt.dm_messages_ex($1)`, [t]);
  assert(msgs.length === 2 && msgs.some((m) => m.mine) && msgs.every((m) => m.sender_name), "group messages wrong");
  const tabs = await inbox(rider, "groups");
  assert(tabs.length === 1 && tabs[0].kind === "group" && tabs[0].title === "Kinds Test Club", "groups tab wrong");
  assert((await inbox(rider, "chats")).length === 0, "group chat in the Chats tab");
  await as("authenticated", rider);
  const info = await one(`select * from horsegpt.dm_thread_info($1)`, [t]);
  assert(info.kind === "group" && info.title === "Kinds Test Club" && info.member_count >= 2, "group header wrong");
  assert((await rows(`select * from horsegpt.dm_thread_card($1)`, [t])).length === 0, "1:1 card shown for a group chat");
  await as("authenticated", outsider);
  await mustFail(`select horsegpt.dm_group_open($1)`, [g.id], /HG_NOT_MEMBER/);
  assert((await rows(`select * from horsegpt.dm_messages_ex($1)`, [t])).length === 0, "outsider reads group chat");
  assert((await rows(`select * from horsegpt.dm_thread_info($1)`, [t])).length === 0, "outsider reads group header");
  await mustFail(`select horsegpt.dm_send_ex($1, 'hi')`, [t], /Thread not found/);
  await mustFail(`select horsegpt.dm_send($1, 'hi')`, [t], /Thread not found/);
});

await check("group chat with a minor is allowed (the private-message rule is for 1:1 only)", async () => {
  const owner = await member();
  const kid = await minor();
  const g = await makeGroup(owner, "Youth Kinds Club", "open");
  await joinActive(g.id, kid);
  await as("authenticated", owner);
  const t = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t;
  await send(owner, t, "Practice moved to four");
  await send(kid, t, "Thanks");
});

await check("team chat: page owner and active team only", async () => {
  const owner = await member();
  const staff = await member();
  const stranger = await member();
  const pid = await page(owner);
  await asOwner();
  const sno = (await one(`select member_no from horsegpt.accounts where user_id = $1`, [staff])).member_no;
  await as("authenticated", owner);
  await db.query(`select horsegpt.team_add_member($1, $2, 'staff')`, [pid, sno]);
  await as("authenticated", staff);
  await mustFail(`select horsegpt.dm_team_open($1)`, [pid], /HG_NOT_MEMBER/);
  await db.query(`select horsegpt.team_accept($1)`, [pid]);
  const t = (await one(`select horsegpt.dm_team_open($1) t`, [pid])).t;
  await send(staff, t, "Fed and watered");
  await as("authenticated", owner);
  assert((await one(`select horsegpt.dm_team_open($1) t`, [pid])).t === t, "two team chats");
  assert((await rows(`select * from horsegpt.dm_messages_ex($1)`, [t])).length === 1, "owner can't read team chat");
  await as("authenticated", stranger);
  await mustFail(`select horsegpt.dm_team_open($1)`, [pid], /HG_NOT_MEMBER/);
});

await check("phone-made id: a repeat send returns the first message and adds nothing", async () => {
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  const cid = randomUUID();
  const first = await send(a, t, "Hay delivery at noon", cid);
  const again = await send(a, t, "Hay delivery at noon", cid);
  assert(first === again, "repeat made a second message");
  await as("authenticated", a);
  assert((await rows(`select * from horsegpt.dm_messages_ex($1)`, [t])).length === 1, "double send");
  await as("authenticated", b);
  const theirs = await rows(`select * from horsegpt.dm_messages_ex($1)`, [t]);
  assert(theirs[0].client_id === null, "other member sees the sender's phone id");
});

await check("direct chats stay 1:1: dm_open never returns a group chat; minor rule still applies to direct", async () => {
  const a = await member();
  const b = await member();
  const kid = await minor();
  const g = await makeGroup(a, "Pair Club", "open");
  await joinActive(g.id, b);
  await as("authenticated", a);
  const gt = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t;
  await as("authenticated", b);
  await db.query(`select horsegpt.dm_group_open($1)`, [g.id]);
  await as("authenticated", a);
  const dt = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  assert(dt !== gt, "dm_open reused the group chat");
  await mustFail(`select horsegpt.dm_open($1)`, [kid], /youth_rule/);
  assert((await rows(`select * from horsegpt.dm_inbox('main')`)).every((r) => r.thread_id !== gt), "group chat in old inbox");
});

await check("mute, pin and archive are each member's own; archived moves to the Archived tab", async () => {
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  await send(a, t, "hello");
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_member_prefs_set($1, now() + interval '1 hour', true, false)`, [t]);
  let row = (await inbox(a, "chats"))[0];
  assert(row.muted && row.pinned && !row.archived, "prefs not saved");
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_member_prefs_set($1, null, null, true)`, [t]);
  assert((await inbox(a, "chats")).length === 0 && (await inbox(a, "archived")).length === 1, "archive tab wrong");
  row = (await inbox(b, "requests"))[0];
  assert(row && !row.muted && !row.pinned && !row.archived, "one member's prefs changed the other's");
  const stranger = await member();
  await as("authenticated", stranger);
  await mustFail(`select horsegpt.dm_member_prefs_set($1, null, true, null)`, [t], /Thread not found/);
});

await check("group limit follows the admin setting; blocked senders are hidden in group chats", async () => {
  const owner = await member();
  const rider = await member();
  const g = await makeGroup(owner, "Limit Club", "open");
  await joinActive(g.id, rider);
  await as("authenticated", owner);
  const t = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t;
  await send(rider, t, "from the rider");
  await block(owner, rider);
  await as("authenticated", owner);
  assert((await rows(`select * from horsegpt.dm_messages_ex($1)`, [t])).length === 0, "blocked sender shown");
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '1'::jsonb where key = 'messages_group_daily_send_limit'`);
  try {
    await send(owner, t, "one");
    await as("authenticated", owner);
    await mustFail(`select horsegpt.dm_send_ex($1, 'two')`, [t], /HG_RATE_LIMIT/);
  } finally {
    await asOwner();
    await db.query(`update horsegpt.system_settings set value = '200'::jsonb where key = 'messages_group_daily_send_limit'`);
  }
});

await finish();
