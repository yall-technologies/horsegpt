// The site's timed jobs: who can use them, which emails go out, how a rule-book page is looked at, and a paper put back in line.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_site_jobs.mjs
import { as, check, db, finish } from "./harness/rls-harness.mjs";
import { addUpload, admin, asOwner, assert, claim, clearQueue, member } from "./harness/uploads-helpers.mjs";

const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] ?? {})[0];

async function notice(uid, minutesOld, extra = "") {
  return one(`insert into horsegpt.notifications (user_id, category, kind, title, show_in_app, email_state, created_at ${extra ? ", read_at" : ""})
    values ($1, 'messages', 'new_message', 'Hello', true, 'pending', now() - make_interval(mins => $2) ${extra}) returning id`, [uid, minutesOld]);
}
/** Emails have been going out since this many days ago. */
const begun = (days = 9) => db.query("update horsegpt_lockbox.email_start set asked_at = now() - make_interval(days => $1), started_at = now() - make_interval(days => $1)", [days]);
const begin = (ready) => one("select horsegpt.svc_email_begin($1)", [ready]);
const waiting = async (uid) => (await db.query("select s.id from horsegpt.svc_notice_emails(1000) s join horsegpt.notifications n on n.id = s.id where n.user_id = $1", [uid])).rows.map((r) => r.id);

await check("no member, admin or visitor can read the queues or save a job's result", async () => {
  const uid = await admin();
  for (const role of ["authenticated", "anon"]) {
    for (const q of ["select horsegpt.svc_email_begin(true)", "select started_at from horsegpt_lockbox.email_start", "select * from horsegpt.svc_notice_emails(1)", "select * from horsegpt.svc_reminder_emails(1)", "select horsegpt.svc_reminder_email_result(gen_random_uuid(), now(), null)", "select * from horsegpt.svc_rule_pages_due()",
      "select horsegpt.svc_rule_page_read('x', 200, 'a', '')", "select horsegpt.extraction_put_back(gen_random_uuid())"]) {
      await as(role, role === "anon" ? null : uid);
      await db.query("savepoint s");
      const err = await db.query(q).then(() => null, (e) => e.code);
      await db.query("rollback to savepoint s");
      assert(err === "42501", `${role} ran ${q}: ${err}`);
    }
  }
});

await check("a notice is emailed only when unread after the wait and not too old, and once", async () => {
  await begun();
  const uid = await member();
  const good = await notice(uid, 10);
  await notice(uid, 1);
  await notice(uid, 60 * 25);
  await notice(uid, 10, ", now()");
  assert(JSON.stringify(await waiting(uid)) === JSON.stringify([good]), "the wrong notices were picked");
  await db.query("select horsegpt.svc_notice_email_result($1, true)", [[good]]);
  assert((await waiting(uid)).length === 0, "a sent notice came back");
});

await check("the first round sends nothing that was already waiting, and what comes after it goes out", async () => {
  const uid = await member();
  const reminder = (title, minutesOld) => db.query(`insert into horsegpt.care_notifications (user_id, kind, channel, ref_id, title, due_at, status)
    values ($1, 'care_due', 'email', gen_random_uuid(), $2, now() - make_interval(mins => $3), 'due')`, [uid, title, minutesOld]);
  const reminders = async () => (await db.query("select title from horsegpt.svc_reminder_emails(1000) order by title")).rows.map((r) => r.title).join();
  await db.query("update horsegpt_lockbox.email_start set asked_at = null, started_at = null");
  await notice(uid, 23 * 60); await reminder("old", 23 * 60);
  assert((await waiting(uid)).length === 0 && (await reminders()) === "", "something was ready before emails began");
  assert((await begin(false)) === null, "emails began without a key for the email service");
  assert((await waiting(uid)).length === 0, "waiting notices were ready without a key");
  await as("service_role", null);
  assert((await begin(true)) !== null, "emails did not begin");
  await asOwner();
  assert((await waiting(uid)).length === 0 && (await reminders()) === "", "the first round sends old ones");
  // An hour later: one of each since then, beside the old ones.
  await db.query("update horsegpt_lockbox.email_start set started_at = now() - interval '1 hour'");
  await begin(true);
  const fresh = await notice(uid, 30); await reminder("new", 30);
  assert(JSON.stringify(await waiting(uid)) === JSON.stringify([fresh]) && (await reminders()) === "new", "the new ones are not the only ones ready");
});

await check("switching emails off and on again doesn't send what gathered in between", async () => {
  await begun();
  const uid = await member();
  await notice(uid, 60);
  const flip = (v) => db.query("update horsegpt.system_settings set value = to_jsonb($1::text) where key = 'member_emails'", [v]);
  await flip("off");
  assert((await begin(true)) === null, "still begun while off");
  await flip("on");
  await begin(true);
  assert((await waiting(uid)).length === 0, "the pile goes out when emails come back on");
});

await check("one switch stops every reminder and notice email, and a closed account gets none", async () => {
  await begun();
  const uid = await member();
  await notice(uid, 10);
  await db.query("update horsegpt.system_settings set value = '\"off\"' where key = 'member_emails'");
  assert((await waiting(uid)).length === 0, "the switch did nothing");
  for (const word of ["Off", "OFF", "no", "0"]) {
    await db.query("update horsegpt.system_settings set value = to_jsonb($1::text) where key = 'member_emails'", [word]);
    assert((await one("select horsegpt.member_emails_on()")) === false, `"${word}" leaves the emails on`);
  }
  await db.query("update horsegpt.system_settings set value = '\"on\"' where key = 'member_emails'");
  await db.query("select set_config('horsegpt.allow_status_change', 'on', true)");
  await db.query("update horsegpt.accounts set status = 'closed', closed_at = now(), reactivate_until = now() + interval '1 day' where user_id = $1", [uid]);
  assert((await waiting(uid)).length === 0, "a closed account is still emailed");
});

await check("a safety email follows the member's own choice, and the member can stop a date's email", async () => {
  await begun();
  const uid = await member();
  const id = await one(`insert into horsegpt.care_notifications (user_id, kind, channel, ref_id, title, due_at, status)
    values ($1, 'safety', 'email', gen_random_uuid(), 'Not back yet', now(), 'due') returning id`, [uid]);
  const queued = async () => (await db.query("select id from horsegpt.svc_reminder_emails(1000)")).rows.some((r) => r.id === id);
  assert(await queued(), "a watcher with the standard settings gets no email");
  await db.query("insert into horsegpt.notification_prefs (user_id, category, in_app, email) values ($1, 'safety', true, false)", [uid]);
  assert(!(await queued()), "a watcher who turned safety emails off still gets one");
  const event = await one("insert into horsegpt.calendar_events (created_by, area_code, title, starts_at) values ($1, 'calendar', 'Farrier', now() + interval '3 days') returning id", [uid]);
  await as("authenticated", uid);
  const left = async () => Number(await one("select count(*) from horsegpt.event_reminders where event_id = $1", [event]));
  await db.query("select horsegpt.calendar_set_reminders($1, '{60}', 'email')", [event]);
  assert((await left()) === 1, "the reminder was not saved");
  await db.query("select horsegpt.calendar_set_reminders($1, '{}', 'email')", [event]);
  assert((await left()) === 0, "the reminder did not stop");
  await asOwner();
});

await check("a safety email goes ahead of older reminders and notices", async () => {
  await begun();
  const uid = await member();
  const add = (kind, due) => db.query(`insert into horsegpt.care_notifications (user_id, kind, channel, ref_id, title, due_at, status) values ($1, $2, 'email', gen_random_uuid(), $3, now() - $4::interval, 'due')`, [uid, kind, kind, due]);
  await add("care_due", "3 hours"); await add("safety", "1 minute");
  assert((await one("select kind from horsegpt.svc_reminder_emails(1)")) === "safety", "an older reminder went first");
  const note = (category, ago) => db.query("insert into horsegpt.notifications (user_id, category, kind, title, created_at, email_state) values ($1, $2, 'test', $3, now() - $4::interval, 'pending')", [uid, category, category, ago]);
  await note("messages", "3 hours"); await note("safety", "10 minutes");
  assert((await one("select title from horsegpt.svc_notice_emails(1)")) === "safety", "an older notice went first");
});

await check("a rider's call for help is emailed after the not-back-yet email, also when pressed during a run or twice", async () => {
  await begun();
  const [rider, watcher] = [await member(), await member()];
  const ride = await one(`insert into horsegpt_lockbox.safety_checkins (user_id, watcher_ids, expected_back_at, status)
    values ($1, array[$2]::uuid[], now() - interval '1 minute', 'active') returning id`, [rider, watcher]);
  const next = async () => (await db.query("select s.id, s.title, s.due_at::text as due from horsegpt.svc_reminder_emails(1000) s join horsegpt.care_notifications n on n.id = s.id where n.ref_id = $1", [ride])).rows[0];
  const result = (m) => one("select horsegpt.svc_reminder_email_result($1, $2::timestamptz, null)", [m.id, m.due]);
  // One test runs in one transaction, where now() stands still: move the last alert back to stand for time passing.
  const later = () => db.query("update horsegpt.care_notifications set due_at = due_at - interval '1 minute' where ref_id = $1", [ride]);
  const help = async () => { await as("authenticated", rider); await db.query("select horsegpt.safety_alert_now($1)", [ride]); await asOwner(); };
  await db.query("select horsegpt_lockbox.safety_tick()");
  await later();
  const late = await next();
  assert(/not back/.test(late.title), late.title);
  assert(await result(late), "the first email was not marked");
  assert((await next()) === undefined, "a sent email came back");
  await help();
  const first = await next();
  assert(/needs help/.test(first?.title ?? "") && first.due !== late.due, "the call for help is not waiting as a new email");
  await later();
  const sending = await next();
  await help();
  assert(!(await result(sending)), "a press during a run was marked sent without being sent");
  const again = await next();
  assert(again && again.due !== sending.due, "the second press is lost");
  assert(await result(again) && (await next()) === undefined, "the second press was not marked");
});

await check("which notice emails start on is an Admin setting, the member's page shows the same, and their own choice wins", async () => {
  const [fresh, chose] = [await member(), await member()];
  const set = (v) => db.query("update horsegpt.system_settings set value = to_jsonb($1::text) where key = 'notice_emails_start_on'", [v]);
  const shown = async (uid) => {
    await as("authenticated", uid);
    const on = (await db.query("select category from horsegpt.my_notification_prefs() where email order by 1")).rows.map((r) => r.category).join();
    await asOwner();
    return on;
  };
  await db.query("insert into horsegpt.notification_prefs (user_id, category, in_app, email) values ($1, 'messages', true, true)", [chose]);
  assert((await shown(fresh)) === "account,messages,safety", await shown(fresh));
  await set("Safety , account");
  assert((await shown(fresh)) === "account,safety", await shown(fresh));
  const quiet = await one("select horsegpt.notify($1, 'messages', 'new_message', 'Hello')", [fresh]);
  const loud = await one("select horsegpt.notify($1, 'messages', 'new_message', 'Hello')", [chose]);
  const state = (id) => one("select email_state from horsegpt.notifications where id = $1", [id]);
  assert((await state(quiet)) === "none" && (await state(loud)) === "pending", "the setting or the member's choice was ignored");
  await set("none");
  assert((await shown(fresh)) === "" && (await shown(chose)) === "messages", "none left a kind on, or the member's choice was lost");
});

await check("a rule page: first look is quiet, a change or a missing page tells every admin once", async () => {
  const boss = await admin();
  const url = "https://rules.example.test/book";
  await db.query("insert into horsegpt.rulebook_watch_pages (url, why) values ($1, 'test')", [url]);
  const look = (status, hash) => one("select horsegpt.svc_rule_page_read($1, $2, $3, 'words')", [url, status, hash]);
  assert(!(await look(200, "a")) && !(await look(200, "a")), "an unchanged page counted as changed");
  assert(await look(200, "b"), "a change was missed");
  assert(await look(404, null), "a missing page was missed");
  const told = (await db.query("select title from horsegpt.notifications where user_id = $1 and kind = 'rule_page' order by title", [boss])).rows.map((r) => r.title);
  assert(told.join("|") === "A rule-book page changed|A rule-book page is gone", told.join("|"));
  assert(Number(await one("select count(*) from horsegpt.ingest_runs where source_url = $1", [url])) === 4, "looks were not kept");
});

await check("a page that didn't open is tried again tomorrow, and the Imports switch stops the job", async () => {
  const url = "https://rules.example.test/slow";
  await db.query("insert into horsegpt.rulebook_watch_pages (url, why) values ($1, 'test')", [url]);
  const due = async () => (await db.query("select url from horsegpt.svc_rule_pages_due()")).rows.some((r) => r.url === url);
  await db.query("update horsegpt.rulebook_watch_pages set next_check = now() + interval '9 days' where url <> $1", [url]);
  assert(await due(), "a new page was not due");
  await db.query("update horsegpt.ingest_scrapers set enabled = false where slug = 'rulebook_watch'");
  assert(!(await due()), "the switch did not stop it");
  await db.query("update horsegpt.ingest_scrapers set enabled = true where slug = 'rulebook_watch'");
  assert(await due(), "still stopped after the switch went back on");
  await db.query("select horsegpt.svc_rule_page_read($1, 0, null, '')", [url]);
  assert(await one("select next_check <= now() + interval '1 day' from horsegpt.rulebook_watch_pages where url = $1", [url]), "not tried again tomorrow");
  assert(!(await due()), "still due right away");
});

await check("when the AI is down a paper goes back in line with its tries left, and rests first", async () => {
  await clearQueue();
  const up = await addUpload(await member());
  await asOwner();
  // An old paper nobody has looked at yet still gets its rest: the waiting counts from its first try.
  await db.query("update horsegpt.extraction_jobs set created_at = now() - interval '10 days' where upload_id = $1", [up]);
  const job = await claim();
  await as("service_role", null);
  assert(await one("select horsegpt.extraction_put_back($1)", [job.job_id]), "not put back");
  assert(!(await one("select horsegpt.extraction_put_back($1)", [job.job_id])), "put back twice");
  await asOwner();
  const row = (await db.query("select j.status, j.attempts, j.run_after > now() + interval '25 minutes' as rests, u.status as file from horsegpt.extraction_jobs j join horsegpt.uploads u on u.id = j.upload_id where u.id = $1", [up])).rows[0];
  assert(row.status === "queued" && row.attempts === 0 && row.rests && row.file === "queued", JSON.stringify(row));
  assert((await claim()) === undefined, "tried again before it rested");
  // Still stumbling past the Admin time since that first try: each try counts now, and it fails after the last one.
  await db.query("update horsegpt.extraction_jobs set ai_down_since = now() - interval '73 hours' where id = $1", [job.job_id]);
  const states = [];
  for (let i = 0; i < 3; i += 1) {
    await db.query("update horsegpt.extraction_jobs set status = 'running', attempts = $2 where id = $1", [job.job_id, i + 1]);
    await db.query("select horsegpt.extraction_put_back($1)", [job.job_id]);
    states.push(await one("select status from horsegpt.extraction_jobs where id = $1", [job.job_id]));
  }
  assert(states.join() === "queued,queued,failed", states.join());
});

await finish();
