// Row-level security and sign-up gate tests, run AS the signed-in role
// ("authenticated" with a JWT subject), never as the service key.
// Usage: DATABASE_URL=postgres://... [APPLY_MIGRATIONS=1] node scripts/rls-test.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, mustFail } from "./harness.mjs";
import { asOwner, member, admin } from "./helpers.mjs";

await check("blocking hides that member's pages and horses from the blocker only; unblock brings them back", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const c = await member();
  await as("authenticated", b);
  const f = await db.query(`insert into horsegpt.profiles (kind, slug, name) values ('farm','b-farm','B Farm') returning id`);
  await db.query(`insert into horsegpt.animals (name, farm_id) values ('B Horse', $1)`, [f.rows[0].id]);
  await as("authenticated", a);
  await mustFail(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [c, b], /row-level security/);
  await mustFail(`insert into horsegpt.blocks (blocked) values ($1)`, [a], /blocks_not_self/);
  await mustFail(`insert into horsegpt.blocks (blocked) values ($1)`, [randomUUID()], /row-level security|foreign key/);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [b]);
  const p = await db.query(`select count(*)::int n from horsegpt.profiles where owner_id = $1`, [b]);
  const h = await db.query(`select count(*)::int n from horsegpt.animals where owner_id = $1`, [b]);
  if (p.rows[0].n !== 0 || h.rows[0].n !== 0) throw new Error("blocker still sees blocked member's page or horse");
  const list = await db.query(`select blocked, display_name from horsegpt.my_blocks()`);
  if (list.rowCount !== 1 || list.rows[0].blocked !== b) throw new Error("block list wrong");
  await as("authenticated", c);
  const cp = await db.query(`select count(*)::int n from horsegpt.profiles where owner_id = $1`, [b]);
  if (cp.rows[0].n !== 1) throw new Error("another member lost sight of the page");
  const cb = await db.query(`select count(*)::int n from horsegpt.blocks`);
  if (cb.rows[0].n !== 0) throw new Error("member can read someone else's blocks");
  const cdel = await db.query(`delete from horsegpt.blocks where blocker = $1`, [a]);
  if (cdel.rowCount !== 0) throw new Error("member removed someone else's block");
  await as("authenticated", a);
  await db.query(`delete from horsegpt.blocks where blocked = $1`, [b]);
  const back = await db.query(`select count(*)::int n from horsegpt.profiles where owner_id = $1`, [b]);
  if (back.rows[0].n !== 1) throw new Error("unblock did not bring the page back");
});
await check("reports: members report others (not themselves), see only their own, and get 10 a day", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const others = [];
  for (let i = 0; i < 8; i++) others.push(await member());
  await as("authenticated", b);
  const f = await db.query(`insert into horsegpt.profiles (kind, slug, name) values ('farm','rep-farm','Rep Farm') returning id`);
  const h = await db.query(`insert into horsegpt.animals (name, farm_id) values ('Rep Horse', $1) returning id`, [f.rows[0].id]);
  await mustFail(`select horsegpt.report_item('profile', $1, 'spam')`, [f.rows[0].id], /HG_OWN_ITEM/);
  await as("authenticated", a);
  await mustFail(`select horsegpt.report_item('profile', $1, 'made-up')`, [f.rows[0].id], /HG_BAD_REASON/);
  await mustFail(`select horsegpt.report_item('profile', $1, 'spam')`, [randomUUID()], /HG_NOT_FOUND/);
  await db.query(`select horsegpt.report_item('profile', $1, 'spam', 'selling fake papers')`, [f.rows[0].id]);
  await db.query(`select horsegpt.report_item('profile', $1, 'spam')`, [f.rows[0].id]); // same open report: no duplicate
  await db.query(`select horsegpt.report_item('animal', $1, 'animal_welfare')`, [h.rows[0].id]);
  await db.query(`select horsegpt.report_item('member', $1, 'harassment')`, [b]);
  const mine = await db.query(`select count(*)::int n from horsegpt.reports`);
  if (mine.rows[0].n !== 3) throw new Error(`reporter sees ${mine.rows[0].n} reports`);
  await mustFail(`insert into horsegpt.reports (target_kind, target_id, reason) values ('member', $1, 'spam')`, [b], /permission denied/);
  await mustFail(`select * from horsegpt.admin_reports()`, [], /Only an admin/);
  await mustFail(`select horsegpt.admin_resolve_report(gen_random_uuid(), 'hide')`, [], /Only an admin/);
  await mustFail(`select * from horsegpt.admin_report_log()`, [], /Only an admin/);
  for (let i = 0; i < 7; i++) await db.query(`select horsegpt.report_item('member', $1, 'spam')`, [others[i]]);
  await mustFail(`select horsegpt.report_item('member', $1, 'other')`, [others[7]], /HG_REPORT_LIMIT/);
  await as("authenticated", b);
  const theirs = await db.query(`select count(*)::int n from horsegpt.reports`);
  if (theirs.rows[0].n !== 0) throw new Error("reported member can read the reports");
  const log = await db.query(`select count(*)::int n from horsegpt.report_actions`);
  if (log.rows[0].n !== 0) throw new Error("member can read the action log");
});
await check("admin hides a reported page: hidden from members, seen by owner and admin, logged; owner can't unhide", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const c = await member();
  const boss = await admin();
  await as("authenticated", b);
  const f = await db.query(`insert into horsegpt.profiles (kind, slug, name) values ('farm','hide-farm','Hide Farm') returning id`);
  await db.query(`insert into horsegpt.animals (name, farm_id) values ('Hide Horse', $1)`, [f.rows[0].id]);
  await as("authenticated", a);
  await db.query(`select horsegpt.report_item('profile', $1, 'fake')`, [f.rows[0].id]);
  await as("authenticated", c);
  await db.query(`select horsegpt.report_item('profile', $1, 'spam')`, [f.rows[0].id]);
  await as("authenticated", boss);
  const q = await db.query(`select id, target_label, target_href, reporter_name, same_target_open from horsegpt.admin_reports('open') where target_id = $1`, [f.rows[0].id]);
  if (q.rowCount !== 2 || q.rows[0].target_label !== "Hide Farm" || q.rows[0].target_href !== "/profiles/hide-farm" || q.rows[0].same_target_open !== 2)
    throw new Error("queue wrong: " + JSON.stringify(q.rows));
  const n = await db.query(`select horsegpt.admin_resolve_report($1, 'hide', 'fake papers') n`, [q.rows[0].id]);
  if (n.rows[0].n !== 2) throw new Error("both open reports on the page should close");
  await mustFail(`select horsegpt.admin_resolve_report($1, 'no_action')`, [q.rows[0].id], /HG_NOT_OPEN/);
  const log = await db.query(`select action, admin_name, target_label from horsegpt.admin_report_log()`);
  if (log.rowCount !== 2 || log.rows[0].action !== "hide" || log.rows[0].target_label !== "Hide Farm") throw new Error("log wrong");
  const seenAdmin = await db.query(`select hidden_at from horsegpt.profiles where id = $1`, [f.rows[0].id]);
  if (seenAdmin.rowCount !== 1 || !seenAdmin.rows[0].hidden_at) throw new Error("admin cannot see the hidden page");
  await as("authenticated", a);
  const seenA = await db.query(`select count(*)::int n from horsegpt.profiles where id = $1`, [f.rows[0].id]);
  if (seenA.rows[0].n !== 0) throw new Error("members still see the hidden page");
  const mineA = await db.query(`select status from horsegpt.reports where target_id = $1`, [f.rows[0].id]);
  if (mineA.rows[0].status !== "hidden") throw new Error("reporter's report not closed");
  await as("authenticated", b);
  const own = await db.query(`select count(*)::int n from horsegpt.profiles where id = $1 and hidden_at is not null`, [f.rows[0].id]);
  if (own.rows[0].n !== 1) throw new Error("owner cannot see their hidden page");
  await mustFail(`update horsegpt.profiles set hidden_at = null where id = $1`, [f.rows[0].id], /Only an admin/);
  await mustFail(`insert into horsegpt.profiles (kind, slug, name, hidden_at) values ('farm','sneak-farm','Sneak', now())`, [], /cannot be set/);
  await as("authenticated", c);
  await db.query(`select horsegpt.report_item('member', $1, 'harassment')`, [b]);
  await as("authenticated", boss);
  const mq = await db.query(`select id from horsegpt.admin_reports('open') where target_id = $1`, [b]);
  await db.query(`select horsegpt.admin_resolve_report($1, 'hide')`, [mq.rows[0].id]);
  await as("authenticated", a);
  const horses = await db.query(`select count(*)::int n from horsegpt.animals where owner_id = $1`, [b]);
  if (horses.rows[0].n !== 0) throw new Error("hiding a member left their horses visible");
});
await check("admin 'no action' closes the report and leaves the item visible", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const boss = await admin();
  await as("authenticated", b);
  const f = await db.query(`insert into horsegpt.profiles (kind, slug, name) values ('farm','ok-farm','OK Farm') returning id`);
  await as("authenticated", a);
  await db.query(`select horsegpt.report_item('profile', $1, 'other')`, [f.rows[0].id]);
  await as("authenticated", boss);
  const q = await db.query(`select id from horsegpt.admin_reports('open') where target_id = $1`, [f.rows[0].id]);
  await db.query(`select horsegpt.admin_resolve_report($1, 'no_action', 'looks fine')`, [q.rows[0].id]);
  await as("authenticated", a);
  const seen = await db.query(`select count(*)::int n from horsegpt.profiles where id = $1`, [f.rows[0].id]);
  if (seen.rows[0].n !== 1) throw new Error("page hidden after no action");
});
await check("daily limits: 20 new pages and 50 new horses for members; admins have none", async () => {
  await asOwner();
  const a = await member();
  const boss = await admin();
  await as("authenticated", a);
  const f = await db.query(`insert into horsegpt.profiles (kind, slug, name) values ('farm','lim-farm-0','Lim 0') returning id`);
  for (let i = 1; i < 20; i++) await db.query(`insert into horsegpt.profiles (kind, slug, name) values ('rider',$1,'Lim')`, [`lim-rider-${i}`]);
  await mustFail(`insert into horsegpt.profiles (kind, slug, name) values ('rider','lim-rider-x','Lim')`, [], /HG_RATE_LIMIT/);
  for (let i = 0; i < 50; i++) await db.query(`insert into horsegpt.animals (name, farm_id) values ('H', $1)`, [f.rows[0].id]);
  await mustFail(`insert into horsegpt.animals (name, farm_id) values ('H', $1)`, [f.rows[0].id], /HG_RATE_LIMIT/);
  await as("authenticated", boss);
  for (let i = 0; i < 21; i++) await db.query(`insert into horsegpt.profiles (kind, slug, name) values ('rider',$1,'Adm')`, [`adm-rider-${i}`]);
});
await check("support replies: 10 seeded; only admins read and change them", async () => {
  await asOwner();
  const a = await member();
  const boss = await admin();
  await as("authenticated", a);
  const seen = await db.query(`select count(*)::int n from horsegpt.support_replies`);
  if (seen.rows[0].n !== 0) throw new Error("member can read support replies");
  await mustFail(`insert into horsegpt.support_replies (topic, title, body) values ('x_y','Hi','Body')`, [], /row-level security/);
  await as("authenticated", boss);
  const all = await db.query(`select topic, body from horsegpt.support_replies order by sort`);
  if (all.rowCount !== 10) throw new Error(`admin sees ${all.rowCount}`);
  const billing = all.rows.find((r) => r.topic === "billing");
  if (!billing || !/paid plans are not open yet/i.test(billing.body)) throw new Error("billing reply wrong");
  await db.query(`update horsegpt.support_replies set body = body || ' Thanks.' where topic = 'billing'`);
});
await check("answer test: only admins read questions and start, record and finish runs", async () => {
  await asOwner();
  const a = await member();
  const boss = await admin();
  await as("authenticated", a);
  const q = await db.query(`select count(*)::int n from horsegpt.answer_test_questions`);
  if (q.rows[0].n !== 0) throw new Error("member can read test questions");
  await mustFail(`select horsegpt.answer_test_start('m')`, [], /Only an admin/);
  await mustFail(`select horsegpt.answer_test_record(gen_random_uuid(), 1, 'a', true, '[]', true)`, [], /Only an admin/);
  await mustFail(`select * from horsegpt.answer_test_finish(gen_random_uuid())`, [], /Only an admin/);
  await as("authenticated", boss);
  const qs = await db.query(`select id from horsegpt.answer_test_questions where active order by id limit 3`);
  const all = await db.query(`select count(*)::int n from horsegpt.answer_test_questions`);
  if (all.rows[0].n !== 100) throw new Error(`expected 100 questions, found ${all.rows[0].n}`);
  const run = (await db.query(`select horsegpt.answer_test_start('test-model') id`)).rows[0].id;
  await db.query(`select horsegpt.answer_test_record($1, $2, 'Bred by X [1]', true, '[{"id":1}]', true, 'm', 900)`, [run, qs.rows[0].id]);
  await db.query(`select horsegpt.answer_test_record($1, $2, 'UNKNOWN', false, '[]', false, 'm', 800)`, [run, qs.rows[1].id]);
  await db.query(`select horsegpt.answer_test_record($1, $2, 'ok [1]', true, '[]', true, 'm', 700)`, [run, qs.rows[2].id]);
  const fin = await db.query(`select * from horsegpt.answer_test_finish($1, 'night run')`, [run]);
  if (fin.rows[0].passed !== 2 || fin.rows[0].total !== 3) throw new Error(JSON.stringify(fin.rows[0]));
  await mustFail(`select horsegpt.answer_test_record($1, $2, 'late', true, '[]', true)`, [run, qs.rows[0].id], /HG_RUN_CLOSED/);
  await mustFail(`insert into horsegpt.answer_test_runs (model) values ('x')`, [], /permission denied/);
  await as("authenticated", a);
  const runs = await db.query(`select count(*)::int n from horsegpt.answer_test_runs`);
  const res = await db.query(`select count(*)::int n from horsegpt.answer_test_results`);
  if (runs.rows[0].n !== 0 || res.rows[0].n !== 0) throw new Error("member can read test runs or results");
});
await check("knowledge search: members search, only admins add sources and chunks", async () => {
  await asOwner();
  const a = await member();
  const boss = await admin();
  await as("authenticated", a);
  await mustFail(`insert into horsegpt.knowledge_sources (title, url, kind) values ('Fake rules','https://example.test','rulebook')`, [], /row-level security/);
  await as("authenticated", boss);
  const s = await db.query(`insert into horsegpt.knowledge_sources (title, publisher, year, url, kind) values ('Test Rulebook','Test Assoc',2026,'https://example.test/rules','rulebook') returning id`);
  await db.query(`insert into horsegpt.knowledge_chunks (source_id, seq, heading, body) values
    ($1, 0, 'Knocked barrels', 'A five second penalty is added for each knocked barrel.'),
    ($1, 1, 'Divisions', 'A 4D race splits times into four divisions a half second apart.')`, [s.rows[0].id]);
  await as("authenticated", a);
  await mustFail(`insert into horsegpt.knowledge_chunks (source_id, seq, body) values ($1, 2, 'sneaky')`, [s.rows[0].id], /row-level security/);
  const del = await db.query(`delete from horsegpt.knowledge_sources where id = $1`, [s.rows[0].id]);
  if (del.rowCount !== 0) throw new Error("member deleted a source");
  const hits = await db.query(`select heading, title, url, year from horsegpt.knowledge_search('knocked barrel penalty')`);
  if (hits.rowCount !== 1 || hits.rows[0].heading !== "Knocked barrels" || hits.rows[0].url !== "https://example.test/rules" || hits.rows[0].year !== 2026)
    throw new Error("search wrong: " + JSON.stringify(hits.rows));
  const none = await db.query(`select count(*)::int n from horsegpt.knowledge_search('saddle fitting')`);
  if (none.rows[0].n !== 0) throw new Error("unrelated search returned hits");
});
await check("free app: every app feature is on every plan; plans differ only in AI limits", async () => {
  await asOwner();
  const missing = await db.query(`select p.slug, f.key from horsegpt.plans p cross join horsegpt.features f
    left join horsegpt.plan_features pf on pf.plan_slug = p.slug and pf.feature_key = f.key
    where f.grp = 'app' and coalesce(pf.included, false) = false`);
  if (missing.rowCount) throw new Error("app feature not on every plan: " + JSON.stringify(missing.rows));
  const lim = await db.query(`select plan_slug, limit_value from horsegpt.plan_features where feature_key = 'chat_questions' order by plan_slug`);
  const caps = Object.fromEntries(lim.rows.map((r) => [r.plan_slug, r.limit_value]));
  const plans = await db.query(`select slug, daily_cap from horsegpt.plans`);
  for (const p of plans.rows) if (caps[p.slug] !== p.daily_cap) throw new Error(`questions limit for ${p.slug} is ${caps[p.slug]}, plans.daily_cap ${p.daily_cap}`);
  const gb = await db.query(`select plan_slug, limit_value from horsegpt.plan_features where feature_key = 'storage_gb' order by limit_value`);
  if (gb.rows.map((r) => r.limit_value).join() !== "5,25,100,100,500,1000") throw new Error("storage GB per plan: " + JSON.stringify(gb.rows));
  const a = await member();
  await as("authenticated", a);
  for (const k of ["results", "barn_care", "marketplace", "social", "uploads", "exports", "registry_lookup"]) {
    const r = await db.query(`select horsegpt.plan_allows($1) ok`, [k]);
    if (r.rows[0].ok !== true) throw new Error(`Free member can't use ${k}`);
  }
  const deep = await db.query(`select horsegpt.plan_allows('deep_answers') ok`);
  if (deep.rows[0].ok !== false) throw new Error("Free member got Deep answers");
});
await check("AI training: members can opt out; only 13+ accounts that didn't opt out count", async () => {
  await asOwner();
  const a = await member();
  const yes = await db.query(`select horsegpt.ai_training_allowed($1) ok, (select age_group from horsegpt.accounts where user_id = $1) ag`, [a]);
  const expect = yes.rows[0].ag === "13_17" || yes.rows[0].ag === "18_plus";
  if (yes.rows[0].ok !== expect) throw new Error("allowed should follow the age group before opt-out");
  await as("authenticated", a);
  const u = await db.query(`update horsegpt.accounts set ai_training_opt_out = true where user_id = $1`, [a]);
  if (u.rowCount !== 1) throw new Error("member couldn't opt out");
  await mustFail(`select horsegpt.ai_training_allowed($1)`, [a], /permission denied/);
  await asOwner();
  const after = await db.query(`select horsegpt.ai_training_allowed($1) ok, ai_training_opt_out_at is not null stamped from horsegpt.accounts where user_id = $1`, [a]);
  if (after.rows[0].ok !== false || after.rows[0].stamped !== true) throw new Error("opt-out not honoured or not stamped");
});
await check("AI training scope: adults full, teens horse-only until Kinnon's switch is off, opted out none", async () => {
  await asOwner();
  const adult = await member();
  const teen = await member();
  await db.query(`update horsegpt.accounts set age_group = '18_plus' where user_id = $1`, [adult]);
  await db.query(`update horsegpt.accounts set age_group = '13_17' where user_id = $1`, [teen]);
  const scope = async (u) => (await db.query(`select horsegpt.ai_training_scope($1) s`, [u])).rows[0].s;
  if ((await scope(adult)) !== "full") throw new Error("adult not full");
  if ((await scope(teen)) !== "horse_only") throw new Error("teen not horse_only");
  await db.query(`update horsegpt.system_settings set value = 'false'::jsonb where key = 'ai_training_teens'`);
  if ((await scope(teen)) !== "none") throw new Error("teen switch off ignored");
  if ((await scope(adult)) !== "full") throw new Error("switch touched adults");
  if ((await scope("00000000-0000-4000-8000-00000000dead")) !== "none") throw new Error("unknown user not none");
});

