// Messages W18 (20261219119000_horsegpt_messages_scheduled.sql): send later (once or repeating), reminders, and the
// job that sends each due message exactly once with every rule checked at send time.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_scheduled.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, birthDate } from "./harness/profiles_social-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const member = async (extra) => { await asOwner(); return newMember(extra); };
async function pair() {
  const [a, b] = [await member(), await member()];
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  await db.query(`select horsegpt.dm_send_ex($1, 'hello')`, [t]);
  return { a, b, t };
}
const due = async (id) => { await asOwner(); await db.query(`update horsegpt_lockbox.dm_scheduled set send_at = now() - interval '1 minute' where id = $1`, [id]); };
const run = async () => { await as("service_role", null); return one(`select * from horsegpt.dm_scheduled_run()`); };
const count = async (t, body) => {
  await asOwner();
  return Number((await one(`select count(*) n from horsegpt_lockbox.dm_messages where thread_id = $1 and body = $2`, [t, body])).n);
};

await check("scheduled message: past time refused; sent once even when the job runs twice; members can't run the job", async () => {
  const { a, t } = await pair();
  await as("authenticated", a);
  await mustFail(`select horsegpt.dm_schedule($1, 'late', now() - interval '1 hour')`, [t], /HG_PAST/);
  const id = (await one(`select horsegpt.dm_schedule($1, 'Feed at 5', now() + interval '1 hour') id`, [t])).id;
  assert((await rows(`select * from horsegpt.dm_scheduled_mine()`)).length === 1, "not listed");
  await mustFail(`select * from horsegpt.dm_scheduled_run()`, [], /permission denied/);
  await due(id);
  const r1 = await run();
  const r2 = await run();
  assert(r1.sent === 1 && r2.sent === 0, `sent ${r1.sent}/${r2.sent}`);
  assert(await count(t, "Feed at 5") === 1, "sent more than once");
});

await check("repeating message moves to the next day; cancel stops it", async () => {
  const { a, t } = await pair();
  await as("authenticated", a);
  const id = (await one(`select horsegpt.dm_schedule($1, 'Daily check', now() + interval '1 hour', 'daily') id`, [t])).id;
  await due(id);
  await run();
  await asOwner();
  const s = await one(`select status, send_at > now() later from horsegpt_lockbox.dm_scheduled where id = $1`, [id]);
  assert(s.status === "waiting" && s.later, "repeat not moved on");
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_schedule_cancel($1)`, [id]);
  assert((await rows(`select * from horsegpt.dm_scheduled_mine()`)).length === 0, "cancelled still listed");
});

await check("receiver blocks the sender later: next send refused, schedule paused with a plain reason (BL-ST-109)", async () => {
  const { a, b, t } = await pair();
  await as("authenticated", a);
  const id = (await one(`select horsegpt.dm_schedule($1, 'Weekly hello', now() + interval '1 hour', 'weekly') id`, [t])).id;
  await asOwner();
  await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [b, a]);
  await due(id);
  const r = await run();
  await as("authenticated", a);
  const s = (await rows(`select * from horsegpt.dm_scheduled_mine()`))[0];
  assert(r.paused === 1 && s.status === "paused" && /unavailable/.test(s.paused_reason), `not paused: ${JSON.stringify(s)}`);
  assert(await count(t, "Weekly hello") === 0, "sent to a member who blocked");
});

await check("the under-18 rule holds at send time too", async () => {
  const adult = await member();
  const teen = await member({ is_18_plus: false, birth_date: birthDate(15) });
  await asOwner();
  const t = (await one(`insert into horsegpt_lockbox.dm_threads default values returning id`)).id;
  await db.query(`insert into horsegpt_lockbox.dm_members (thread_id, link_id)
    select $1, link_id from horsegpt_lockbox.links where user_id in ($2, $3)`, [t, adult, teen]);
  await as("authenticated", adult);
  const id = (await one(`select horsegpt.dm_schedule($1, 'hi kid', now() + interval '1 hour') id`, [t])).id;
  await due(id);
  const r = await run();
  assert(r.paused === 1 && await count(t, "hi kid") === 0, "adult-minor scheduled message went out");
});

await check("reminder on a message alerts me once, never someone else", async () => {
  const { a, b, t } = await pair();
  await as("authenticated", b);
  const m = (await one(`select id from horsegpt.dm_thread_messages($1) limit 1`, [t])).id;
  const r = (await one(`select horsegpt.dm_remind($1, 3) id`, [m])).id;
  assert((await rows(`select * from horsegpt.dm_reminders_mine()`)).length === 1, "reminder not listed");
  await as("authenticated", a);
  assert((await rows(`select * from horsegpt.dm_reminders_mine()`)).length === 0, "other member sees my reminder");
  await asOwner();
  await db.query(`update horsegpt_lockbox.dm_reminders set remind_at = now() - interval '1 minute' where id = $1`, [r]);
  await as("service_role", null);
  const n1 = (await one(`select horsegpt.dm_reminders_run() n`)).n;
  const n2 = (await one(`select horsegpt.dm_reminders_run() n`)).n;
  assert(n1 === 1 && n2 === 0, `reminder fired ${n1}/${n2}`);
  await asOwner();
  assert(Number((await one(`select count(*) n from horsegpt.notifications where user_id = $1 and kind = 'message_reminder'`, [b])).n) === 1, "alert missing");
});

await finish();
