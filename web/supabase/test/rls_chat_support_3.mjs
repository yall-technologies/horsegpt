// Chat, AI helpers, support and help: row-level security and function tests, run AS the signed-in role
// ("authenticated" with a JWT subject), as anon, and (where noted) as service_role. Each check is rolled back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_chat_support_3.mjs
// Part 3 of 3.
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, expect, one, n, member, admin, chatWithAnswer } from "./harness/chat_support-helpers.mjs";

// ---------------------------------------------------------------------------
// Feedback and wrong-answer reports
// ---------------------------------------------------------------------------
await check("thumbs: one per answer per member, change or remove; only own visible; no access no thumb", async () => {
  const a = await member();
  const b = await member();
  const boss = await admin();
  const { r, u } = await chatWithAnswer(a);
  await db.query(`select horsegpt.answer_feedback_set($1, 1::smallint)`, [r]);
  await db.query(`select horsegpt.answer_feedback_set($1, -1::smallint, 'no_source', 'no link')`, [r]);
  const f = (await db.query(`select rating, reason, model from horsegpt.answer_feedback`)).rows;
  expect(f.length === 1 && f[0].rating === -1 && f[0].reason === "no_source" && f[0].model === "test-model", "thumb wrong");
  await mustFail(`select horsegpt.answer_feedback_set($1, 1::smallint)`, [u], /Message not found/);
  await mustFail(`insert into horsegpt.answer_feedback (message_id, rating) values ($1, 1)`, [r], /permission denied/);
  await mustFail(`select * from horsegpt.admin_answer_feedback_summary()`, [], /Only an admin/);
  await as("authenticated", b);
  await mustFail(`select horsegpt.answer_feedback_set($1, 1::smallint)`, [r], /Message not found/);
  expect((await db.query(`select * from horsegpt.answer_feedback`)).rowCount === 0, "B sees A's thumbs");
  await as("authenticated", boss);
  const s = await one(`select * from horsegpt.admin_answer_feedback_summary(30)`);
  expect(s.downs === 1 && s.ups === 0, "summary wrong");
  await as("authenticated", a);
  await db.query(`select horsegpt.answer_feedback_set($1, null)`, [r]);
  expect((await db.query(`select * from horsegpt.answer_feedback`)).rowCount === 0, "remove failed");
});
await check("wrong-answer report: needs a yes; copies Q and A; reporter sees status; admin adds it to the answer test", async () => {
  const a = await member();
  const b = await member();
  const boss = await admin();
  const { r } = await chatWithAnswer(a, "Who is the dam of Sample High Blaze?", "Some mare [1]");
  await mustFail(`select horsegpt.answer_report_create($1, 'wrong dam', false)`, [r], /HG_CONSENT/);
  await as("authenticated", boss);
  expect((await db.query(`select * from horsegpt.admin_answer_reports('open')`)).rowCount === 0, "copied without a yes");
  await as("authenticated", a);
  const id = (await one(`select horsegpt.answer_report_create($1, 'wrong dam', true) id`, [r])).id;
  const again = (await one(`select horsegpt.answer_report_create($1, 'still wrong', true) id`, [r])).id;
  expect(id === again, "duplicate open report");
  await mustFail(`select * from horsegpt.admin_answer_reports()`, [], /Only an admin/);
  await mustFail(`select horsegpt.admin_answer_report_resolve($1, 'fixed')`, [id], /Only an admin/);
  await as("authenticated", b);
  await mustFail(`select horsegpt.answer_report_create($1, 'x', true)`, [r], /Message not found/);
  expect((await db.query(`select * from horsegpt.answer_reports`)).rowCount === 0, "B sees A's report");
  await as("authenticated", boss);
  const q = await one(`select * from horsegpt.admin_answer_reports('open')`);
  expect(q.question === "Who is the dam of Sample High Blaze?" && q.answer === "Some mare [1]" && q.note === "still wrong", "copy wrong");
  await db.query(`select horsegpt.admin_answer_report_resolve($1, 'added_to_test', 'checked', 'pedigree')`, [id]);
  await mustFail(`select horsegpt.admin_answer_report_resolve($1, 'fixed')`, [id], /HG_NOT_OPEN/);
  const tq = await one(`select r.test_question_id, q.topic, q.active from horsegpt.answer_reports r
    join horsegpt.answer_test_questions q on q.id = r.test_question_id where r.id = $1`, [id]);
  expect(tq && tq.active && tq.topic === "pedigree", "not added to the test set");
  await as("authenticated", a);
  expect((await one(`select status from horsegpt.answer_reports where id = $1`, [id])).status === "added_to_test", "reporter can't see outcome");
});
await check("wrong-answer reports: 10 a day", async () => {
  const a = await member();
  await as("authenticated", a);
  const c = (await one(`select horsegpt.chat_new('R') id`)).id;
  const ids = [];
  for (let i = 0; i < 11; i++) ids.push((await one(`select horsegpt.chat_add_message($1,'assistant','ans') id`, [c])).id);
  for (let i = 0; i < 10; i++) await db.query(`select horsegpt.answer_report_create($1, null, true)`, [ids[i]]);
  await mustFail(`select horsegpt.answer_report_create($1, null, true)`, [ids[10]], /HG_REPORT_LIMIT/);
});
// ---------------------------------------------------------------------------
// Research jobs and fact proposals
// ---------------------------------------------------------------------------
await check("research: members ask; server/admin propose; 2 sources or registry = added, else review; asker sees own", async () => {
  const a = await member();
  const b = await member();
  const boss = await admin();
  await as("authenticated", a);
  const j = (await one(`select horsegpt.research_request('horse', 'REG123', 'Who is the dam of Pepper?') id`)).id;
  await mustFail(`select * from horsegpt.fact_propose($1,'horse','REG123','dam','X','https://e.test','q',0.9,1)`, [j], /Only the research agent/);
  await mustFail(`select horsegpt.research_job_set($1, 'done')`, [j], /Only the research agent/);
  await mustFail(`select horsegpt.fact_review(gen_random_uuid(), 'added')`, [], /Only an admin/);
  await mustFail(`insert into horsegpt.research_jobs (subject_kind, question) values ('horse','x?')`, [], /permission denied/);
  await as("service_role", null);
  const f1 = await one(`select * from horsegpt.fact_propose($1,'horse','REG123','dam','Mare A','https://e.test/1','dam: Mare A',0.9,2)`, [j]);
  const f2 = await one(`select * from horsegpt.fact_propose($1,'horse','REG123','color','Bay','https://e.test/2','bay',0.6,1)`, [j]);
  const f3 = await one(`select * from horsegpt.fact_propose($1,'horse','REG123','sire','Stud B',null,null,1,1,true)`, [j]);
  expect(f1.status === "added" && f2.status === "review" && f3.status === "added", "status rule wrong");
  await db.query(`select horsegpt.research_job_set($1, 'done')`, [j]);
  await as("authenticated", a);
  expect((await db.query(`select * from horsegpt.fact_proposals`)).rowCount === 3, "asker cannot see proposals");
  expect((await one(`select status, finished_at from horsegpt.research_jobs where id = $1`, [j])).status === "done", "job status");
  await as("authenticated", b);
  expect((await db.query(`select * from horsegpt.research_jobs`)).rowCount === 0, "B sees A's research");
  expect((await db.query(`select * from horsegpt.fact_proposals`)).rowCount === 0, "B sees A's proposals");
  await as("authenticated", boss);
  await db.query(`select horsegpt.fact_review($1, 'rejected')`, [f2.id]);
  await mustFail(`select horsegpt.fact_review($1, 'added')`, [f2.id], /HG_NOT_OPEN/);
  await mustFail(`select horsegpt.fact_review($1, 'added')`, [f1.id], /HG_NOT_OPEN/);
});
await check("research: 20 requests a day for members", async () => {
  const a = await member();
  await as("authenticated", a);
  await db.query(`select horsegpt.research_request('other', null, 'question ' || g) from generate_series(1,20) g`);
  await mustFail(`select horsegpt.research_request('other', null, 'one more')`, [], /HG_RESEARCH_LIMIT/);
});
// ---------------------------------------------------------------------------
// Saved alerts, glossary, knowledge extras
// ---------------------------------------------------------------------------
await check("saved alerts: owner only; system columns locked; 50 at most", async () => {
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  const id = (await one(`insert into horsegpt.saved_alerts (query, target_kind, channel) values ('New results for Pepper','results','both') returning id`)).id;
  await mustFail(`insert into horsegpt.saved_alerts (owner_id, query) values ($1, 'spoof')`, [b], /permission denied|row-level/);
  await mustFail(`update horsegpt.saved_alerts set last_hit_at = now() where id = $1`, [id], /permission denied/);
  await db.query(`update horsegpt.saved_alerts set paused = true where id = $1`, [id]);
  await as("authenticated", b);
  expect((await db.query(`select * from horsegpt.saved_alerts`)).rowCount === 0, "B sees A's alerts");
  expect((await db.query(`update horsegpt.saved_alerts set query = 'x' where id = $1`, [id])).rowCount === 0, "B edited");
  expect((await db.query(`delete from horsegpt.saved_alerts where id = $1`, [id])).rowCount === 0, "B deleted");
  await as("authenticated", a);
  await db.query(`insert into horsegpt.saved_alerts (query) select 'alert ' || g from generate_series(1,49) g`);
  await mustFail(`insert into horsegpt.saved_alerts (query) values ('one too many')`, [], /HG_ALERT_LIMIT/);
  expect((await db.query(`delete from horsegpt.saved_alerts where id = $1`, [id])).rowCount === 1, "owner delete failed");
});
await check("glossary: members read, admins write", async () => {
  const a = await member();
  const boss = await admin();
  await as("authenticated", boss);
  await db.query(`insert into horsegpt.glossary_terms (term, meaning) values ('Test term futurity','A race or show for young horses')`);
  await mustFail(`insert into horsegpt.glossary_terms (term, meaning) values ('test term futurity','dup')`, [], /glossary_terms_term_idx/);
  await as("authenticated", a);
  expect((await db.query(`select meaning from horsegpt.glossary_terms where lower(term) = 'test term futurity'`)).rowCount === 1, "member cannot read");
  await mustFail(`insert into horsegpt.glossary_terms (term, meaning) values ('Hack','x y')`, [], /row-level security/);
  expect((await db.query(`delete from horsegpt.glossary_terms`)).rowCount === 0, "member deleted");
});
await check("knowledge extras: new source kinds, trusted rank, data as of; members cannot add", async () => {
  const a = await member();
  const boss = await admin();
  await as("authenticated", boss);
  await db.query(`insert into horsegpt.knowledge_sources (title, url, kind, image_url, trusted, trust_rank, data_as_of) values
    ('Reining pattern 5','https://example.test/p5','pattern','https://example.test/p5.png', true, 1, '2026-12-01'),
    ('Withdrawal times','https://example.test/med','medication', null, true, 2, null)`);
  await mustFail(`insert into horsegpt.knowledge_sources (title, url, kind) values ('Bad','https://e.test','gossip')`, [], /knowledge_sources_kind_check/);
  await mustFail(`insert into horsegpt.knowledge_sources (title, url, kind, image_url) values ('Bad','https://e.test','pattern','javascript:x')`, [], /check constraint/);
  await as("authenticated", a);
  const rows = (await db.query(`select kind, trusted from horsegpt.knowledge_sources where trusted order by trust_rank`)).rows;
  expect(rows.length === 2 && rows[0].kind === "pattern", "member cannot read trusted sources");
  await mustFail(`insert into horsegpt.knowledge_sources (title, url, kind) values ('Mine','https://e.test','pattern')`, [], /row-level security/);
});
// ---------------------------------------------------------------------------
// Help articles
// ---------------------------------------------------------------------------
await check("help articles: members read and search published only; admins write", async () => {
  const a = await member();
  const boss = await admin();
  await as("authenticated", boss);
  await db.query(`insert into horsegpt.help_articles (slug, title, body, area, screen_path, published) values
    ('cancel-plan','Cancel your plan','Open Me, then Plan, then tap Cancel plan.','plans','/me/plan', true),
    ('draft-one','Draft article','Cancel draft text','plans', null, false)`);
  await as("authenticated", a);
  const hits = (await db.query(`select slug, screen_path from horsegpt.help_search('how do I cancel my plan')`)).rows;
  expect(hits[0]?.slug === "cancel-plan" && !hits.some((h) => h.slug === "draft-one") && hits[0].screen_path === "/me/plan", "search wrong " + JSON.stringify(hits));
  const seen = (await db.query(`select slug, published from horsegpt.help_articles`)).rows; // the site's own articles are there too
  expect(seen.some((r) => r.slug === "cancel-plan") && seen.every((r) => r.published), "member sees a draft");
  await mustFail(`insert into horsegpt.help_articles (slug, title, body) values ('x-y','X','Y')`, [], /row-level security/);
  expect((await db.query(`update horsegpt.help_articles set title = 'Hacked'`)).rowCount === 0, "member edited");
  await as("authenticated", boss);
  await db.query(`update horsegpt.help_articles set published = true where slug = 'draft-one'`);
  expect((await one(`select updated_by from horsegpt.help_articles where slug = 'draft-one'`)).updated_by === boss, "updated_by");
});
// ---------------------------------------------------------------------------
// Support tickets
// ---------------------------------------------------------------------------
await check("support tickets: member opens, sees own and replies; internal notes hidden; due in 2 business days", async () => {
  const a = await member();
  const b = await member();
  const boss = await admin();
  await as("authenticated", a);
  const t = await one(`select * from horsegpt.support_ticket_create('problem','Page crashed','It broke when I saved','sentry-abc123','/horses', $1)`, [`${a}/shot.png`]);
  expect(t.ticket_no && t.due_at, "no ticket number or due date");
  const days = (new Date(t.due_at) - Date.now()) / 86400000;
  expect(days >= 1.9 && days <= 4.1, `due ${days} days`);
  await mustFail(`select * from horsegpt.support_ticket_create('problem','Bad shot','x',null,null,$1)`, [`${b}/shot.png`], /support_tickets_screenshot_own/);
  await mustFail(`select * from horsegpt.support_ticket_create('gossip','x y','z')`, [], /check constraint/);
  await mustFail(`insert into horsegpt.support_tickets (topic, subject) values ('other','x y')`, [], /permission denied/);
  await mustFail(`insert into horsegpt.support_messages (ticket_id, body) values ($1,'x')`, [t.id], /permission denied/);
  await db.query(`select horsegpt.support_ticket_mark_emailed($1)`, [t.id]);
  await mustFail(`select * from horsegpt.admin_support_tickets()`, [], /Only an admin/);
  await mustFail(`select horsegpt.admin_support_reply($1,'x')`, [t.id], /Only an admin/);
  await as("authenticated", b);
  expect((await db.query(`select * from horsegpt.support_tickets`)).rowCount === 0, "B sees A's ticket");
  expect((await db.query(`select * from horsegpt.support_messages`)).rowCount === 0, "B sees A's messages");
  await mustFail(`select horsegpt.support_ticket_reply($1,'butting in')`, [t.id], /Ticket not found/);
  await mustFail(`select horsegpt.support_ticket_close($1)`, [t.id], /Ticket not found/);
  await mustFail(`select horsegpt.support_ticket_mark_emailed($1)`, [t.id], /Ticket not found/);
  await as("authenticated", boss);
  const q = await one(`select * from horsegpt.admin_support_tickets() where id = $1`, [t.id]);
  expect(q.error_id === "sentry-abc123" && q.member_email.endsWith("@example.test") && q.emailed_at && q.message_count === 1, "admin view wrong");
  await db.query(`select horsegpt.admin_support_reply($1,'Looks like a known bug', true)`, [t.id]);
  await db.query(`select horsegpt.admin_support_reply($1,'Fixed now, try again', false, 'waiting', true)`, [t.id]);
  await as("authenticated", a);
  const msgs = (await db.query(`select body, from_support from horsegpt.support_messages order by created_at`)).rows;
  expect(msgs.length === 2 && msgs[1].body === "Fixed now, try again" && msgs[1].from_support, "member messages wrong " + JSON.stringify(msgs));
  expect((await one(`select status from horsegpt.support_tickets where id = $1`, [t.id])).status === "waiting", "status not waiting");
  await db.query(`select horsegpt.support_ticket_reply($1,'Works, thanks')`, [t.id]);
  expect((await one(`select status from horsegpt.support_tickets where id = $1`, [t.id])).status === "open", "reply did not reopen");
  await db.query(`select horsegpt.support_ticket_close($1)`, [t.id]);
  expect((await one(`select status from horsegpt.support_tickets where id = $1`, [t.id])).status === "closed", "close failed");
});
await check("support tickets: 10 a day; frozen accounts cannot open one in the app", async () => {
  const a = await member();
  await as("authenticated", a);
  for (let i = 0; i < 10; i++) await db.query(`select * from horsegpt.support_ticket_create('other','Subject','body')`);
  await mustFail(`select * from horsegpt.support_ticket_create('other','Subject','body')`, [], /HG_TICKET_LIMIT/);
  const f = await member();
  await asOwner();
  await db.query(`alter table horsegpt.accounts disable trigger accounts_guard`);
  await db.query(`update horsegpt.accounts set status = 'frozen' where user_id = $1`, [f]);
  await db.query(`alter table horsegpt.accounts enable trigger accounts_guard`);
  await as("authenticated", f);
  await mustFail(`select * from horsegpt.support_ticket_create('account','On hold','why')`, [], /Sign in first/);
});
await check("support screenshots: own folder only; admins can view; others cannot", async () => {
  const a = await member();
  const b = await member();
  const boss = await admin();
  await as("authenticated", a);
  await db.query(`insert into storage.objects (bucket_id, name) values ('support', $1)`, [`${a}/s.png`]);
  await mustFail(`insert into storage.objects (bucket_id, name) values ('support', $1)`, [`${b}/s.png`], /row-level security/);
  await as("authenticated", b);
  expect((await n(`select count(*)::int n from storage.objects where bucket_id = 'support'`)) === 0, "B sees A's screenshot");
  expect((await db.query(`delete from storage.objects where bucket_id = 'support'`)).rowCount === 0, "B deleted");
  await as("authenticated", boss);
  expect((await n(`select count(*)::int n from storage.objects where bucket_id = 'support'`)) === 1, "admin cannot view");
  await asOwner();
  expect((await one(`select public from storage.buckets where id = 'support'`)).public === false, "bucket is public");
});
// ---------------------------------------------------------------------------
// Data requests
// ---------------------------------------------------------------------------
await check("data requests: member asks (delete needs the hide-name answer), 30-day due date, admin queue", async () => {
  const a = await member();
  const b = await member();
  const boss = await admin();
  await as("authenticated", a);
  await mustFail(`select horsegpt.data_request_create('delete')`, [], /HG_HIDE_NAME_ANSWER/);
  const d = (await one(`select horsegpt.data_request_create('delete', 'Please remove me', true) id`)).id;
  const again = (await one(`select horsegpt.data_request_create('delete', 'again', false) id`)).id;
  expect(d === again, "duplicate open request");
  await db.query(`select horsegpt.data_request_create('export')`);
  const mine = (await db.query(`select kind, due_at, hide_name_on_results from horsegpt.data_requests order by kind`)).rows;
  const days = (new Date(mine[0].due_at) - Date.now()) / 86400000;
  expect(mine.length === 2 && days > 29 && days <= 30.01 && mine[0].hide_name_on_results === false, "requests wrong");
  await mustFail(`insert into horsegpt.data_requests (user_id, kind) values ($1,'see')`, [a], /permission denied/);
  await mustFail(`select * from horsegpt.admin_data_requests()`, [], /Only an admin/);
  await mustFail(`select horsegpt.admin_data_request_log('x@example.test','delete')`, [], /Only an admin/);
  await as("authenticated", b);
  expect((await db.query(`select * from horsegpt.data_requests`)).rowCount === 0, "B sees A's requests");
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_data_request_log('Someone@Example.test','hide_name','Name on 2024 results')`);
  const q = (await db.query(`select * from horsegpt.admin_data_requests()`)).rows;
  expect(q.length === 3 && q.some((r) => r.email === "someone@example.test"), "admin queue wrong");
  await db.query(`select horsegpt.admin_data_request_set($1, 'done', 'Deleted')`, [d]);
  await mustFail(`select horsegpt.admin_data_request_set($1, 'bogus')`, [d], /check constraint/);
  await as("authenticated", a);
  expect((await one(`select status from horsegpt.data_requests where id = $1`, [d])).status === "done", "member can't see outcome");
  await as("authenticated", b);
  expect((await db.query(`select * from horsegpt.data_requests`)).rowCount === 0, "non-member request leaked to members");
});
// ---------------------------------------------------------------------------
// Existing chat functions keep their old call shapes
// ---------------------------------------------------------------------------
await check("old call shapes still work: chat_new(title), chat_list(), chat_messages(id), chat_add_message(...), chat_quota()", async () => {
  const a = await member();
  await as("authenticated", a);
  const c = (await one(`select horsegpt.chat_new('Old shape') id`)).id;
  await db.query(`select horsegpt.chat_add_message($1,'user','hi')`, [c]);
  await db.query(`select horsegpt.chat_add_message($1,'assistant','hello','[]','[]','m')`, [c]);
  const l = (await db.query(`select id, title, updated_at from horsegpt.chat_list()`)).rows;
  const m = (await db.query(`select id, role, content, citations, actions, created_at from horsegpt.chat_messages($1)`, [c])).rows;
  expect(l.length === 1 && m.length === 2 && m[0].role === "user", "old shapes broken");
  expect((await one(`select horsegpt.chat_quota() q`)).q === "ok", "quota");
});

await finish();
