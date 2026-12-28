// Chat, AI helpers, support and help: row-level security and function tests, run AS the signed-in role
// ("authenticated" with a JWT subject), as anon, and (where noted) as service_role. Each check is rolled back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_chat_support_1.mjs
// Part 1 of 3.
import { randomUUID } from "node:crypto";
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, expect, one, n, member, admin, chatWithAnswer, NEW_TABLES, LOCKBOX_TABLES, setPlan } from "./harness/chat_support-helpers.mjs";

// ---------------------------------------------------------------------------
await check("anon: no new table, no lockbox table, no new function", async () => {
  await as("anon", null);
  for (const t of NEW_TABLES) await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  for (const t of LOCKBOX_TABLES) await mustFail(`select 1 from horsegpt_lockbox.${t} limit 1`, [], /permission denied/);
  for (const f of ["horsegpt.chat_limits()", "horsegpt.project_list()", "horsegpt.memory_list()", "horsegpt.settings_get()",
    "horsegpt.share_view('x')", "horsegpt.ai_job_picker()", "horsegpt.prompt_get('x')", "horsegpt.help_search('x')",
    "horsegpt.cache_get('x')", "horsegpt.chat_search('x')",
    "horsegpt.chat_list()", "horsegpt.chat_new('x')", "horsegpt.chat_export_all()",
    "horsegpt.support_ticket_create('other','s','b')", "horsegpt.data_request_create('see')",
    "horsegpt.ai_usage_log('quick','ollama','m',1,1,0)", "horsegpt.plan_of(gen_random_uuid())",
    "horsegpt.ai_budget_state()", "horsegpt_lockbox.conv_access(gen_random_uuid())"]) {
    await mustFail(`select * from ${f}`, [], /permission denied/);
  }
});
await check("signed-in members cannot reach lockbox tables or internal helpers directly", async () => {
  const a = await member();
  await as("authenticated", a);
  for (const t of LOCKBOX_TABLES) await mustFail(`select 1 from horsegpt_lockbox.${t} limit 1`, [], /permission denied/);
  await mustFail(`select horsegpt_lockbox.conv_access(gen_random_uuid())`, [], /permission denied/);
  await mustFail(`select horsegpt_lockbox.project_role(gen_random_uuid())`, [], /permission denied/);
  await mustFail(`select horsegpt.plan_of($1)`, [a], /permission denied/);
  await mustFail(`select horsegpt.chat_housekeeping()`, [], /permission denied/);
});
// ---------------------------------------------------------------------------
// Chat basics: list, rename/pin/archive, temporary, truncate, meta, search, export, delete all
// ---------------------------------------------------------------------------
await check("chat list: pin first, archive hides, rename; others cannot touch it", async () => {
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  const c1 = (await one(`select horsegpt.chat_new('First') id`)).id;
  const c2 = (await one(`select horsegpt.chat_new('Second') id`)).id;
  await db.query(`select horsegpt.chat_update($1, 'Renamed', true, null)`, [c1]);
  let list = (await db.query(`select id, title, pinned, mine from horsegpt.chat_list()`)).rows;
  expect(list[0].id === c1 && list[0].title === "Renamed" && list[0].pinned && list[0].mine, "pin/rename wrong");
  await db.query(`select horsegpt.chat_update($1, null, null, true)`, [c2]);
  list = (await db.query(`select id from horsegpt.chat_list()`)).rows;
  expect(list.length === 1, "archived chat still listed");
  const arch = (await db.query(`select id from horsegpt.chat_list(true)`)).rows;
  expect(arch.length === 1 && arch[0].id === c2, "archive list wrong");
  await as("authenticated", b);
  await mustFail(`select horsegpt.chat_update($1, 'Hacked')`, [c1], /Chat not found/);
  expect((await db.query(`select * from horsegpt.chat_list(true)`)).rowCount === 0, "B sees A's archive");
});
await check("temporary chats: not listed, not searchable, not shareable, not remembered; housekeeping wipes them", async () => {
  const a = await member();
  await as("authenticated", a);
  const t = (await one(`select horsegpt.chat_new('Temp', null, true) id`)).id;
  await db.query(`select horsegpt.chat_add_message($1,'user','secret zebra question')`, [t]);
  expect((await db.query(`select * from horsegpt.chat_list()`)).rowCount === 0, "temp chat listed");
  expect((await db.query(`select * from horsegpt.chat_search('zebra')`)).rowCount === 0, "temp chat searchable");
  await mustFail(`select * from horsegpt.share_create($1)`, [t], /HG_TEMPORARY/);
  await mustFail(`select horsegpt.memory_add('likes zebras', $1)`, [t], /HG_NOT_SAVED/);
  const msgs = await db.query(`select * from horsegpt.chat_messages($1)`, [t]);
  expect(msgs.rowCount === 1, "owner cannot read temp chat while open");
  const p = (await one(`select horsegpt.project_create('P') id`)).id;
  await mustFail(`select horsegpt.chat_new('x', $1, true)`, [p], /HG_TEMPORARY/);
  await asOwner();
  await db.query(`update horsegpt_lockbox.conversations set updated_at = now() - interval '2 days' where id = $1`, [t]);
  await db.query(`select horsegpt.chat_housekeeping()`);
  expect((await n(`select count(*)::int n from horsegpt_lockbox.conversations where id = $1`, [t])) === 0, "temp chat not wiped");
});
await check("edit and ask again: truncate removes the message and everything after; strangers refused", async () => {
  const a = await member();
  const b = await member();
  const { c, u } = await chatWithAnswer(a);
  await db.query(`select horsegpt.chat_add_message($1,'user','follow up')`, [c]);
  await as("authenticated", b);
  await mustFail(`select horsegpt.chat_truncate($1)`, [u], /Message not found/);
  await as("authenticated", a);
  const k = (await one(`select horsegpt.chat_truncate($1) k`, [u])).k;
  expect(k === 3, `truncated ${k}`);
  expect((await db.query(`select * from horsegpt.chat_messages($1)`, [c])).rowCount === 0, "messages left");
});
await check("message meta: job, status, followups, attachments, data as of, language, sources", async () => {
  const a = await member();
  const b = await member();
  const { c, r } = await chatWithAnswer(a);
  const up = randomUUID();
  await db.query(`select horsegpt.chat_message_meta($1, $2)`, [r, {
    job: "pedigree", status: "backup", followups: ["Who is the dam?", "Show foals", "Show pedigree"],
    attachments: [up], data_as_of: "2026-12-01", language: "es", sources_used: ["registry", "web"] }]);
  const m = (await db.query(`select * from horsegpt.chat_messages($1)`, [c])).rows.find((x) => x.id === r);
  expect(m.job === "pedigree" && m.status === "backup" && m.followups.length === 3 && m.attachments[0] === up
    && m.language === "es" && m.sources_used.includes("registry"), "meta wrong: " + JSON.stringify(m));
  expect(new Date(m.data_as_of).getUTCFullYear() === 2026, "data_as_of wrong");
  await mustFail(`select horsegpt.chat_message_meta($1, '{"status":"bogus"}')`, [r], /check constraint/);
  await as("authenticated", b);
  await mustFail(`select horsegpt.chat_message_meta($1, '{"job":"x"}')`, [r], /Message not found/);
});
await check("citations: one row per source, check marks, readable only with chat access", async () => {
  const a = await member();
  const b = await member();
  const { c, r, u } = await chatWithAnswer(a);
  const k = (await one(`select horsegpt.chat_set_citations($1, $2) k`, [r, JSON.stringify([
    { n: 1, title: "AQHA record", url: "https://example.test/aqha", source_kind: "registry", data_as_of: "2026-12-01" },
    { n: 2, title: "Wikipedia", url: "https://en.wikipedia.org/wiki/Sample_High_Blaze", source_kind: "web", quote: "sired by" }])])).k;
  expect(k === 2, "two rows expected");
  await db.query(`select horsegpt.chat_citation_check($1, 2, 'not_found')`, [r]);
  const rows = (await db.query(`select * from horsegpt.chat_citations($1)`, [r])).rows;
  expect(rows.length === 2 && rows[1].check_status === "not_found" && rows[0].source_kind === "registry", "rows wrong");
  await mustFail(`select horsegpt.chat_citation_check($1, 9, 'ok')`, [r], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.chat_set_citations($1, '[]')`, [u], /Message not found/);
  await mustFail(`select horsegpt.chat_set_citations($1, '[{"n":1,"url":"javascript:x"}]')`, [r], /check constraint/);
  await as("authenticated", b);
  expect((await db.query(`select * from horsegpt.chat_citations($1)`, [r])).rowCount === 0, "B read A's sources");
  await mustFail(`select horsegpt.chat_set_citations($1, '[]')`, [r], /Message not found/);
  await mustFail(`select horsegpt.chat_citation_check($1, 1, 'ok')`, [r], /Message not found/);
});
await check("search my chats finds my words only, not other members'", async () => {
  const a = await member();
  const b = await member();
  await chatWithAnswer(a, "When is the barrel futurity?", "In June [1]");
  await chatWithAnswer(b, "Barrel saddles please", "Here [1]");
  await as("authenticated", a);
  const hits = (await db.query(`select * from horsegpt.chat_search('futurity')`)).rows;
  expect(hits.length === 1 && /futurity/i.test(hits[0].snippet), "search wrong");
  expect((await db.query(`select * from horsegpt.chat_search('saddles')`)).rowCount === 0, "A found B's chat");
});
await check("export all and delete all: only my own chats", async () => {
  const a = await member();
  const b = await member();
  await chatWithAnswer(a);
  await chatWithAnswer(b);
  await as("authenticated", a);
  await db.query(`select horsegpt.memory_add('Has a mare named Pepper')`);
  const ex = (await one(`select horsegpt.chat_export_all() x`)).x;
  expect(ex.chats.length === 1 && ex.chats[0].messages.length === 2 && ex.memory.length === 1, "export wrong");
  const del = (await one(`select horsegpt.chat_delete_all() k`)).k;
  expect(del === 1, "delete all wrong");
  await as("authenticated", b);
  expect((await db.query(`select * from horsegpt.chat_list()`)).rowCount === 1, "B lost a chat");
});
// ---------------------------------------------------------------------------
// Limits: plan cap, question log survives deletes, monthly AI cap
// ---------------------------------------------------------------------------
await check("plan cap: Free = 3 a day with a soft-wall answer; no plan counts as Free; paid plans go past 3; members cannot set plan", async () => {
  const a = await member();
  await as("authenticated", a);
  await mustFail(`update horsegpt.accounts set plan_code = 'business' where user_id = $1`, [a], /permission denied/);
  const c = (await one(`select horsegpt.chat_new('L') id`)).id;
  // Every feature is free; only AI is limited. A member with no plan is on Free: 3 questions a day.
  for (let i = 0; i < 3; i++) await db.query(`select horsegpt.chat_add_message($1,'user','q')`, [c]);
  expect((await one(`select horsegpt.chat_quota() q`)).q === "plan", "no-plan member not capped at Free's 3");
  await mustFail(`select horsegpt.chat_add_message($1,'user','one more')`, [c], /HG_CHAT_LIMIT/);
  await asOwner();
  await setPlan(a, 'free');
  await as("authenticated", a);
  expect((await one(`select horsegpt.chat_quota() q`)).q === "plan", "free plan not capped at 3");
  await mustFail(`select horsegpt.chat_add_message($1,'user','one more')`, [c], /HG_CHAT_LIMIT/);
  const lim = await one(`select * from horsegpt.chat_limits()`);
  expect(lim.state === "plan" && lim.plan_label === "Free" && lim.daily_limit === 3 && lim.used_today === 3 && lim.resets_at, "limits wrong " + JSON.stringify(lim));
  await db.query(`select horsegpt.chat_add_message($1,'assistant','answers still save')`, [c]);
  // A paid plan lifts the daily cap past Free's 3 (safety caps still apply).
  await asOwner();
  await setPlan(a, 'pro');
  await as("authenticated", a);
  expect((await one(`select horsegpt.chat_quota() q`)).q === "ok", "paid plan still capped at 3");
  await db.query(`select horsegpt.chat_add_message($1,'user','paid question')`, [c]);
});
await check("deleting a chat does not reset the daily count", async () => {
  const a = await member();
  await asOwner();
  await setPlan(a, 'free');
  await as("authenticated", a);
  const c = (await one(`select horsegpt.chat_new('L') id`)).id;
  for (let i = 0; i < 3; i++) await db.query(`select horsegpt.chat_add_message($1,'user','q')`, [c]);
  await db.query(`select horsegpt.chat_delete($1)`, [c]);
  expect((await one(`select horsegpt.chat_quota() q`)).q === "plan", "delete reset the count");
});
await check("plan limits: members read, only admins change", async () => {
  const a = await member();
  const boss = await admin();
  await as("authenticated", a);
  const pl = (await db.query(`select plan_code, daily_questions from horsegpt.plan_limits order by rank`)).rows;
  expect(pl.length === 6 && pl[0].plan_code === "free" && pl[0].daily_questions === 3, "plans wrong");
  const u = await db.query(`update horsegpt.plan_limits set daily_questions = 999 where plan_code = 'free'`);
  expect(u.rowCount === 0, "member changed plan limits");
  await mustFail(`insert into horsegpt.plan_limits (plan_code, label, rank) values ('mine','Mine',99)`, [], /row-level security/);
  await as("authenticated", boss);
  const v = await db.query(`update horsegpt.plan_limits set daily_questions = 50 where plan_code = 'starter'`);
  expect(v.rowCount === 1, "admin could not change a plan");
  expect((await one(`select updated_by from horsegpt.plan_limits where plan_code = 'starter'`)).updated_by === boss, "updated_by not stamped");
});
await check("monthly AI cap: free share stops first, full cap makes everyone busy, alert once; members cannot read cap", async () => {
  const a = await member();
  const payer = await member();
  const boss = await admin();
  await asOwner();
  await setPlan(a, 'free');
  await setPlan(payer, 'pro');
  await as("authenticated", a);
  expect((await db.query(`select * from horsegpt.feature_switches where key like 'ai_%'`)).rowCount === 0, "member sees AI cap");
  const sw = await db.query(`update horsegpt.feature_switches set value = '1' where key = 'ai_monthly_cap_usd'`);
  expect(sw.rowCount === 0, "member changed the cap");
  await asOwner(); // the AI's money limits are the Owner's to change
  await db.query(`update horsegpt.admins set role = 'owner' where user_id = $1`, [boss]);
  await as("authenticated", boss);
  await db.query(`update horsegpt.feature_switches set value = '10' where key = 'ai_monthly_cap_usd'`);
  await db.query(`update horsegpt.feature_switches set value = '50' where key = 'ai_free_share_pct'`);
  await as("authenticated", a);
  await db.query(`select horsegpt.ai_usage_log('quick','ollama','m',100,100,6)`);
  expect((await one(`select horsegpt.chat_quota() q`)).q === "busy", "free member not stopped at free share");
  await as("authenticated", payer);
  expect((await one(`select horsegpt.chat_quota() q`)).q === "ok", "paying member stopped by free share");
  await db.query(`select horsegpt.ai_usage_log('quick','ollama','m',100,100,5)`);
  expect((await one(`select horsegpt.chat_quota() q`)).q === "busy", "full cap did not stop everyone");
  await db.query(`select horsegpt.ai_usage_log('quick','ollama','m',1,1,1)`);
  await as("authenticated", boss);
  const al = (await db.query(`select kind from horsegpt.ai_alerts order by kind`)).rows.map((r) => r.kind).join(",");
  expect(al === "cap_reached,free_share_reached", "alerts wrong: " + al);
  await db.query(`update horsegpt.ai_alerts set seen_at = now()`);
  await as("authenticated", a);
  expect((await db.query(`select * from horsegpt.ai_alerts`)).rowCount === 0, "member reads alerts");
});
// ---------------------------------------------------------------------------
// AI jobs (model switcher), prompts, helpers, usage
// ---------------------------------------------------------------------------
await check("model switcher: jobs need the no-training check to switch on; picker shows job names and plan locks", async () => {
  const a = await member();
  const boss = await admin();
  await as("authenticated", boss);
  await mustFail(`update horsegpt.ai_jobs set enabled = true where job = 'quick'`, [], /ai_jobs_training_rule/);
  await db.query(`update horsegpt.ai_jobs set no_training_confirmed = true, enabled = true where job in ('quick','deep','vet')`);
  await db.query(`update horsegpt.ai_jobs set plan_required = 'pro' where job = 'deep'`);
  await as("authenticated", a);
  // No plan = Free since 20261217264000 (one plan record), so a Pro-only job is locked for a no-plan member.
  expect((await db.query(`select * from horsegpt.ai_job_picker()`)).rows.find((r) => r.job === "deep").locked, "no-plan member not treated as Free");
  expect((await db.query(`update horsegpt.ai_jobs set model = 'x'`)).rowCount === 0, "member changed a job");
  await mustFail(`insert into horsegpt.ai_jobs (job, label, provider) values ('mine','Mine','other')`, [], /row-level security/);
  expect((await db.query(`select job from horsegpt.ai_jobs`)).rowCount === 3, "member sees switched-off jobs");
  await asOwner();
  await setPlan(a, 'free');
  await as("authenticated", a);
  const pick = (await db.query(`select job, label, locked, plan_label from horsegpt.ai_job_picker()`)).rows;
  const deep = pick.find((r) => r.job === "deep");
  expect(pick.length === 3 && deep.locked && deep.plan_label === "Pro" && deep.label === "Deep answer", "picker wrong " + JSON.stringify(pick));
  await mustFail(`select * from horsegpt.ai_job_config('deep')`, [], /HG_PLAN_LOCKED/);
  const vet = await one(`select * from horsegpt.ai_job_config('vet')`);
  expect(vet.job === "vet" && vet.fallback_model === "google/gemini-2.5-flash-lite", "vet config wrong");
  const off = await one(`select * from horsegpt.ai_job_config('pedigree')`);
  expect(off.job === "quick", "switched-off job did not fall back to quick");
});
await check("prompts: a new version for each change, put back as a newer one, on the rules page only; members read the active one", async () => {
  const a = await member();
  const boss = await admin();
  await asOwner();
  await db.query(`update horsegpt.admins set role = 'owner' where user_id = $1`, [boss]);
  await db.query(`insert into horsegpt.prompts (key, version, body, active) values ('test.versions', 1, 'The first words of this test', true)`);
  const save = `select horsegpt.admin_rule_set('prompt', 'test.versions', $1::jsonb, 'Trying it in a test')`;
  for (const who of [a, boss]) {
    await as("authenticated", who);
    await mustFail(`insert into horsegpt.prompts (key, version, body) values ('x',1,'y')`, [], /permission denied/);
    await mustFail(`select horsegpt.prompt_publish('test.versions', 'Other words')`, [], /permission denied/);
    await mustFail(`select horsegpt.prompt_activate('test.versions', 1)`, [], /permission denied/);
  }
  await as("authenticated", a);
  await mustFail(save, [JSON.stringify("Words from a member, not staff")], /HG_ADMIN_ONLY/);
  await as("authenticated", boss);
  await db.query(save, [JSON.stringify("The second words of this test")]);
  await as("authenticated", a);
  const second = await one(`select * from horsegpt.prompt_get('test.versions')`);
  expect(second.version === 2 && second.body === "The second words of this test", "active not v2");
  expect((await db.query(`select * from horsegpt.prompts`)).rowCount === 0, "member reads prompt table");
  await as("authenticated", boss);
  const h = await one(`select * from horsegpt.admin_rule_history('prompt', 'test.versions')`);
  await db.query(`select horsegpt.admin_rule_put_back('prompt', 'test.versions', $1, 'Trying it in a test')`, [h.id]);
  await as("authenticated", a);
  expect((await one(`select * from horsegpt.prompt_get('test.versions')`)).body === "The first words of this test", "put back failed");
  await as("authenticated", boss);
  expect((await db.query(`select * from horsegpt.prompts where key = 'test.versions'`)).rowCount === 3, "admin cannot see versions");
});
await check("AI helpers and their questions: members read enabled/active; admins write", async () => {
  const a = await member();
  const boss = await admin();
  await as("authenticated", a);
  const qs = (await db.query(`select qkey, choices from horsegpt.helper_questions where area_code = 'help' order by sort`)).rows;
  expect(qs.length === 4 && qs[0].choices.length === 4, "help questions wrong");
  await mustFail(`insert into horsegpt.ai_helpers (area_code, label) values ('feeding','Feeding')`, [], /row-level security/);
  await mustFail(`insert into horsegpt.helper_questions (area_code, qkey, question) values ('help','x','y?')`, [], /row-level security/);
  await as("authenticated", boss);
  await db.query(`insert into horsegpt.ai_helpers (area_code, label, job, enabled) values ('feeding','Feeding','quick', false)`);
  await db.query(`insert into horsegpt.helper_questions (area_code, qkey, question, answer_kind, active) values ('help','old','Old?','yes_no', false)`);
  await mustFail(`insert into horsegpt.helper_questions (area_code, qkey, version, question) values ('help','topic',2,'Dup active?')`, [], /helper_questions_one_active/);
  await as("authenticated", a);
  expect((await db.query(`select 1 from horsegpt.ai_helpers where area_code = 'feeding'`)).rowCount === 0, "member sees disabled helper");
  expect((await db.query(`select 1 from horsegpt.helper_questions where qkey = 'old'`)).rowCount === 0, "member sees inactive question");
});

await finish();
