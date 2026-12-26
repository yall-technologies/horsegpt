// Work that a timed job leaves undone is noticed and each admin is told (migration 20261225139920).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_stopped_jobs.mjs
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { addUpload, clearQueue } from "./harness/uploads-helpers.mjs";
import { assert, member, one, rows } from "./harness/wave4-helpers.mjs";

const boss = async () => { const id = await member(); await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };
const run = async () => { await as("service_role", null); const { n } = await one(`select horsegpt.run_jobs_check() n`); await asOwner(); return n; };
const line = (name) => one(`select state, waiting_since from horsegpt.job_watch where job_name = $1`, [name]);
const told = (id) => rows(`select title from horsegpt.notifications where user_id = $1 and kind = 'job_stopped' order by created_at`, [id]);
const watchedForAges = () => db.query(`update horsegpt.job_watch set first_seen = now() - interval '40 days'`);
const hit = (ago) => db.query(`insert into horsegpt_lockbox.rate_hits (bucket, key_hash, hit_at) values ('test', 'x', now() - $1::interval)`, [ago]);
/** Nothing waiting anywhere, and every job watched for a long time. */
const quiet = async () => {
  await clearQueue(); await asOwner();
  await db.query(`update horsegpt.rulebook_watch_pages set next_check = now() + interval '9 days'`);
  await db.query(`delete from horsegpt_lockbox.rate_hits`);
  await db.query(`update horsegpt_lockbox.email_start set asked_at = now() - interval '9 days', started_at = now() - interval '9 days'`);
  await run(); await watchedForAges();
};

await check("nothing waiting means every job is fine and nobody is told", async () => {
  const me = await boss();
  await quiet();
  assert((await run()) === 0, "called one late");
  assert((await rows(`select 1 from horsegpt.job_watch`)).length === 12, "the list is short");
  assert((await told(me)).length === 0, "told for nothing");
});

await check("a paper nobody reads is noticed, though its timer says it runs, and each admin is told once a day", async () => {
  const me = await boss();
  await quiet();
  const up = await addUpload(await member());
  await asOwner();
  assert((await run()) === 0, "a new paper is not late");
  await db.query(`update horsegpt.extraction_jobs set created_at = now() - interval '21 minutes' where upload_id = $1`, [up]);
  await db.query(`update horsegpt.job_watch set waiting_since = null`);
  assert((await run()) === 1 && (await line("paper-reading")).state === "late", "missed");
  await run();
  const first = await told(me);
  assert(first.length === 1 && /Reading uploaded papers/.test(first[0].title), JSON.stringify(first));
  await db.query(`update horsegpt.job_watch set told_at = now() - interval '25 hours'`);
  await run();
  assert((await told(me)).length === 2, "not told again the next day");
  await db.query(`update horsegpt.extraction_jobs set status = 'done' where upload_id = $1`, [up]);
  assert((await run()) === 0 && (await line("paper-reading")).state === "ok", "still late after it was read");
});

await check("paper reading that Admin turned off is not called stopped", async () => {
  await quiet();
  const up = await addUpload(await member());
  await asOwner();
  await db.query(`update horsegpt.extraction_jobs set created_at = now() - interval '2 days' where upload_id = $1`, [up]);
  await db.query(`update horsegpt.system_settings set value = '0' where key = 'upload_reader_batch'`);
  assert((await run()) === 0, "called late while off");
});

await check("a long queue that is moving is not late; one that stands still is", async () => {
  await quiet();
  await hit("30 hours"); await hit("29 hours");
  await db.query(`update horsegpt.job_watch set waiting_since = now() - interval '7 hours' where job_name = 'limit-clean-up'`);
  assert((await run()) === 0, "the oldest was just cleared, so it is moving");
  await db.query(`update horsegpt.job_watch set moved_at = now() - interval '2 hours' where job_name = 'limit-clean-up'`);
  assert((await run()) === 1, "it stands still");
});

await check("emails that only grew too old don't count as sent", async () => {
  await quiet();
  const id = await member();
  await asOwner();
  await db.query(`update horsegpt.notifications set email_state = 'none' where email_state = 'pending'`);
  await db.query(`insert into horsegpt.notifications (user_id, category, kind, title, show_in_app, email_state, created_at) values ($1, 'messages', 'new_message', 'Hi', true, 'pending', now() - interval '23 hours')`, [id]);
  await db.query(`update horsegpt.job_watch set waiting_since = now() - interval '25 hours' where job_name = 'emails'`);
  assert((await run()) === 1 && (await line("emails")).state === "late", "an email that fell out of line was taken for a sent one");
});

await check("an email job that runs without a key for the email service is noticed; one that was never started is not", async () => {
  await quiet();
  const id = await member();
  await asOwner();
  await db.query(`insert into horsegpt.notifications (user_id, category, kind, title, show_in_app, email_state, created_at) values ($1, 'messages', 'new_message', 'Hi', true, 'pending', now() - interval '3 hours')`, [id]);
  await db.query(`update horsegpt_lockbox.email_start set asked_at = null, started_at = null`);
  assert((await run()) === 0, "called stopped before it was ever started");
  await db.query(`update horsegpt_lockbox.email_start set asked_at = now() - interval '1 hour'`);
  assert((await run()) === 1 && (await line("emails")).state === "late", "a missing key was not noticed");
});

await check("the search index, which keeps no times, is caught when the same line is still there", async () => {
  await quiet();
  await db.query(`delete from horsegpt.wiki_dirty`);
  await db.query(`insert into horsegpt.wiki_dirty (sk, sref) values ('horse', 'sample')`);
  assert((await run()) === 0, "late at first sight");
  await db.query(`update horsegpt.job_watch set waiting_since = now() - interval '1 hour' where job_name = 'search-index'`);
  assert((await run()) === 1, "the same line an hour later is late");
  await db.query(`delete from horsegpt.wiki_dirty`);
  await db.query(`insert into horsegpt.wiki_dirty (sk, sref) values ('horse', 'other')`);
  assert((await run()) === 0, "a new line means the job ran");
});

await check("a job switched off while it was late stops showing as stopped", async () => {
  await quiet();
  await run();
  await db.query(`insert into horsegpt.job_watch (job_name, label, every_minutes, state, waiting_since) values ('closed-accounts', 'Removing closed accounts', 1440, 'late', now() - interval '3 days')
    on conflict (job_name) do update set state = 'late', waiting_since = excluded.waiting_since`);
  await db.query(`update horsegpt.system_settings set value = 'false' where key = 'delete_closed_accounts'`);
  await run();
  const [w] = await rows(`select state, waiting_since from horsegpt.job_watch where job_name = 'closed-accounts'`);
  assert(w.state === "ok" && w.waiting_since === null, `still ${w.state}`);
});

await check("the hourly clean-up runs the check too, and still cleans up when the check fails", async () => {
  await quiet();
  await db.query(`update horsegpt.job_watch set checked_at = now() - interval '1 day'`);
  await db.query(`select horsegpt.chat_housekeeping()`);
  assert((await rows(`select 1 from horsegpt.job_watch where checked_at < now()`)).length === 0, "the check didn't run");
  await db.query(`insert into horsegpt.answer_cache (question_hash, question, job, language, data_version, answer, expires_at) values (repeat('a', 64), 'q', 'chat', 'en', 'v', 'a', now() - interval '3 days')`);
  await asOwner();
  await db.query(`alter table horsegpt.job_watch add constraint broken check (false) not valid`);
  await db.query(`select horsegpt.chat_housekeeping()`);
  assert((await rows(`select 1 from horsegpt.answer_cache where expires_at < now() - interval '1 day'`)).length === 0, "nothing was cleaned up");
});

await check("only an admin can read the list, and nobody signed in can run the check", async () => {
  const me = await boss();
  await run();
  await as("authenticated", await member());
  assert((await rows(`select 1 from horsegpt.job_watch`)).length === 0, "a member can read the list");
  await mustFail(`select horsegpt.run_jobs_check()`, [], /permission denied/);
  await mustFail(`select * from horsegpt.job_work_left()`, [], /permission denied/);
  await as("authenticated", me);
  assert((await rows(`select 1 from horsegpt.job_watch`)).length > 0, "an admin can't read the list");
});

await finish();
