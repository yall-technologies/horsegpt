// Messages change file M8 (20261219117000_horsegpt_messages_actions.sql): edit with history, reply, reactions, pins and
// saved messages; the linked parent and admins see every version; outsiders can't act on a conversation.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_actions.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, birthDate, page } from "./harness/profiles_social-helpers.mjs";
import { makeGroup, joinActive } from "./harness/wave5_groups-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const member = async (extra) => { await asOwner(); return newMember(extra); };
const teen = () => member({ is_18_plus: false, birth_date: birthDate(15) });
async function dmPair(a, b) {
  await as("authenticated", a);
  return (await one(`select horsegpt.dm_open($1) t`, [b])).t;
}
async function setting(key, value) {
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, JSON.stringify(value)]);
}

await check("edit: sender only, 'edited' shows, old text kept for the sender; other member can't edit or read history", async () => {
  const [a, b] = [await member(), await member()];
  const t = await dmPair(a, b);
  const id = (await one(`select horsegpt.dm_send_ex($1, 'Load at 6') id`, [t])).id;
  await db.query(`select horsegpt.dm_edit($1, 'Load at 7')`, [id]);
  await db.query(`select horsegpt.dm_edit($1, 'Load at 7:30')`, [id]);
  const hist = await rows(`select * from horsegpt.dm_message_history($1)`, [id]);
  assert(hist.length === 2 && hist[0].old_body === "Load at 6" && hist[1].old_body === "Load at 7", "history wrong");
  await as("authenticated", b);
  await mustFail(`select horsegpt.dm_edit($1, 'hacked')`, [id], /Message not found/);
  assert((await rows(`select * from horsegpt.dm_message_history($1)`, [id])).length === 0, "other member read history");
  const m = (await rows(`select * from horsegpt.dm_thread_messages($1)`, [t]))[0];
  assert(m.body === "Load at 7:30" && m.edited === true, "edited flag wrong");
});

await check("edit window from Admin: closed edits refused; empty = any time", async () => {
  const [a, b] = [await member(), await member()];
  const t = await dmPair(a, b);
  const id = (await one(`select horsegpt.dm_send_ex($1, 'first') id`, [t])).id;
  await asOwner();
  await db.query(`update horsegpt_lockbox.dm_messages set created_at = now() - interval '2 hours' where id = $1`, [id]);
  await setting("messages_edit_minutes", 15);
  await as("authenticated", a);
  await mustFail(`select horsegpt.dm_edit($1, 'late')`, [id], /HG_EDIT_CLOSED/);
  await setting("messages_edit_minutes", null);
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_edit($1, 'late is fine')`, [id]);
});

await check("linked parent reads every version of an edited message in the teen's chat", async () => {
  const parent = await member();
  const [kid, friend] = [await teen(), await teen()];
  await asOwner();
  await db.query(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
    select p.link_id, c.link_id, now() from horsegpt_lockbox.links p, horsegpt_lockbox.links c where p.user_id = $1 and c.user_id = $2`, [parent, kid]);
  const t = await dmPair(friend, kid);
  const id = (await one(`select horsegpt.dm_send_ex($1, 'meet at the arena') id`, [t])).id;
  await db.query(`select horsegpt.dm_edit($1, 'meet at the gate')`, [id]);
  await as("authenticated", parent);
  const h = await rows(`select * from horsegpt.guardian_teen_dm_message_history($1, $2)`, [kid, id]);
  assert(h.length === 1 && h[0].old_body === "meet at the arena", "parent history wrong");
  const stranger = await member();
  await as("authenticated", stranger);
  await mustFail(`select * from horsegpt.guardian_teen_dm_message_history($1, $2)`, [kid, id], /HG_NOT_PARENT/);
});

await check("reply and reactions: reply shows a preview; any emoji, counted, mine marked; outsider refused", async () => {
  const [a, b, out] = [await member(), await member(), await member()];
  const t = await dmPair(a, b);
  const first = (await one(`select horsegpt.dm_send_ex($1, 'Hay is here') id`, [t])).id;
  await as("authenticated", b);
  await db.query(`select horsegpt.dm_send_v2($1, 'Thanks!', '[]'::jsonb, null, null, $2)`, [t, first]);
  await db.query(`select horsegpt.dm_react($1, '🐴')`, [first]);
  await db.query(`select horsegpt.dm_react($1, '🐴')`, [first]);
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_react($1, '🐴')`, [first]);
  const list = await rows(`select * from horsegpt.dm_thread_messages($1)`, [t]);
  const reply = list.find((m) => m.body === "Thanks!");
  const orig = list.find((m) => m.id === first);
  assert(reply.reply_to === first && reply.reply_body === "Hay is here" && reply.reply_name, "reply preview wrong");
  assert(orig.reactions.length === 1 && orig.reactions[0].count === 2 && orig.reactions[0].mine, "reactions wrong");
  await db.query(`select horsegpt.dm_react($1, '🐴', false)`, [first]);
  await as("authenticated", out);
  await mustFail(`select horsegpt.dm_react($1, '👍')`, [first], /Message not found/);
  await mustFail(`select horsegpt.dm_send_v2($1, 'x', '[]'::jsonb, null, null, $2)`, [t, first], /HG_BAD_REPLY|Thread not found/);
});

await check("pins: everyone in a group sees them, Admin cap holds; page channel pins are team only", async () => {
  const [owner, rider] = [await member(), await member()];
  const g = await makeGroup(owner, "Pin Club", "open");
  await joinActive(g.id, rider);
  await as("authenticated", owner);
  const gt = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t;
  const m1 = (await one(`select horsegpt.dm_send_ex($1, 'Rules') id`, [gt])).id;
  const m2 = (await one(`select horsegpt.dm_send_ex($1, 'Schedule') id`, [gt])).id;
  await setting("messages_pins_per_chat", 1);
  await as("authenticated", rider);
  await db.query(`select horsegpt.dm_pin($1)`, [m1]);
  await mustFail(`select horsegpt.dm_pin($1)`, [m2], /HG_PIN_LIMIT/);
  await as("authenticated", owner);
  assert((await rows(`select * from horsegpt.dm_pins($1)`, [gt])).length === 1, "pin not seen");
  const pid = await page(owner);
  await as("authenticated", rider);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('profile', $1)`, [pid]);
  await as("authenticated", owner);
  const up = await one(`select * from horsegpt.page_update_send($1, 'Show moved')`, [pid]);
  await asOwner();
  const upd = (await rows(`select id from horsegpt_lockbox.dm_messages where thread_id = (select id from horsegpt_lockbox.dm_threads where page_id = $1 and kind = 'page_channel')`, [pid]))[0]?.id;
  assert(up && upd, "page update missing");
  await as("authenticated", rider);
  await mustFail(`select horsegpt.dm_pin($1)`, [upd], /HG_NOT_TEAM/);
});

await check("saved messages: mine only, and gone from my list when I lose access", async () => {
  const [a, b] = [await member(), await member()];
  const t = await dmPair(a, b);
  const id = (await one(`select horsegpt.dm_send_ex($1, 'Vet number 555') id`, [t])).id;
  await as("authenticated", b);
  await db.query(`select horsegpt.dm_save($1)`, [id]);
  assert((await rows(`select * from horsegpt.dm_saved_list()`)).length === 1, "saved missing");
  assert((await rows(`select * from horsegpt.dm_thread_messages($1)`, [t]))[0].saved, "saved flag missing");
  await as("authenticated", a);
  assert((await rows(`select * from horsegpt.dm_saved_list()`)).length === 0, "other member sees my saved");
  await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [a, b]);
  await as("authenticated", b);
  assert((await rows(`select * from horsegpt.dm_saved_list()`)).length === 0, "blocked sender's message still listed");
});

await finish();
