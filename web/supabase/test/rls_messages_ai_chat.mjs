// Messages M14 / W29 (20261219128000_horsegpt_messages_ai_chat.sql): Catch me up reads unread words only for the
// member who asks and only after they turned it on; "No AI in this chat" stops summaries and translation for everyone;
// only a chat admin marks a group; the Admin default flips the starting choice.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_ai_chat.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember } from "./harness/profiles_social-helpers.mjs";
import { makeGroup, joinActive } from "./harness/wave5_groups-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const member = async (extra) => { await asOwner(); return newMember(extra); };
async function club() {
  const [owner, a, out] = [await member(), await member(), await member()];
  const g = await makeGroup(owner, "AI Club", "open");
  await joinActive(g.id, a);
  const t = {};
  for (const who of [owner, a]) { await as("authenticated", who); t.id = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t; }
  await asOwner();
  await db.query(`update horsegpt_lockbox.dm_members set last_read_at = now() - interval '1 hour' where thread_id = $1`, [t.id]);
  return { owner, a, out, t: t.id };
}

await check("Catch me up: off until the member turns it on; then only their unread words, never their own", async () => {
  const { owner, a, out, t } = await club();
  await as("authenticated", owner);
  await db.query(`select horsegpt.dm_send_ex($1, 'Vet comes at nine', '[]'::jsonb)`, [t]);
  await as("authenticated", a);
  await mustFail(`select * from horsegpt.dm_unread_for_summary($1)`, [t], /HG_SUMMARIES_OFF/);
  await db.query(`select horsegpt.dm_ai_prefs_set(true)`);
  const got = await rows(`select * from horsegpt.dm_unread_for_summary($1)`, [t]);
  assert(got.length === 1 && got[0].body === "Vet comes at nine", `unread wrong ${JSON.stringify(got)}`);
  const st = await one(`select * from horsegpt.dm_catch_up_state($1)`, [t]);
  assert(st.unread === 1 && st.offer && st.summaries_on && st.ai_ok, `state wrong ${JSON.stringify(st)}`);
  await as("authenticated", out);
  await db.query(`select horsegpt.dm_ai_prefs_set(true)`);
  await mustFail(`select * from horsegpt.dm_unread_for_summary($1)`, [t], /HG_NO_AI/);
});

await check("No AI in this chat: only a chat admin marks a group; then summaries and translation stop for everyone", async () => {
  const { owner, a, t } = await club();
  await as("authenticated", owner);
  const m = (await one(`select horsegpt.dm_send_ex($1, 'Hay delivery Friday', '[]'::jsonb) id`, [t])).id;
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_ai_prefs_set(true)`);
  assert((await rows(`select * from horsegpt.dm_message_texts($1)`, [[m]])).length === 1, "translation read failed before");
  await mustFail(`select horsegpt.dm_no_ai_set($1, true)`, [t], /HG_NOT_ALLOWED/);
  await as("authenticated", owner);
  await db.query(`select horsegpt.dm_no_ai_set($1, true)`, [t]);
  await as("authenticated", a);
  assert((await rows(`select * from horsegpt.dm_message_texts($1)`, [[m]])).length === 0, "translation read a No AI chat");
  await mustFail(`select * from horsegpt.dm_unread_for_summary($1)`, [t], /HG_NO_AI/);
  assert((await one(`select horsegpt.dm_ai_ok($1) ok`, [t])).ok === false, "dm_ai_ok still true");
});

await check("Admin default: members who never chose start with Catch me up on when the switch is on", async () => {
  const x = await member();
  await as("authenticated", x);
  assert((await one(`select * from horsegpt.dm_ai_prefs()`)).summaries_on === false, "default should start off");
  await asOwner();
  await db.query(`update horsegpt.feature_switches set enabled = true where key = 'messages_ai_summaries_member_default'`);
  await as("authenticated", x);
  const p = await one(`select * from horsegpt.dm_ai_prefs()`);
  assert(p.summaries_on === true && p.chosen === false, `default not applied ${JSON.stringify(p)}`);
  await asOwner();
  await db.query(`update horsegpt.feature_switches set enabled = false where key = 'messages_ai_summaries_member_default'`);
});

await finish();
