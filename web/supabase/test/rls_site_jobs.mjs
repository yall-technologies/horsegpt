// The site's timed jobs: who can wake them, which emails go out, and how a rule-book page is looked at.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_site_jobs.mjs
import { as, check, db, finish } from "./harness/rls-harness.mjs";
import { admin, asOwner, assert, member } from "./harness/uploads-helpers.mjs";

const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] ?? {})[0];

async function fakeNet() {
  await db.query("create schema if not exists net");
  await db.query("create table if not exists net.calls (url text, headers jsonb)");
  await db.query("drop function if exists net.http_get(text, jsonb, jsonb, integer)");
  await db.query("create or replace function net.http_get(url text, headers jsonb) returns bigint language sql as $$ insert into net.calls values (url, headers); select 1::bigint $$");
}

async function notice(uid, minutesOld, extra = "") {
  return one(`insert into horsegpt.notifications (user_id, category, kind, title, show_in_app, email_state, created_at ${extra ? ", read_at" : ""})
    values ($1, 'messages', 'new_message', 'Hello', true, 'pending', now() - make_interval(mins => $2) ${extra}) returning id`, [uid, minutesOld]);
}
const waiting = async (uid) => (await db.query("select s.id from horsegpt.svc_notice_emails(1000) s join horsegpt.notifications n on n.id = s.id where n.user_id = $1", [uid])).rows.map((r) => r.id);

await check("no member, admin or visitor can wake a job, test its word, read the queues or see the words", async () => {
  const uid = await admin();
  for (const role of ["authenticated", "anon"]) {
    for (const q of ["select horsegpt.wake_site_job('emails')", "select horsegpt.svc_site_job_ok('emails', 'x')", "select * from horsegpt.svc_notice_emails(1)", "select * from horsegpt.reminders_email_batch(1)",
      "select horsegpt.emails_tick()", "select horsegpt.svc_rule_page_read('x', 200, 'a', '')", "select * from horsegpt_lockbox.site_jobs"]) {
      await as(role, role === "anon" ? null : uid);
      await db.query("savepoint s");
      const err = await db.query(q).then(() => null, (e) => e.code);
      await db.query("rollback to savepoint s");
      assert(err === "42501", `${role} ran ${q}: ${err}`);
    }
  }
});

await check("only the job's own word opens that job", async () => {
  await asOwner();
  const word = await one("select wake_word from horsegpt_lockbox.site_jobs where job = 'emails'");
  assert(word.length === 64, "the word is short");
  assert(await one("select horsegpt.svc_site_job_ok('emails', $1)", [word]), "the right word was refused");
  for (const [job, w] of [["rule_pages", word], ["emails", "wrong"], ["emails", null], ["emails", ""], ["none", word]]) assert(!(await one("select horsegpt.svc_site_job_ok($1, $2)", [job, w])), `${job} opened`);
});

await check("a notice is emailed only when unread after the wait and not too old, and once", async () => {
  const uid = await member();
  const good = await notice(uid, 10);
  await notice(uid, 1);
  await notice(uid, 60 * 25);
  await notice(uid, 10, ", now()");
  assert(JSON.stringify(await waiting(uid)) === JSON.stringify([good]), "the wrong notices were picked");
  await db.query("select horsegpt.svc_notice_email_result($1, true)", [[good]]);
  assert((await waiting(uid)).length === 0, "a sent notice came back");
});

await check("one switch stops every reminder and notice email, and a closed account gets none", async () => {
  const uid = await member();
  await notice(uid, 10);
  await db.query("update horsegpt.system_settings set value = '\"off\"' where key = 'member_emails'");
  assert((await waiting(uid)).length === 0, "the switch did nothing");
  await db.query("update horsegpt.system_settings set value = '\"on\"' where key = 'member_emails'");
  await db.query("select set_config('horsegpt.allow_status_change', 'on', true)");
  await db.query("update horsegpt.accounts set status = 'closed', closed_at = now(), reactivate_until = now() + interval '1 day' where user_id = $1", [uid]);
  assert((await waiting(uid)).length === 0, "a closed account is still emailed");
});

await check("the clock wakes the site only when an email is waiting, with the right address and word", async () => {
  await fakeNet();
  await db.query("update horsegpt.notifications set email_state = 'none' where email_state = 'pending'");
  await db.query("update horsegpt.care_notifications set status = 'cancelled' where status = 'due'");
  assert(await one("select horsegpt.emails_tick()") === "idle", "woke with nothing waiting");
  const uid = await member();
  await db.query("insert into horsegpt.care_notifications (user_id, kind, channel, title, due_at, status) values ($1, 'care_due', 'email', 'Farrier', now(), 'due')", [uid]);
  assert(await one("select horsegpt.emails_tick()") === "woken", "did not wake for a reminder");
  const call = (await db.query("select * from net.calls")).rows[0];
  assert(call.url === "https://horsegpt.com/api/cron/reminders", call.url);
  assert(call.headers.Authorization === `Bearer ${await one("select wake_word from horsegpt_lockbox.site_jobs where job = 'emails'")}`, "wrong word");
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
  await fakeNet();
  const url = "https://rules.example.test/slow";
  await db.query("insert into horsegpt.rulebook_watch_pages (url, why) values ($1, 'test')", [url]);
  const due = async () => (await db.query("select url from horsegpt.svc_rule_pages_due()")).rows.some((r) => r.url === url);
  await db.query("update horsegpt.rulebook_watch_pages set next_check = now() + interval '9 days' where url <> $1", [url]);
  assert(await due(), "a new page was not due");
  await db.query("update horsegpt.ingest_scrapers set enabled = false where slug = 'rulebook_watch'");
  assert(!(await due()) && await one("select horsegpt.rule_pages_tick()") === "idle", "the switch did not stop it");
  await db.query("update horsegpt.ingest_scrapers set enabled = true where slug = 'rulebook_watch'");
  assert(await one("select horsegpt.rule_pages_tick()") === "woken", "did not wake");
  await db.query("select horsegpt.svc_rule_page_read($1, 0, null, '')", [url]);
  assert(await one("select next_check <= now() + interval '1 day' from horsegpt.rulebook_watch_pages where url = $1", [url]), "not tried again tomorrow");
  assert(!(await due()), "still due right away");
});

await finish();
