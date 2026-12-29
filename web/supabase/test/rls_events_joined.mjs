// The four functions Events and Entries shares with the apps before it (20261226202950): its lines work, and a member's download holds only what is theirs.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_events_joined.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { enter, follow, must, one, rows, show, signIn } from "./harness/events-helpers.mjs";
import { member } from "./harness/screen_gaps-helpers.mjs";

const MERGE = "select horsegpt.horse_merge($1, $2) ->> 'id' as id";
const horse = async (who) => { await signIn(who); return (await one(`insert into horsegpt.animals (name, visibility) values ('Sample Dusty Echo', 'members') returning id`)).id; };
const mine = async (who) => { await signIn(who); return (await one(`select horsegpt.my_data_export() x`)).x; };
const on = async (id) => { await asOwner(); return one(`select (select count(*)::int from horsegpt.outside_entries where animal_id = $1) outside, (select count(*)::int from horsegpt.entry_requests where to_animal = $1) asked, (select count(*)::int from horsegpt.health_watches where animal_id = $1) watched`, [id]); };
const all = (r, n) => r.outside === n && r.asked === n && r.watched === n;
const outside = async (who, animal) => { await asOwner(); await db.query(`insert into horsegpt.outside_entries (user_id, event_name, starts_on, animal_id) values ($1, 'Sample County Fair', current_date + 9, $2)`, [who, animal]); };
const entry = async (s, who) => { await signIn(who); return (await one(...enter(s.event, [{ class_id: s.cls, horse_name: "Sample One", rider_name: "Sample Rider" }]))).ids[0]; };

await check("two copies put together: an outside entry, a request to ride that copy and a health watch go along, and come back", async () => {
  const s = await show(), me = await member(), kept = await horse(me), copy = await horse(me);
  await outside(me, copy);
  const id = await entry(s, me);
  await asOwner();
  await db.query(`insert into horsegpt.health_watches (animal_id, starts_on, ends_on, checks_a_day, created_by) values ($1, current_date, current_date + 14, 2, $2)`, [copy, me]);
  await db.query(`insert into horsegpt.entry_requests (entry_id, event_id, from_user, kind, to_animal) values ($1, $2, $3, 'horse', $4)`, [id, s.event, me, copy]);
  await signIn(me); const merged = (await one(MERGE, [kept, copy])).id;
  must(all(await on(kept), 1) && all(await on(copy), 0), `after: ${JSON.stringify([await on(kept), await on(copy)])}`);
  await signIn(me); await db.query(`select horsegpt.horse_unmerge($1)`, [merged]);
  must(all(await on(kept), 0) && all(await on(copy), 1), `taken apart: ${JSON.stringify([await on(kept), await on(copy)])}`);
});

await check("a copy in line for a full class isn't put together until its place in line is over", async () => {
  const s = await show(), me = await member(), kept = await horse(me), copy = await horse(me);
  await asOwner();
  const line = (await one(`insert into horsegpt.event_waitlist (event_id, class_id, user_id, animal_id, status) values ($1, $2, $3, $4, 'waiting') returning id`, [s.event, s.cls, me, copy])).id;
  await signIn(me); await mustFail(MERGE, [kept, copy], /HG_BUSY: event_waitlist/);
  await asOwner(); await db.query(`update horsegpt.event_waitlist set status = 'left' where id = $1`, [line]);
  await signIn(me); must((await one(MERGE, [kept, copy])).id, "still stopped");
});

await check("my download holds my event records, names the other person, and leaves out ids and keys", async () => {
  const s = await show(), me = await member(), friend = await member(), stranger = await member();
  await follow(me, friend); await outside(me, null);
  const id = await entry(s, me);
  await asOwner();
  const put = (sql, args) => db.query(sql, args);
  await put(`insert into horsegpt.event_invites (event_id, from_user, to_user) values ($1, $2, $3)`, [s.event, me, friend]);
  await put(`insert into horsegpt.event_partners (entry_id, event_id, from_user, to_user) values ($1, $2, $3, $4)`, [id, s.event, me, friend]);
  await put(`insert into horsegpt.event_payments (event_id, payer_id, amount_cents, stripe_session_id, payment_intent) values ($1, $2, 5000, 'cs_test_sampleJoined', 'pi_sampleJoined')`, [s.event, me]);
  await put(`insert into horsegpt.event_season_budgets (user_id, year, budget_cents) values ($1, 2027, 90000)`, [me]);
  const timer = (await one(`insert into horsegpt.event_timers (event_id, class_id, name, key_hash, paired_by) values ($1, $2, 'Sample timer', 'sample-key-hash', $3) returning id`, [s.event, s.cls, s.owner])).id;
  await put(`insert into horsegpt.timer_reads (timer_id, event_id, class_id, entry_id, ref, kind, seconds) values ($1, $2, $3, $4, 'r1', 'finish', 17.2)`, [timer, s.event, s.cls, id]);
  await put(`insert into horsegpt.run_clips (event_id, entry_id, url, added_by) values ($1, $2, 'https://example.com/clip', $3)`, [s.event, id, s.owner]);
  const x = await mine(me);
  for (const k of ["shows_entered_elsewhere", "event_invites", "team_partners", "event_card_payments", "season_budgets", "my_run_times", "my_run_videos"]) must(x[k]?.length === 1, `mine is missing ${k}: ${JSON.stringify(x[k])}`);
  must(x.event_invites[0].to && !JSON.stringify([x.event_invites, x.team_partners]).includes(friend), "the friend shows by id or not at all");
  must(!JSON.stringify(x).match(/pi_sampleJoined|cs_test_sampleJoined|sample-key-hash/), "a card company id or a key is in it");
  const theirs = await mine(friend);
  must(theirs.event_invites.length === 1 && theirs.team_partners.length === 1 && theirs.event_card_payments.length === 0 && theirs.my_run_times.length === 0, "the friend's side is wrong");
  const office = await mine(s.owner);
  must(office.timers_paired.length === 1 && !("key_hash" in office.timers_paired[0]) && office.my_run_times.length === 0, "the office's timer is wrong");
  const none = await mine(stranger);
  for (const k of ["shows_entered_elsewhere", "event_invites", "team_partners", "event_card_payments", "season_budgets", "timers_paired", "my_run_times", "my_run_videos"]) must(none[k].length === 0, `a stranger's download has ${k}`);
});

await check("nobody can ask for the Events part by itself", async () => {
  const me = await member(); await signIn(me);
  await mustFail(`select horsegpt.events_my_data()`, [], /permission denied/);
  must((await rows(`select 1 from horsegpt.outside_entries`)).length === 0, "a new member sees outside entries");
});

await finish();
