// Notices for new results, a Coggins running out and a page that may be yours, and the emails members ticked (migration 20261224199000).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_member_alerts.mjs
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one, rows } from "./harness/wave4-helpers.mjs";

const MY_NAME = "Test Rider";
const daily = async () => { await asOwner(); return (await one(`select horsegpt.run_member_alerts() n`)).n; };
const got = async (uid, kind) => { await asOwner(); return rows(`select title, link, category from horsegpt.notifications where user_id = $1 and kind = $2`, [uid, kind]); };
const horse = async (owner, name = "Dusty") => { await asOwner(); return (await one(`insert into horsegpt.animals (owner_id, name) values ($1, $2) returning id`, [owner, name])).id; };
const coggins = async (animal, owner, runsOutIn, takenAgo = 300) => {
  await asOwner();
  await db.query(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, expires_on, created_by)
    values ($1, 'travel', 'coggins', current_date - $3::int, current_date + $4::int, $2)`, [animal, owner, takenAgo, runsOutIn]);
};

await check("a Coggins running out is told once at 30 days and once more at 7, from the newest test only", async () => {
  const [ann, bob, cat] = [await member(), await member(), await member()];
  await coggins(await horse(ann), ann, 20);
  await coggins(await horse(cat), cat, 60);
  const renewed = await horse(bob);
  await coggins(renewed, bob, 5);
  await coggins(renewed, bob, 360, 1);
  await daily(); await daily();
  const first = await got(ann, "coggins_running_out");
  assert(first.length === 1 && /^Dusty's Coggins runs out /.test(first[0].title) && first[0].category === "reminders", JSON.stringify(first));
  assert((await got(cat, "coggins_running_out")).length === 0 && (await got(bob, "coggins_last_call")).length === 0, "too early, or an old test counted");
  await db.query(`update horsegpt.care_records set expires_on = current_date + 6 where created_by = $1`, [ann]);
  await daily(); await daily();
  assert((await got(ann, "coggins_last_call")).length === 1 && (await got(ann, "coggins_running_out")).length === 1, "the second notice");
});

await check("a member who turned reminders off is told nothing", async () => {
  const ann = await member();
  await coggins(await horse(ann), ann, 20);
  await as("authenticated", ann);
  await db.query(`insert into horsegpt.notification_prefs (category, in_app, email) values ('reminders', false, false)`);
  await daily();
  assert((await got(ann, "coggins_running_out")).length === 0, "told anyway");
});

await check("an unclaimed rider page with the member's exact name is pointed out once, and nothing is claimed", async () => {
  const [ann, importer] = [await member(), await member()];
  await asOwner();
  await db.query("set local session_replication_role = replica");
  const page = async (name, hidden = null) => (await one(`insert into horsegpt.profiles (kind, name, slug, owner_id, visibility, claim_status, hidden_at)
    values ('rider', $1, 'p-' || gen_random_uuid(), $2, 'members', 'unclaimed', $3) returning id`, [name, importer, hidden])).id;
  const mine = await page(MY_NAME);
  await page("Tess Rider"); await page(MY_NAME, new Date());
  await db.query("set local session_replication_role = origin");
  await daily(); await daily();
  const told = await got(ann, "page_may_be_yours");
  assert(told.length === 1, JSON.stringify(told));
  assert((await one(`select claim_status from horsegpt.profiles where id = $1`, [mine])).claim_status === "unclaimed", "it was claimed");
});

async function show({ open = true } = {}) {
  const host = await member();
  await asOwner();
  await db.query("set local session_replication_role = replica");
  const event = (await one(`insert into horsegpt.events (owner_id, name, slug, kind, starts_on, status, show_public) values ($1, 'Fall Classic', 'fall-' || gen_random_uuid(),
    'show', current_date, 'live', true) returning id`, [host])).id;
  const cls = (await one(`insert into horsegpt.classes (event_id, name, show_on_horsegpt) values ($1, 'Open 4D', $2) returning id`, [event, open])).id;
  const run = (animal, rider = null) => db.query(`insert into horsegpt.results (event_id, class_id, animal_id, rider_profile_id, rider_name, horse_name, time_seconds, status, rider_opt_in)
    values ($1, $2, $3, $4, 'Rider', 'Horse', 15.1, 'official', true)`, [event, cls, animal, rider]);
  return { host, event, cls, run, final: async () => { await asOwner(); await db.query("set local session_replication_role = origin"); await db.query(`update horsegpt.classes set status = 'final' where id = $1`, [cls]); } };
}

await check("new results: the horse's owner, people watching the event and followers with alerts on hear once; other followers don't", async () => {
  const [owner, watcher, fan, quiet, rider] = [await member(), await member(), await member(), await member(), await member()];
  const s = await show();
  const animal = await horse(owner);
  await db.query("set local session_replication_role = replica");
  const page = (await one(`insert into horsegpt.profiles (kind, name, slug, owner_id, visibility) values ('rider', 'Pat', 'pat-' || gen_random_uuid(), $1, 'members') returning id`, [rider])).id;
  await s.run(animal, page);
  await db.query(`insert into horsegpt.watches (owner_id, target_kind, event_id, alert_kinds) values ($1, 'event', $2, '{results}')`, [watcher, s.event]);
  await db.query(`insert into horsegpt.follows (follower, target_kind, target_id, alerts) values ($1, 'profile', $3, true), ($2, 'profile', $3, false)`, [fan, quiet, page]);
  await s.final();
  await db.query(`update horsegpt.classes set status = 'results_in' where id = $1`, [s.cls]);
  await db.query(`update horsegpt.classes set status = 'final' where id = $1`, [s.cls]);
  const mine = await got(owner, "new_results");
  assert(mine.length === 1 && mine[0].title === "New results for Dusty at Fall Classic" && mine[0].category === "results_alerts", JSON.stringify(mine));
  for (const who of [watcher, fan, rider]) assert((await got(who, "new_results")).length === 1, "someone who should hear didn't, or heard twice");
  assert((await got(quiet, "new_results")).length === 0, "a follower without alerts was told");
});

await check("results the producer keeps private reach only the horse's owner, until they are shown", async () => {
  const [owner, watcher] = [await member(), await member()];
  const s = await show({ open: false });
  await s.run(await horse(owner));
  await db.query(`insert into horsegpt.watches (owner_id, target_kind, event_id, alert_kinds) values ($1, 'event', $2, '{results}')`, [watcher, s.event]);
  await s.final();
  assert((await got(owner, "new_results")).length === 1 && (await got(watcher, "new_results")).length === 0, "private results were told");
  await db.query(`update horsegpt.classes set show_on_horsegpt = true where id = $1`, [s.cls]);
  assert((await got(watcher, "new_results")).length === 1, "not told once shown");
});

const claim = async () => { await as("service_role"); return rows(`select * from horsegpt.svc_email_claim(50)`); };
const mail = async (uid, minutesAgo = 10, category = "messages") => {
  await asOwner();
  const id = (await one(`select horsegpt.notify($1, $2, 'test_note', 'Hello', 'Body', '/today') id`, [uid, category])).id;
  await db.query(`update horsegpt.notifications set created_at = now() - make_interval(mins => $2) where id = $1`, [id, minutesAgo]);
  return id;
};
const state = async (id) => { await asOwner(); return (await one(`select email_state from horsegpt.notifications where id = $1`, [id])).email_state; };

await check("an email goes out once, after the wait, only for kinds with Email on, and not when it was read", async () => {
  const uid = await member();
  const [due, early, read, off] = [await mail(uid), await mail(uid, 1), await mail(uid), await mail(uid, 10, "follows")];
  await db.query(`update horsegpt.notifications set read_at = now() where id = $1`, [read]);
  const out = await claim();
  assert(out.length === 1 && out[0].id === due && out[0].email.endsWith("@example.test"), JSON.stringify(out));
  assert((await claim()).length === 0, "handed out twice");
  await db.query(`select horsegpt.svc_email_result($1, 'sent')`, [due]);
  assert(await state(due) === "sent" && await state(early) === "pending" && await state(read) === "none" && await state(off) === "none", "states");
});

await check("an email that couldn't be sent is tried again, then given up; the switch stops them all; the minute check wakes the sender", async () => {
  const uid = await member();
  const id = await mail(uid);
  const tick = async () => { await asOwner(); await db.query(`select set_config('horsegpt.push_woken', '', true)`); return (await one(`select horsegpt.push_tick() t`)).t; };
  assert(await tick() !== "idle", "nobody was woken");
  assert((await claim()).length === 1 && await tick() === "idle", "asked again too soon");
  await db.query(`update horsegpt.notifications set email_next_at = now() where id = $1`, [id]);
  assert((await claim()).length === 1, "not tried again");
  await asOwner();
  await db.query(`update horsegpt.notifications set created_at = now() - interval '2 days', email_next_at = null where id = $1`, [id]);
  assert((await claim()).length === 0 && await state(id) === "failed", "not given up");
  await mail(uid);
  await db.query(`update horsegpt.system_settings set value = '"off"' where key = 'notice_emails'`);
  assert((await claim()).length === 0 && await tick() === "idle", "sent while off");
});

await check("members can't run the sender's or the daily functions", async () => {
  await as("authenticated", await member());
  for (const f of ["svc_email_claim(5)", "svc_email_result(gen_random_uuid(), 'sent')", "run_member_alerts()", "new_result_listeners(null, null)"]) await mustFail(`select horsegpt.${f}`, [], /permission denied/);
});

await finish();
