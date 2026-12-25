// A timed job that stops is noticed and each admin is told once (migration 20261224223000).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_stopped_jobs.mjs
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one, rows } from "./harness/wave4-helpers.mjs";

/** A stand-in for the database's timer, with the same columns, used only where the real one isn't installed. */
async function timer() {
  await asOwner();
  const { there } = await one(`select to_regclass('cron.job') is not null there`);
  assert(!there, "this test makes its own timer, so run it on a copy without the real one");
  await db.query(`create schema if not exists cron`);
  await db.query(`create table cron.job (jobid bigint generated always as identity primary key, jobname text, schedule text, active boolean default true)`);
  await db.query(`create table cron.job_run_details (runid bigint generated always as identity primary key, jobid bigint, status text, end_time timestamptz)`);
}
const job = async (name, schedule) => (await one(`insert into cron.job (jobname, schedule) values ($1, $2) returning jobid`, [name, schedule])).jobid;
const ran = (id, ago, status = "succeeded") => db.query(`insert into cron.job_run_details (jobid, status, end_time) values ($1, $2, now() - $3::interval)`, [id, status, ago]);
const boss = async () => { const id = await member(); await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };
const run = async () => { await as("service_role", null); const { n } = await one(`select horsegpt.run_jobs_check() n`); await asOwner(); return n; };
const state = async (name) => (await one(`select state from horsegpt.job_watch where job_name = $1`, [name]))?.state;
const told = async (id) => (await rows(`select title, body from horsegpt.notifications where user_id = $1 and kind = 'job_stopped' order by created_at`, [id]));
const seenLongAgo = () => db.query(`update horsegpt.job_watch set first_seen = now() - interval '40 days'`);

await check("the longest normal wait is read from the timer's own words", async () => {
  await asOwner();
  for (const [words, wait] of [["* * * * *", "1 minute"], ["*/10 * * * *", "10 minutes"], ["17 * * * *", "1 hour"], ["0 */6 * * *", "6 hours"],
    ["20 9 * * *", "1 day"], ["* 9 * * *", "1 day"], ["0 9 * * 1", "7 days"], ["0 9 1 * *", "31 days"], ["30 seconds", "1 minute"], ["what", "1 year"]]) {
    const { ok } = await one(`select horsegpt.job_longest_gap($1) = $2::interval ok`, [words, wait]);
    assert(ok, `${words} should wait ${wait}`);
  }
});

await check("jobs that run on time are fine, a new one isn't called late, and nobody is told", async () => {
  await timer();
  const me = await boss();
  await ran(await job("every-minute", "* * * * *"), "1 minute");
  await ran(await job("daily", "20 9 * * *"), "23 hours");
  await job("just-added", "* * * * *");
  assert((await run()) === 0, "called one bad");
  assert((await told(me)).length === 0, "told for nothing");
});

await check("a stopped job is noticed, each admin is told once, and again only after it worked in between", async () => {
  await timer();
  const me = await boss(), id = await job("care", "*/5 * * * *");
  await ran(id, "21 minutes");
  await run(); await seenLongAgo();
  assert((await run()) === 1 && (await state("care")) === "late", "21 minutes is late for 5 plus 15");
  await run();
  const first = await told(me);
  assert(first.length === 1 && /care/.test(first[0].title), JSON.stringify(first));
  await ran(id, "0 minutes");
  assert((await run()) === 0 && (await state("care")) === "ok", "back to fine");
  await db.query(`update cron.job_run_details set end_time = now() - interval '1 hour'`);
  await db.query(`update horsegpt.job_watch set last_ok = now() - interval '1 hour'`);
  await run();
  assert((await told(me)).length === 2, "the second stop was missed");
});

await check("a job that runs but always fails counts as stopped", async () => {
  await timer();
  const me = await boss(), id = await job("wiki", "*/10 * * * *");
  await run(); await seenLongAgo();
  await ran(id, "1 minute", "failed");
  assert((await run()) === 1 && (await state("wiki")) === "late", await state("wiki"));
  assert((await told(me)).length === 1, "not told");
});

await check("a job that is switched off or taken away is noticed; only an admin can forget one that is gone", async () => {
  await timer();
  const me = await boss(), off = await job("mail", "15 10 * * *"), gone = await job("market", "* * * * *");
  await ran(off, "1 hour"); await ran(gone, "0 minutes");
  assert((await run()) === 0, "both start fine");
  await db.query(`update cron.job set active = false where jobid = $1`, [off]);
  await db.query(`delete from cron.job where jobid = $1`, [gone]);
  assert((await run()) === 2 && (await state("mail")) === "off" && (await state("market")) === "gone", "missed one");
  assert((await told(me)).length === 2, "each is told");
  const id = async (n) => (await one(`select id from horsegpt.job_watch where job_name = $1`, [n])).id;
  const [offId, goneId] = [await id("mail"), await id("market")];
  await as("authenticated", await member());
  assert((await rows(`select 1 from horsegpt.job_watch`)).length === 0, "a member can read the list");
  await mustFail(`select horsegpt.job_watch_forget($1, 'not mine to do')`, [goneId], /Only an admin/);
  await mustFail(`select horsegpt.run_jobs_check()`, [], /permission denied/);
  await as("authenticated", me);
  assert((await rows(`select 1 from horsegpt.job_watch`)).length === 2, "an admin can't read the list");
  const forget = async (i) => (await one(`select horsegpt.job_watch_forget($1, 'moved to another job') ok`, [i])).ok;
  assert((await forget(offId)) === false && (await forget(goneId)) === true, "wrong one forgotten");
  await asOwner();
  assert((await run()) === 1, "the forgotten one came back");
  assert((await rows(`select 1 from horsegpt.audit_log where action = 'jobs.forget' and reason = 'moved to another job'`)).length === 1, "no log line");
});

await finish();
