// Chat, AI helpers, support and help: row-level security and function tests, run AS the signed-in role
// ("authenticated" with a JWT subject), as anon, and (where noted) as service_role. Each check is rolled back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_chat_support.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
async function check(name, fn) {
  await db.query("begin");
  try {
    await fn();
    passed++;
    console.log("ok   -", name);
  } catch (e) {
    failures.push(name);
    console.log("FAIL -", name, "\n      ", e.message);
  } finally {
    await db.query("rollback");
  }
}
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
async function asOwner() {
  await db.query("reset role");
}
async function mustFail(sql, params, pattern) {
  await db.query("savepoint s");
  try {
    await db.query(sql, params);
  } catch (e) {
    await db.query("rollback to savepoint s");
    if (pattern && !pattern.test(e.message)) throw new Error(`failed for the wrong reason: ${e.message}`);
    return;
  }
  throw new Error(`expected failure but it worked: ${sql}`);
}
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function one(sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}
async function n(sql, params = []) {
  return (await db.query(sql, params)).rows[0].n;
}
async function makeInvite(email) {
  const r = await db.query(
    `insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  return r.rows[0].code;
}
async function signUp(code, email, extra = {}) {
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
async function member() {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  return signUp(await makeInvite(email), email);
}
async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
async function memberNo(uid) {
  await asOwner();
  return (await one(`select member_no from horsegpt.accounts where user_id = $1`, [uid])).member_no;
}
// a chat with one question and one answer, owned by uid
async function chatWithAnswer(uid, q = "Who sired Sample High Blaze?", a = "Sample Dusty Grove [1]") {
  await as("authenticated", uid);
  const c = (await one(`select horsegpt.chat_new('Test chat') id`)).id;
  const u = (await one(`select horsegpt.chat_add_message($1,'user',$2) id`, [c, q])).id;
  const r = (await one(`select horsegpt.chat_add_message($1,'assistant',$2,'[{"id":1,"title":"Registry"}]','[]','test-model') id`, [c, a])).id;
  return { c, u, r };
}

const NEW_TABLES = ["plan_limits", "feature_switches", "ai_jobs", "prompts", "ai_helpers", "helper_questions", "ai_usage",
  "ai_alerts", "answer_cache", "answer_feedback", "answer_reports", "research_jobs", "fact_proposals", "saved_alerts",
  "glossary_terms", "help_articles", "support_tickets", "support_messages", "data_requests"];
const LOCKBOX_TABLES = ["projects", "project_members", "project_items", "message_citations", "question_log", "memory_items",
  "user_settings", "chat_documents", "shared_links"];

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

// accounts.plan_code is a read-only copy of the member's plan (20261217264000). Tests give plans the
// supported way: a horsegpt.plan_grants row; 'free' = no grant. Run as the owner.
async function setPlan(userId, plan) {
  if (plan === "free") await db.query(`delete from horsegpt.plan_grants where user_id = $1`, [userId]);
  else await db.query(`insert into horsegpt.plan_grants (user_id, plan_slug, reason) values ($1, $2, 'rls test')
    on conflict (user_id) do update set plan_slug = excluded.plan_slug`, [userId, plan]);
}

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

await check("prompts: versions, only admins publish or roll back; members read the active one", async () => {
  const a = await member();
  const boss = await admin();
  await as("authenticated", a);
  await mustFail(`select horsegpt.prompt_publish('test.versions', 'hack')`, [], /Only an admin/);
  await mustFail(`insert into horsegpt.prompts (key, version, body) values ('x',1,'y')`, [], /permission denied/);
  await as("authenticated", boss);
  expect((await one(`select horsegpt.prompt_publish('test.versions', 'v1 text') v`)).v === 1, "v1");
  expect((await one(`select horsegpt.prompt_publish('test.versions', 'v2 text', 'tighter') v`)).v === 2, "v2");
  await as("authenticated", a);
  expect((await one(`select * from horsegpt.prompt_get('test.versions')`)).body === "v2 text", "active not v2");
  expect((await db.query(`select * from horsegpt.prompts`)).rowCount === 0, "member reads prompt table");
  await mustFail(`select horsegpt.prompt_activate('test.versions', 1)`, [], /Only an admin/);
  await as("authenticated", boss);
  await db.query(`select horsegpt.prompt_activate('test.versions', 1)`);
  await mustFail(`select horsegpt.prompt_activate('test.versions', 9)`, [], /HG_NOT_FOUND/);
  expect((await one(`select * from horsegpt.prompt_get('test.versions')`)).version === 1, "rollback failed");
  expect((await db.query(`select * from horsegpt.prompts where key = 'test.versions'`)).rowCount === 2, "admin cannot see versions");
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

await check("AI usage: members log calls (cost capped per job), cannot read the log; admins see totals", async () => {
  const a = await member();
  const b = await member();
  const boss = await admin();
  await as("authenticated", boss);
  await db.query(`update horsegpt.ai_jobs set max_cost_usd = 0.05 where job = 'quick'`);
  await as("authenticated", a);
  await db.query(`select horsegpt.ai_usage_log('quick','ollama','m1',1000,500,9.99,'ok',1200)`);
  await db.query(`select horsegpt.ai_usage_log('quick','gemini','m2',10,5,0.001,'backup')`);
  expect((await db.query(`select * from horsegpt.ai_usage`)).rowCount === 0, "member reads usage");
  await mustFail(`insert into horsegpt.ai_usage (cost_usd) values (1)`, [], /permission denied/);
  await mustFail(`select * from horsegpt.admin_ai_usage()`, [], /Only an admin/);
  await as("authenticated", b);
  await mustFail(`select horsegpt.ai_usage_log('quick','ollama','m',1,1,0,'weird')`, [], /check constraint/);
  await as("authenticated", boss);
  const rows = (await db.query(`select * from horsegpt.ai_usage order by id`)).rows;
  expect(rows.length === 2 && Number(rows[0].cost_usd) === 0.05 && rows[0].user_id === a, "cap or owner wrong");
  const sum = (await db.query(`select sum(calls)::int c, sum(cost_usd) s from horsegpt.admin_ai_usage()`)).rows[0];
  expect(sum.c === 2 && Number(sum.s) === 0.051, "admin totals wrong " + JSON.stringify(sum));
});

await check("AI usage: 120 calls a minute per member", async () => {
  const a = await member();
  await as("authenticated", a);
  await db.query(`select horsegpt.ai_usage_log('quick','ollama','m',1,1,0) from generate_series(1,120)`);
  await mustFail(`select horsegpt.ai_usage_log('quick','ollama','m',1,1,0)`, [], /HG_RATE_LIMIT/);
});

await check("feature switches: members read public ones, admins change them", async () => {
  const a = await member();
  const boss = await admin();
  await as("authenticated", a);
  const sw = (await db.query(`select key, enabled, value from horsegpt.feature_switches`)).rows;
  expect(sw.find((r) => r.key === "image_making").enabled === false, "image making should be off");
  expect(sw.find((r) => r.key === "empty_chat_examples").value.length === 3, "example chips missing");
  const u = await db.query(`update horsegpt.feature_switches set enabled = true where key = 'image_making'`);
  expect(u.rowCount === 0, "member flipped a switch");
  await as("authenticated", boss);
  expect((await db.query(`update horsegpt.feature_switches set enabled = false where key = 'memory'`)).rowCount === 1, "admin could not flip");
});

// ---------------------------------------------------------------------------
// Answer cache
// ---------------------------------------------------------------------------
await check("answer cache: only server key or admin writes; members read through cache_get", async () => {
  const a = await member();
  const boss = await admin();
  await as("authenticated", a);
  await mustFail(`select horsegpt.cache_put('q','quick','en','','planted','[]')`, [], /permission denied|Only the server/);
  await as("service_role", null);
  await db.query(`select horsegpt.cache_put('Who won the 2025 NFR barrels?','quick','en','v1','Somebody [1]','[{"n":1}]')`);
  await as("authenticated", boss);
  await db.query(`select horsegpt.cache_put('Admin question here','quick','en','','A','[]')`);
  await as("authenticated", a);
  const hit = await db.query(`select * from horsegpt.cache_get('who won the 2025 NFR barrels', 'quick', 'en', 'v1')`);
  expect(hit.rowCount === 1 && hit.rows[0].answer === "Somebody [1]", "cache miss on same question");
  const stale = await db.query(`select * from horsegpt.cache_get('who won the 2025 NFR barrels', 'quick', 'en', 'v2')`);
  expect(stale.rowCount === 0, "data change should miss the cache");
  expect((await db.query(`select * from horsegpt.answer_cache`)).rowCount === 0, "member reads cache table");
  await as("authenticated", boss);
  expect((await one(`select hits from horsegpt.answer_cache where data_version = 'v1'`)).hits === 1, "hits not counted");
});

// ---------------------------------------------------------------------------
// Projects and sharing
// ---------------------------------------------------------------------------
await check("projects: owner makes, lists, archives, deletes; strangers see nothing", async () => {
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  const p = (await one(`select horsegpt.project_create('Pepper futurity 2027', 'Keep answers short') id`)).id;
  const c = (await one(`select horsegpt.chat_new('Entry plan', $1) id`, [p])).id;
  let pl = (await db.query(`select * from horsegpt.project_list()`)).rows;
  expect(pl.length === 1 && pl[0].role === "owner" && pl[0].chat_count === 1 && pl[0].instructions === "Keep answers short", "list wrong");
  expect((await db.query(`select id from horsegpt.chat_list(false, $1)`, [p])).rows[0].id === c, "project chat list wrong");
  await db.query(`select horsegpt.project_update($1, null, null, true)`, [p]);
  expect((await one(`select archived from horsegpt.project_list()`)).archived, "archive failed");
  await as("authenticated", b);
  expect((await db.query(`select * from horsegpt.project_list()`)).rowCount === 0, "B sees A's project");
  expect((await db.query(`select * from horsegpt.chat_list(false, $1)`, [p])).rowCount === 0, "B lists A's project chats");
  await mustFail(`select horsegpt.project_update($1, 'Hacked')`, [p], /Project not found/);
  await mustFail(`select horsegpt.project_delete($1)`, [p], /Project not found/);
  await mustFail(`select horsegpt.chat_new('x', $1)`, [p], /Project not found/);
  await mustFail(`select horsegpt.chat_move($1, null)`, [c], /Chat not found/);
  await as("authenticated", a);
  await db.query(`select horsegpt.project_delete($1)`, [p]);
  expect((await db.query(`select project_id from horsegpt.chat_list()`)).rows[0].project_id === null, "chat lost on project delete");
});

await check("shared projects: viewer reads, editor adds, removed member's chats leave; blocks refused", async () => {
  const a = await member();
  const viewer = await member();
  const editor = await member();
  const blocker = await member();
  const vNo = await memberNo(viewer);
  const eNo = await memberNo(editor);
  const bNo = await memberNo(blocker);
  const { c } = await chatWithAnswer(a);
  const p = (await one(`select horsegpt.project_create('Team') id`)).id;
  await db.query(`select horsegpt.chat_move($1, $2)`, [c, p]);
  await db.query(`select horsegpt.project_share($1, $2, 'viewer')`, [p, vNo]);
  await db.query(`select horsegpt.project_share($1, $2, 'editor')`, [p, eNo]);
  await mustFail(`select horsegpt.project_share($1, $2, 'boss')`, [p, vNo], /HG_BAD_ROLE/);
  await mustFail(`select horsegpt.project_share($1, $2, 'viewer')`, [p, await memberNo(a)], /HG_SELF/);
  await as("authenticated", blocker);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [a]);
  await as("authenticated", a);
  await mustFail(`select horsegpt.project_share($1, $2, 'viewer')`, [p, bNo], /HG_BLOCKED/);
  const mem = (await db.query(`select role from horsegpt.project_members($1) order by role`, [p])).rows.map((r) => r.role).join(",");
  expect(mem === "editor,owner,viewer", "members wrong: " + mem);
  await as("authenticated", viewer);
  expect((await db.query(`select * from horsegpt.chat_messages($1)`, [c])).rowCount === 2, "viewer cannot read");
  await mustFail(`select horsegpt.chat_add_message($1,'user','hi')`, [c], /HG_VIEW_ONLY/);
  await mustFail(`select horsegpt.chat_new('v', $1)`, [p], /Project not found/);
  await mustFail(`select horsegpt.project_share($1, $2, 'editor')`, [p, vNo], /Project not found/);
  await as("authenticated", editor);
  await db.query(`select horsegpt.chat_add_message($1,'user','Editor note')`, [c]);
  const ec = (await one(`select horsegpt.chat_new('Editor chat', $1) id`, [p])).id;
  await db.query(`select horsegpt.chat_add_message($1,'user','editor question')`, [ec]);
  const msgs = (await db.query(`select role, author_name from horsegpt.chat_messages($1)`, [c])).rows;
  expect(msgs.length === 3 && msgs[2].author_name === "Test R.", "author name missing");
  await db.query(`select horsegpt.chat_delete($1)`, [c]); // not the owner: deletes nothing
  await mustFail(`select horsegpt.chat_update($1, 'Mine now')`, [c], /Chat not found/);
  await mustFail(`select * from horsegpt.share_create($1)`, [c], /Chat not found/);
  await as("authenticated", a);
  expect((await db.query(`select * from horsegpt.chat_messages($1)`, [c])).rowCount === 3, "editor deleted owner's chat");
  expect((await db.query(`select * from horsegpt.chat_list(false, $1)`, [p])).rowCount === 2, "owner does not see editor chat");
  await db.query(`select horsegpt.project_unshare($1, $2)`, [p, eNo]);
  expect((await db.query(`select * from horsegpt.chat_list(false, $1)`, [p])).rowCount === 1, "removed member's chat still in project");
  await as("authenticated", editor);
  expect((await db.query(`select * from horsegpt.chat_messages($1)`, [c])).rowCount === 0, "removed editor still reads");
  expect((await db.query(`select * from horsegpt.chat_list()`)).rows.some((r) => r.id === ec), "removed editor lost own chat");
  await as("authenticated", viewer);
  await db.query(`select horsegpt.project_leave($1)`, [p]);
  expect((await db.query(`select * from horsegpt.project_list()`)).rowCount === 0, "leave failed");
  await mustFail(`select horsegpt.project_leave($1)`, [p], /Project not found/);
});

await check("project items: files and visible horses; viewers cannot add; hidden or private horses refused", async () => {
  const a = await member();
  const b = await member();
  const v = await member();
  await as("authenticated", b);
  const priv = (await one(`insert into horsegpt.animals (name, visibility) values ('Secret','private') returning id`)).id;
  const pub = (await one(`insert into horsegpt.animals (name) values ('Public Horse') returning id`)).id;
  await as("authenticated", a);
  const own = (await one(`insert into horsegpt.animals (name) values ('Pepper') returning id`)).id;
  const p = (await one(`select horsegpt.project_create('Items') id`)).id;
  await db.query(`select horsegpt.project_share($1, $2, 'viewer')`, [p, await memberNo(v)]);
  await as("authenticated", a);
  const file = randomUUID();
  await db.query(`select horsegpt.project_add_item($1,'file',$2)`, [p, file]);
  await db.query(`select horsegpt.project_add_item($1,'horse',$2)`, [p, own]);
  await db.query(`select horsegpt.project_add_item($1,'horse',$2)`, [p, pub]);
  await mustFail(`select horsegpt.project_add_item($1,'horse',$2)`, [p, priv], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.project_add_item($1,'car',$2)`, [p, file], /HG_BAD_KIND/);
  const items = (await db.query(`select kind, horse_name from horsegpt.project_items($1)`, [p])).rows;
  expect(items.length === 3 && items.some((i) => i.horse_name === "Pepper"), "items wrong");
  await as("authenticated", v);
  expect((await db.query(`select * from horsegpt.project_items($1)`, [p])).rowCount === 3, "viewer cannot see items");
  await mustFail(`select horsegpt.project_add_item($1,'file',$2)`, [p, randomUUID()], /Project not found/);
  await mustFail(`select horsegpt.project_remove_item($1,'file',$2)`, [p, file], /Project not found/);
  await as("authenticated", b);
  expect((await db.query(`select * from horsegpt.project_items($1)`, [p])).rowCount === 0, "stranger sees items");
  await as("authenticated", a);
  await db.query(`select horsegpt.project_remove_item($1,'file',$2)`, [p, file]);
  expect((await db.query(`select * from horsegpt.project_items($1)`, [p])).rowCount === 2, "remove failed");
});

// ---------------------------------------------------------------------------
// Memory and settings
// ---------------------------------------------------------------------------
await check("memory: add, edit, delete, clear; switched off = not used and not added; private to owner", async () => {
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  const m1 = (await one(`select horsegpt.memory_add('Rides barrels') id`)).id;
  await db.query(`select horsegpt.memory_add('Mare named Pepper')`);
  await db.query(`select horsegpt.memory_update($1, 'Rides barrels and poles')`, [m1]);
  expect((await db.query(`select * from horsegpt.memory_context()`)).rowCount === 2, "context wrong");
  await db.query(`select horsegpt.memory_delete($1)`, [m1]);
  const ctx = (await db.query(`select body from horsegpt.memory_context()`)).rows.map((r) => r.body);
  expect(ctx.length === 1 && !ctx.some((x) => /barrels/.test(x)), "deleted note still used");
  await db.query(`select horsegpt.settings_set('{"memory_on": false}')`);
  expect((await db.query(`select * from horsegpt.memory_context()`)).rowCount === 0, "memory used while off");
  expect((await db.query(`select * from horsegpt.memory_list()`)).rowCount === 1, "list should still show notes");
  await mustFail(`select horsegpt.memory_add('x')`, [], /HG_MEMORY_OFF/);
  await as("authenticated", b);
  expect((await db.query(`select * from horsegpt.memory_list()`)).rowCount === 0, "B sees A's notes");
  await mustFail(`select id from horsegpt_lockbox.memory_items limit 1`, [], /permission denied/);
  await as("authenticated", a);
  const ml = (await db.query(`select id from horsegpt.memory_list()`)).rows[0].id;
  await as("authenticated", b);
  await mustFail(`select horsegpt.memory_delete($1)`, [ml], /Note not found/);
  await mustFail(`select horsegpt.memory_update($1, 'x')`, [ml], /Note not found/);
  await as("authenticated", a);
  expect((await one(`select horsegpt.memory_clear() k`)).k === 1, "clear wrong");
});

await check("settings: defaults, partial saves, bad values refused, private per member", async () => {
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  const d = await one(`select * from horsegpt.settings_get()`);
  expect(d.memory_on === true && d.default_job === "quick" && d.look === "light" && d.mode === "auto" && d.sources.length === 3, "defaults wrong");
  await db.query(`select horsegpt.settings_set($1)`, [{ custom_instructions: "Short answers", look: "dark", language: "es", sources: ["web"] }]);
  await db.query(`select horsegpt.settings_set('{"mode":"horse"}')`);
  const s = await one(`select * from horsegpt.settings_get()`);
  expect(s.custom_instructions === "Short answers" && s.look === "dark" && s.mode === "horse" && s.language === "es" && s.sources.join() === "web", "save wrong");
  await mustFail(`select horsegpt.settings_set('{"look":"neon"}')`, [], /check constraint/);
  await mustFail(`select horsegpt.settings_set('{"sources":["darkweb"]}')`, [], /check constraint/);
  await as("authenticated", b);
  expect((await one(`select * from horsegpt.settings_get()`)).custom_instructions === null, "B sees A's settings");
});

// ---------------------------------------------------------------------------
// Side documents
// ---------------------------------------------------------------------------
await check("side documents: save to chat/project/own horse, edit, list, delete; others refused", async () => {
  const a = await member();
  const b = await member();
  await as("authenticated", b);
  const bh = (await one(`insert into horsegpt.animals (name) values ('B Horse') returning id`)).id;
  const { c } = await chatWithAnswer(a);
  const h = (await one(`insert into horsegpt.animals (name) values ('Pepper') returning id`)).id;
  const d = (await one(`select horsegpt.doc_save(null, 'Sale ad', 'sale_ad', 'markdown', '# Pepper for sale', $1, null, $2) id`, [c, h])).id;
  await db.query(`select horsegpt.doc_save($1, null, null, 'csv', 'a,b')`, [d]);
  const g = await one(`select * from horsegpt.doc_get($1)`, [d]);
  expect(g.format === "csv" && g.body === "a,b" && g.title === "Sale ad" && g.animal_id === h, "doc wrong");
  await mustFail(`select horsegpt.doc_save(null, 'x', 'other', 'markdown', 'y', null, null, $1)`, [bh], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.doc_save(null, 'x', 'poem')`, [], /check constraint/);
  expect((await db.query(`select * from horsegpt.doc_list(null, $1)`, [c])).rowCount === 1, "list wrong");
  await as("authenticated", b);
  expect((await db.query(`select * from horsegpt.doc_get($1)`, [d])).rowCount === 0, "B read A's doc");
  await mustFail(`select horsegpt.doc_save($1, 'Hacked')`, [d], /Document not found/);
  await mustFail(`select horsegpt.doc_delete($1)`, [d], /Document not found/);
  await mustFail(`select horsegpt.doc_save(null, 'x', 'other', 'markdown', '', $1)`, [c], /Chat not found/);
  await as("authenticated", a);
  await db.query(`select horsegpt.doc_delete($1)`, [d]);
  expect((await db.query(`select * from horsegpt.doc_list()`)).rowCount === 0, "delete failed");
});

await check("side documents in a shared project: editor edits, viewer reads only", async () => {
  const a = await member();
  const ed = await member();
  const vw = await member();
  await as("authenticated", a);
  const p = (await one(`select horsegpt.project_create('Docs') id`)).id;
  await db.query(`select horsegpt.project_share($1, $2, 'editor')`, [p, await memberNo(ed)]);
  await as("authenticated", a);
  await db.query(`select horsegpt.project_share($1, $2, 'viewer')`, [p, await memberNo(vw)]);
  await as("authenticated", a);
  const d = (await one(`select horsegpt.doc_save(null, 'Feed plan', 'feed_plan', 'markdown', 'hay', null, $1) id`, [p])).id;
  await as("authenticated", ed);
  await db.query(`select horsegpt.doc_save($1, null, null, null, 'hay and oats')`, [d]);
  await as("authenticated", vw);
  expect((await one(`select body from horsegpt.doc_get($1)`, [d])).body === "hay and oats", "viewer cannot read");
  await mustFail(`select horsegpt.doc_save($1, null, null, null, 'nope')`, [d], /Document not found/);
  await mustFail(`select horsegpt.doc_save(null, 'v', 'other', 'markdown', '', null, $1)`, [p], /Project not found/);
});

// ---------------------------------------------------------------------------
// Share links
// ---------------------------------------------------------------------------
await check("share links: answer or whole chat; members open read-only copy; revoke turns it off; anon refused", async () => {
  const a = await member();
  const b = await member();
  const { c, r, u } = await chatWithAnswer(a);
  await db.query(`select horsegpt.chat_add_message($1,'user','second question')`, [c]);
  const ans = await one(`select * from horsegpt.share_create($1, $2)`, [c, r]);
  const whole = await one(`select * from horsegpt.share_create($1)`, [c]);
  expect(/^[A-Za-z0-9_-]{32}$/.test(ans.token), "token format");
  await mustFail(`select * from horsegpt.share_create($1, $2)`, [c, u], /HG_NOT_FOUND/);
  expect((await db.query(`select * from horsegpt.share_list()`)).rowCount === 2, "share list wrong");
  await as("anon", null);
  await mustFail(`select * from horsegpt.share_view($1)`, [ans.token], /permission denied/);
  await as("authenticated", b);
  await mustFail(`select * from horsegpt.share_create($1)`, [c], /Chat not found/);
  const v = await one(`select * from horsegpt.share_view($1)`, [ans.token]);
  expect(v.status === "ok" && v.kind === "answer" && v.snapshot.length === 2 && v.snapshot[1].content === "Sample Dusty Grove [1]", "answer snapshot wrong " + JSON.stringify(v));
  const w = await one(`select * from horsegpt.share_view($1)`, [whole.token]);
  expect(w.snapshot.length === 3, "chat snapshot wrong");
  const mine = (await one(`select horsegpt.share_continue($1) id`, [ans.token])).id;
  expect((await db.query(`select * from horsegpt.chat_messages($1)`, [mine])).rowCount === 2, "continue did not copy");
  expect((await db.query(`select * from horsegpt.chat_messages($1)`, [c])).rowCount === 0, "share opened the original chat");
  expect((await db.query(`select * from horsegpt.share_list()`)).rowCount === 0, "B sees A's links");
  await mustFail(`select horsegpt.share_revoke($1)`, [ans.id], /Link not found/);
  expect((await one(`select status from horsegpt.share_view('nope')`)).status === "not_found", "unknown token");
  await as("authenticated", a);
  await db.query(`select horsegpt.share_revoke($1)`, [ans.id]);
  expect((await one(`select views from horsegpt.share_list() where id = $1`, [ans.id])).views === 1, "views not counted");
  await as("authenticated", b);
  const off = await one(`select * from horsegpt.share_view($1)`, [ans.token]);
  expect(off.status === "revoked" && off.snapshot === null, "revoked link still shows");
  await mustFail(`select horsegpt.share_continue($1)`, [ans.token], /HG_LINK_OFF/);
});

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
  expect(hits.length === 1 && hits[0].slug === "cancel-plan" && hits[0].screen_path === "/me/plan", "search wrong " + JSON.stringify(hits));
  expect((await db.query(`select * from horsegpt.help_articles`)).rowCount === 1, "member sees a draft");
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

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
