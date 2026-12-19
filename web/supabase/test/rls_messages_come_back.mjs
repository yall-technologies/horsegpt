// Messages M18 / W33 (20261219132000_horsegpt_messages_come_back.sql): streaks (two people a day, restore window from
// Admin), notes (who sees them), private contact notes, birthday nudges for friends only, and a year recap that holds
// counts only, never message text.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_come_back.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember } from "./harness/profiles_social-helpers.mjs";

const member = async () => { await asOwner(); return newMember(); };
const open = async (from, to) => { await as("authenticated", from); return (await one(`select horsegpt.dm_open($1) t`, [to])).t; };
const say = async (who, t, text) => { await as("authenticated", who); return (await one(`select horsegpt.dm_send($1, $2) id`, [t, text])).id; };
const follow = async (who, target) => { await as("authenticated", who); await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [target]); };
const streak = async (who, t) => { await as("authenticated", who); return (await db.query(`select * from horsegpt.dm_streaks_for($1)`, [[t]])).rows[0]; };

await check("streaks: a day counts when both write; restore inside the window only; Admin can widen it; hidden per member", async () => {
  const [a, b] = [await member(), await member()];
  const t = await open(a, b);
  await say(a, t, "Hauling at six");
  assert(!(await streak(a, t)), "one person counted as a streak day");
  await say(b, t, "See you there");
  assert((await streak(a, t)).count === 1, "streak not started");
  await asOwner();
  await db.query(`update horsegpt_lockbox.dm_streaks set count = 5, last_day = horsegpt.dm_today() - 8 where thread_id = $1`, [t]);
  assert((await streak(a, t)).restorable === false, "restorable after 8 days with 7");
  await mustFail(`select horsegpt.dm_streak_restore($1)`, [t], /HG_STREAK_TOO_LATE/);
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '14'::jsonb where key = 'messages_streak_restore_days'`);
  await as("authenticated", a);
  assert((await one(`select horsegpt.dm_streak_restore($1) n`, [t])).n === 5, "restore after widening failed");
  assert((await streak(a, t)).alive, "restored streak not alive");
  await db.query(`select horsegpt.dm_streaks_hide_set(true)`);
  assert(!(await streak(a, t)), "hidden streak still shows");
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '7'::jsonb where key = 'messages_streak_restore_days'`);
});

await check("notes: public by default, followers-only kept to followers; contact notes are mine alone", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_note_set('At the show till Sunday')`);
  await follow(b, a);
  await as("authenticated", b);
  assert((await db.query(`select * from horsegpt.notes_row()`)).rows.some((r) => r.user_id === a), "follower misses public note");
  await as("authenticated", c);
  assert((await db.query(`select 1 from horsegpt.member_notes where user_id = $1`, [a])).rows.length === 1, "public note hidden from a member");
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_note_set('Mare foaled', 'followers')`);
  await as("authenticated", c);
  assert((await db.query(`select 1 from horsegpt.member_notes where user_id = $1`, [a])).rows.length === 0, "followers note leaked");
  await as("authenticated", b);
  await db.query(`select horsegpt.contact_note_set($1, 'owes for two rounds of hay')`, [c]);
  assert((await one(`select horsegpt.contact_note_get($1) n`, [c])).n === "owes for two rounds of hay", "contact note lost");
  await as("authenticated", a);
  assert((await one(`select horsegpt.contact_note_get($1) n`, [c])).n === null, "contact note leaked");
});

await check("birthdays: friends who share get a nudge; one-way followers don't", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  await as("authenticated", a);
  const today = (await one(`select extract(month from horsegpt.dm_today())::int m, extract(day from horsegpt.dm_today())::int d`));
  await db.query(`select horsegpt.birthday_set($1, $2, true)`, [today.m, today.d]);
  await mustFail(`select horsegpt.birthday_set(2, 30, true)`, [], /HG_BAD_DATE/);
  await follow(a, b); await follow(b, a); await follow(c, a);
  await as("authenticated", b);
  assert((await db.query(`select * from horsegpt.birthday_nudges()`)).rows.some((r) => r.id === a), "friend missed nudge");
  await as("authenticated", c);
  assert(!(await db.query(`select * from horsegpt.birthday_nudges()`)).rows.some((r) => r.id === a), "one-way follower got nudge");
});

await check("year recap: counts only; no message text anywhere in recap_counts", async () => {
  const [a, b] = [await member(), await member()];
  const t = await open(a, b);
  await say(a, t, "Secret gate code 7731");
  await as("authenticated", a);
  const year = (await one(`select extract(year from now())::int y`)).y;
  await db.query(`select horsegpt.dm_recap_build($1)`, [year]);
  const r = (await one(`select horsegpt.dm_recap_get($1) r`, [year])).r;
  assert(r.messages_sent >= 1 && r.top_chats[0].thread_id === t, "recap counts wrong");
  await asOwner();
  const raw = (await db.query(`select r::text x from horsegpt_lockbox.recap_counts r`)).rows.map((x) => x.x).join(" ");
  assert(!raw.includes("7731") && !raw.includes("Secret"), "message text found in recap_counts");
  await as("authenticated", b);
  assert((await one(`select horsegpt.dm_recap_get($1) r`, [year])).r === null, "someone else's recap readable");
});

await finish();
