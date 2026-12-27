// Database tests for messages set for later: the timed jobs send them once, near their time, by the rules of that moment.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_later.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, count, member, linkParent, page } from "./harness/profiles_social-helpers.mjs";
import { flag, follow, friends, groupOf, rows, setting, teenAccount } from "./harness/messages-helpers.mjs";

const set = (who, chat, body, repeats = "none", kind = "send") => rows(who, `select horsegpt.msg_later_add($1, $2, $3, now() + interval '1 hour', $4) as id`, [chat, kind, body, repeats]).then((r) => r[0].id);
/** Moves its time to this long ago, as if the clock had gone past it. */
const due = async (id, ago = "1 minute") => { await asOwner(); await db.query(`update horsegpt_lockbox.msg_later set due_at = now() - $2::interval where id = $1`, [id, ago]); };
/** What /api/cron/reminders asks, with the site's own key and nobody signed in. */
const round = async () => { await as("service_role", null); const { n } = await one(`select horsegpt.msg_later_round() as n`); await asOwner(); return n; };
const state = async (who) => (await rows(who, `select horsegpt.msg_later_state() as s`))[0].s;
const row = async (id) => { await asOwner(); return one(`select status, why, due_at, due_at > now() as ahead from horsegpt_lockbox.msg_later where id = $1`, [id]); };
const sent = async (body) => {
  await asOwner();
  return count(`select (select count(*) from horsegpt_lockbox.dm_messages where body = $1) + (select count(*) from horsegpt_lockbox.group_messages where body = $1)
    + (select count(*) from horsegpt.barn_messages where body = $1) n`, [body]);
};
const told = async (who) => { await asOwner(); return count(`select count(*) n from horsegpt.notifications where user_id = $1 and kind = 'message_not_sent'`, [who]); };
const stopped = async (id, who, words, why) => {
  assert((await sent(words)) === 0, `it went out: ${words}`);
  const r = await row(id);
  assert(r.status === "failed" && why.test(r.why), JSON.stringify(r));
  assert((await told(who)) === 1, "the sender wasn't told");
};

await check("the timed job sends a due message once, with nobody signed in, and not before its time", async () => {
  const { a, chat } = await friends();
  const [now, later] = [await set(a, chat, "Gate code is on the board"), await set(a, chat, "Not yet")];
  await due(now);
  assert((await round()) === 1, "not one");
  assert((await round()) === 0, "again");
  assert((await sent("Gate code is on the board")) === 1 && (await sent("Not yet")) === 0, "sent twice or early");
  assert((await row(now)).status === "done" && (await row(later)).status === "waiting", "wrong state");
});

await check("only the site's own key may run the round", async () => {
  await asOwner();
  const who = await member();
  await as("authenticated", who);
  await mustFail(`select horsegpt.msg_later_round()`, [], /permission denied/);
  await mustFail(`select * from horsegpt_lockbox.msg_later_timer`, [], /permission denied/);
  await as("anon", null);
  await mustFail(`select horsegpt.msg_later_state()`, [], /permission denied/);
});

await check("the screens promise a time only while the schedule runs", async () => {
  await asOwner();
  const who = await member();
  assert((await state(who)) === "waits", "promised before the first round");
  await rows(who, `select horsegpt.msg_later_run()`);
  assert((await state(who)) === "waits", "someone opening Messages counted as the schedule");
  await round();
  assert((await state(who)) === "timed", "not seen");
  await asOwner();
  await db.query(`update horsegpt_lockbox.msg_later_timer set ran_at = now() - interval '21 minutes'`);
  assert((await state(who)) === "waits", "a stopped schedule still promises");
  await flag("message_schedule", false);
  assert((await state(who)) === "off", "the switch");
});

await check("a cancelled one never goes out", async () => {
  const { a, chat } = await friends();
  const id = await set(a, chat, "Never mind this");
  await rows(a, `select horsegpt.msg_later_cancel($1)`, [id]);
  await due(id);
  assert((await round()) === 0 && (await sent("Never mind this")) === 0, "it went out");
});

await check("blocked since: not sent, either way round", async () => {
  for (const way of ["them", "me"]) {
    const { a, b, chat } = await friends();
    const words = `After the block by ${way}`, id = await set(a, chat, words);
    await rows(way === "them" ? b : a, `insert into horsegpt.blocks (blocked) values ($1)`, [way === "them" ? a : b]);
    await due(id);
    await round();
    await stopped(id, a, words, /HG_DM_NOT_ALLOWED: unavailable/);
  }
});

await check("no longer in the group or on the barn team: not sent", async () => {
  await asOwner();
  const [owner, inGroup, onTeam] = [await member(), await member(), await member()];
  const group = await groupOf(owner, inGroup);
  await asOwner();
  const barn = await page(owner);
  await asOwner();
  await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, invited_by, accepted_at) values ($1, $2, 'staff', $3, now())`, [barn, onTeam, owner]);
  const [x, y] = [await set(inGroup, group, "To the group"), await set(onTeam, barn, "To the barn")];
  await asOwner();
  await db.query(`delete from horsegpt.group_members where group_id = $1 and user_id = $2`, [group, inGroup]);
  await db.query(`delete from horsegpt.barn_members where barn_id = $1 and user_id = $2`, [barn, onTeam]);
  await due(x); await due(y);
  await round();
  await stopped(x, inGroup, "To the group", /HG_NOT_MEMBER/);
  await stopped(y, onTeam, "To the barn", /HG_NOT_MEMBER/);
});

await check("a closed account sends nothing", async () => {
  const { a, chat } = await friends();
  const id = await set(a, chat, "From a closed account");
  await asOwner();
  await db.query("set local session_replication_role = replica");
  await db.query(`update horsegpt.accounts set status = 'closed' where user_id = $1`, [a]);
  await db.query("set local session_replication_role = origin");
  await due(id);
  await round();
  assert((await sent("From a closed account")) === 0 && (await row(id)).status === "failed", "it went out");
});

await check("a teen's rules hold when it is sent: the parent link ended, or the parent turned private or group messages off", async () => {
  const start = async () => {
    await asOwner();
    const [adult, teen, parent] = [await member(), await teenAccount(), await member()];
    await follow(teen, adult);
    await asOwner();
    await linkParent(parent, teen);
    return { adult, teen, parent, chat: (await rows(adult, `select horsegpt.dm_open($1) as id`, [teen]))[0].id };
  };
  const one1 = await start(), toTeen = await set(one1.adult, one1.chat, "Lesson at 4"), byTeen = await set(one1.teen, one1.chat, "I'll be there");
  await asOwner();
  await db.query(`update horsegpt_lockbox.guardian_links set ended_at = now()`);
  await due(toTeen); await due(byTeen);
  await round();
  await stopped(toTeen, one1.adult, "Lesson at 4", /youth_rule/);
  await stopped(byTeen, one1.teen, "I'll be there", /youth_rule/);

  const two = await start(), friend = await (async () => { await asOwner(); return member(); })(), group = await groupOf(two.adult, two.teen, friend);
  const [priv, inGroup] = [await set(two.teen, two.chat, "Private words"), await set(two.teen, group, "Group words")];
  await rows(two.parent, `select horsegpt.guardian_msg_rules_set($1, true, true)`, [two.teen]);
  await due(priv); await due(inGroup);
  await round();
  assert((await sent("Private words")) + (await sent("Group words")) === 0, "it went out");
  for (const id of [priv, inGroup]) assert(/parent_off/.test((await row(id)).why), JSON.stringify(await row(id)));
});

await check("far past its time it isn't sent and the sender is told; a repeating one waits for its next time; a reminder still comes", async () => {
  const { a, chat } = await friends();
  const [once, weekly, note] = [await set(a, chat, "See you at 8"), await set(a, chat, "Weekly feed order", "weekly"), await set(a, chat, "Call the farrier", "none", "remind")];
  for (const id of [once, weekly, note]) await due(id, "50 hours");
  assert((await round()) === 3, "not all looked at");
  assert((await sent("See you at 8")) + (await sent("Weekly feed order")) === 0, "sent two days late");
  const [x, y, z] = [await row(once), await row(weekly), await row(note)];
  assert(x.status === "failed" && /HG_SCHED_LATE/.test(x.why), JSON.stringify(x));
  assert(y.status === "waiting" && y.ahead, JSON.stringify(y));
  assert(z.status === "done", JSON.stringify(z));
  assert((await told(a)) === 2, "not told");
  await setting("scheduled_late_hours", 72);
  const kept = await set(a, chat, "Admin allows three days");
  await due(kept, "50 hours");
  await round();
  assert((await sent("Admin allows three days")) === 1, "Admin's number isn't used");
});

await check("a daily one that missed days goes out once, not once for each day", async () => {
  const { a, chat } = await friends();
  const id = await set(a, chat, "Turn the horses out", "daily");
  await due(id, "73 hours");
  await round(); await round();
  assert((await sent("Turn the horses out")) === 1, "wrong number");
  const r = await row(id);
  assert(r.status === "waiting" && r.ahead && r.why === null, JSON.stringify(r));
});

await check("one that fails doesn't stop the next one", async () => {
  const x = await friends(), y = await friends();
  const [bad, good] = [await set(x.a, x.chat, "Stopped"), await set(y.a, y.chat, "Still goes out")];
  await rows(x.b, `insert into horsegpt.blocks (blocked) values ($1)`, [x.a]);
  await due(bad, "2 minutes"); await due(good);
  assert((await round()) === 2 && (await sent("Still goes out")) === 1, "held up");
});

await check("the watch on timed jobs notices messages nobody sends", async () => {
  const { a, chat } = await friends();
  const id = await set(a, chat, "Stuck");
  const check1 = async () => { await as("service_role", null); await db.query(`select horsegpt.run_jobs_check()`); await asOwner(); };
  await check1();
  await db.query(`update horsegpt.job_watch set first_seen = now() - interval '2 days', moved_at = null where job_name = 'send-later'`);
  await due(id, "2 hours");
  await check1();
  assert((await one(`select state from horsegpt.job_watch where job_name = 'send-later'`)).state === "late", "not noticed");
  await round();
  await check1();
  assert((await one(`select state from horsegpt.job_watch where job_name = 'send-later'`)).state === "ok", "still late");
});

await finish();
