// Messages change file M4 (20261219113000_horsegpt_messages_group_copy.sql): the old group chat page and Messages'
// group chat read the same rows (same ids), both ways, including hides and deletes; barn team notes reach the team chat.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_group_copy.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member, admin, makeGroup, joinActive } from "./harness/wave5_groups-helpers.mjs";
import { page } from "./harness/profiles_social-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
async function groupWithChat() {
  const owner = await member();
  const rider = await member();
  const g = await makeGroup(owner, `Copy Club ${Date.now()}`, "open");
  await joinActive(g.id, rider);
  await as("authenticated", owner);
  const t = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t;
  return { owner, rider, g, t };
}

await check("old group chat send shows in Messages with the same id", async () => {
  const { owner, rider, g, t } = await groupWithChat();
  await as("authenticated", owner);
  const id = (await one(`select horsegpt.group_chat_send($1, 'Trail ride Sunday') id`, [g.id])).id;
  await as("authenticated", rider);
  const msgs = await rows(`select * from horsegpt.dm_messages_ex($1)`, [t]);
  assert(msgs.length === 1 && msgs[0].id === id && msgs[0].body === "Trail ride Sunday", "not in Messages");
});

await check("Messages group send shows on the old group chat page with the same id", async () => {
  const { owner, rider, g, t } = await groupWithChat();
  await as("authenticated", rider);
  const id = (await one(`select horsegpt.dm_send_ex($1, 'Count me in') id`, [t])).id;
  await as("authenticated", owner);
  const old = await rows(`select * from horsegpt.group_chat_messages($1)`, [g.id]);
  assert(old.length === 1 && old[0].id === id, "not on the group chat page");
  assert((await rows(`select * from horsegpt.dm_messages_ex($1)`, [t])).length === 1, "doubled in Messages");
});

await check("an admin hide on the old table hides it in Messages; deletes go both ways", async () => {
  const { owner, rider, g, t } = await groupWithChat();
  await as("authenticated", rider);
  const a = (await one(`select horsegpt.group_chat_send($1, 'first') id`, [g.id])).id;
  const b = (await one(`select horsegpt.dm_send_ex($1, 'second') id`, [t])).id;
  await as("authenticated", owner);
  await db.query(`select horsegpt.report_item('group_message', $1, 'harassment')`, [a]);
  const ad = await admin();
  await as("authenticated", ad);
  const rep = (await rows(`select id, target_id from horsegpt.admin_reports('open')`)).find((r) => r.target_id === a);
  await db.query(`select horsegpt.admin_resolve_report($1, 'hide', 'harassment')`, [rep.id]);
  await as("authenticated", owner);
  assert((await rows(`select * from horsegpt.dm_messages_ex($1)`, [t])).every((m) => m.id !== a), "hidden row still shown in Messages");
  await as("authenticated", rider);
  await db.query(`select horsegpt.dm_delete_message($1)`, [b]);
  await as("authenticated", owner);
  assert((await rows(`select * from horsegpt.group_chat_messages($1)`, [g.id])).every((m) => m.id !== b), "deleted in Messages, still on page");
  await as("authenticated", rider);
  await db.query(`select horsegpt.group_chat_delete($1)`, [a]);
  await asOwner();
  assert((await rows(`select 1 from horsegpt_lockbox.dm_messages where id = $1`, [a])).length === 0, "deleted on page, still in Messages");
});

await check("photo-only and long messages stay in Messages only; the old page is text up to 2000", async () => {
  const { rider, g, t } = await groupWithChat();
  await as("authenticated", rider);
  await db.query(`select horsegpt.dm_send_ex($1, $2)`, [t, "x".repeat(2500)]);
  assert((await rows(`select * from horsegpt.group_chat_messages($1)`, [g.id])).length === 0, "long message broke the old page");
  assert((await rows(`select * from horsegpt.dm_messages_ex($1)`, [t])).length === 1, "long message lost");
});

await check("barn team notes reach the barn page's team chat; notes to one person do not", async () => {
  const owner = await member();
  const pid = await page(owner);
  await asOwner();
  const id = (await one(`insert into horsegpt.barn_messages (barn_id, sender_id, body) values ($1, $2, 'Hand-off: gate latch fixed') returning id`, [pid, owner])).id;
  const other = await member();
  await asOwner();
  const direct = (await one(`insert into horsegpt.barn_messages (barn_id, sender_id, to_user_id, body) values ($1, $2, $3, 'just for you') returning id`, [pid, owner, other])).id;
  await as("authenticated", owner);
  const t = (await one(`select horsegpt.dm_team_open($1) t`, [pid])).t;
  const msgs = await rows(`select * from horsegpt.dm_messages_ex($1)`, [t]);
  assert(msgs.some((m) => m.id === id) && msgs.every((m) => m.id !== direct), "barn note copy wrong");
});

await check("members can't reach the copy record or the copy helpers", async () => {
  const m = await member();
  await as("authenticated", m);
  await mustFail(`select 1 from horsegpt_lockbox.dm_copy_log limit 1`, [], /permission denied/);
  await mustFail(`select horsegpt.dm_mirror_group_row(gen_random_uuid())`, [], /permission denied/);
  await mustFail(`select horsegpt.dm_chat_thread('group', gen_random_uuid())`, [], /permission denied/);
});

await finish();
