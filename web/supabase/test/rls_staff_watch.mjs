// The word list, legal letters, the watch, the evening report, history and data sources.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_staff_watch.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, asService, expect, member, one, promptWith, rows, WHY } from "./harness/staff-helpers.mjs";

const flag = async (key, on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]); };
const post = async (m, body) => { await as("authenticated", m); return (await one(`insert into horsegpt.posts (body) values ($1) returning id`, [body])).id; };

await check("the word list stops and flags whole words only, and does nothing while it is off", async () => {
  const m = await member(), h = await admin(), add = `select horsegpt.admin_word_set($1, $2, $3)`; await as("authenticated", h); await db.query(add, ["Bad Word", "stop", WHY]); await db.query(add, ["ass", "flag", WHY]);
  await post(m, "a bad word here"); await flag("word_list", true); await as("authenticated", m);
  await mustFail(`insert into horsegpt.posts (body) values ('that BAD-word again')`, [], /HG_WORDS/);
  const classy = await post(m, "a classy class of grass"), flagged = await post(m, "what an ass"); await asOwner();
  expect(!(await one(`select 1 from horsegpt.reports where target_id = $1`, [classy])) && (await one(`select 1 x from horsegpt.reports where target_id = $1`, [flagged])), "flags are wrong");
  for (const words of ["still an ass", "such an ass"]) await db.query(`update horsegpt.posts set body = $2 where id = $1`, [flagged, words]);
  const flags = async () => { await asOwner(); return rows(`select id, status from horsegpt.reports where target_id = $1 order by created_at`, [flagged]); }; const [first, ...more] = await flags(); expect(more.length === 0, `${more.length + 1} flags for one post`);
  await as("authenticated", h); await db.query(`select horsegpt.admin_resolve_report($1, 'no_action', 'Fine here')`, [first.id]); await asOwner(); await db.query(`update horsegpt.posts set body = 'an ass again' where id = $1`, [flagged]);
  expect((await flags()).filter((f) => f.status === "open").length === 1, "a change after staff looked should be flagged again");
});
await check("a legal letter waits in the queue, shows late, and needs a note to be settled", async () => {
  await asOwner(); const { id } = await one(`insert into horsegpt.legal_requests (kind, email, payload, created_at) values ('copyright', 'lawyer@example.test', '{}', now() - interval '3 days') returning id`);
  await as("authenticated", await admin()); const [l] = await rows(`select * from horsegpt.admin_legal_list()`); expect(l.id === id && l.late, JSON.stringify(l));
  await mustFail(`select horsegpt.admin_legal_set($1, 'done', '')`, [id], /HG_REASON/); await db.query(`select horsegpt.admin_legal_set($1, 'done', $2)`, [id, WHY]);
  expect((await rows(`select * from horsegpt.admin_legal_list()`)).length === 0 && (await rows(`select * from horsegpt.admin_legal_list(false)`)).length === 1, "still waiting");
});
await check("a letter whose sender confirmed it is late like a new one, in the list and in the alert", async () => {
  await asOwner(); await db.query(`insert into horsegpt.legal_requests (kind, email, payload, status, created_at) values ('privacy', 'a@example.test', '{}', 'confirmed', now() - interval '3 days')`);
  expect((await one(`select amount n from horsegpt.watch_counts() where rule_key = 'legal_late'`)).n === 1, "not counted"); await as("authenticated", await admin()); expect((await rows(`select * from horsegpt.admin_legal_list()`))[0].late === true, "not late in the list");
});
await check("the alert counts the same late tickets as the desk: past the first answer, past the finish, and none that is on time", async () => {
  const m = await member(), h = await admin(); await as("authenticated", m); for (let i = 0; i < 4; i += 1) await db.query(`select * from horsegpt.support_ticket_create('other', 'Need help', 'Please look at this')`);
  await asOwner(); const t = (await rows(`select id from horsegpt.support_tickets where user_id = $1 order by ticket_no`, [m])).map((x) => x.id);
  const count = async () => { await asOwner(); return (await one(`select amount n from horsegpt.watch_counts() where rule_key = 'tickets_late'`)).n; }; expect((await count()) === 0, "a new ticket counts as late");
  await db.query(`update horsegpt.support_tickets set due_at = now() - interval '1 hour' where id = $1`, [t[0]]); expect((await count()) === 1, "past its first answer isn't counted");
  await db.query(`update horsegpt.support_tickets set status = 'waiting', due_at = now() - interval '1 hour' where id = $1`, [t[1]]); expect((await count()) === 1, "an answered one counts");
  await db.query(`update horsegpt.support_desk set solve_by = now() - interval '1 hour' where ticket_id = any ($1)`, [[t[1], t[2]]]); await db.query(`update horsegpt.support_tickets set status = 'closed' where id = $1`, [t[2]]); expect((await count()) === 2, "past its finish");
  await as("authenticated", h); const late = (await rows(`select * from horsegpt.admin_desk()`)).filter((x) => x.late).length, { n } = await one(`select horsegpt.admin_desk_numbers() n`); expect(late === 2 && n.late === 2, `desk ${late}, numbers ${n.late}`);
  await db.query(`select 1`); await asOwner(); await db.query(`update horsegpt.slo_rules set threshold_int = 1, enabled = true where rule_key = 'tickets_late'`); await asService(); await db.query(`select horsegpt.svc_watch()`);
  await asOwner(); expect(await one(`select 1 x from horsegpt.admin_alerts where period_key like 'tickets_late:%'`), "no alert");
});
await check("the evening report counts each change of a rule once: a setting, a switch, a prompt; not a plan or a first press", async () => {
  const o = await admin("owner"), words = await promptWith("chat.agent", "New agent words."); await asOwner(); await db.query(`update horsegpt.system_settings set value = '0' where key = 'evening_report_hour'`); const base = Number((await one(`select count(*) n from horsegpt.audit_log where at > now() - interval '1 day' and target_kind in ('setting', 'switch')`)).n);
  await db.query(`update horsegpt.feature_flags set enabled = false where key = 'cash_money_on'`); await as("authenticated", o); const put = (s, k, v) => db.query(`select horsegpt.admin_rule_set($1, $2, $3::jsonb, $4)`, [s, k, JSON.stringify(v), WHY]);
  await put("setting", "legal_answer_hours", 12); await put("switch", "maintenance_mode", true); await put("prompt", "chat.agent", words); await put("switch", "cash_money_on", true);
  await db.query(`select horsegpt.admin_rule_plan('setting', 'legal_answer_hours', '20', $1, now() + interval '1 day')`, [WHY]);
  await asService(); await db.query(`select horsegpt.svc_watch()`); await asOwner(); const { body } = await one(`select body from horsegpt.evening_reports`); expect(body.rule_changes === base + 3, `${body.rule_changes} with ${base} before`);
});
await check("the watch raises one alert a day for each thing, tells staff, and writes one evening report", async () => {
  const h = await admin(), m = await member(); await asOwner(); await db.query(`insert into horsegpt.legal_requests (kind, email, payload, created_at) values ('privacy', 'a@example.test', '{}', now() - interval '3 days')`);
  await db.query(`update horsegpt.system_settings set value = '0' where key = 'evening_report_hour'`); await asService();
  const first = (await one(`select horsegpt.svc_watch() w`)).w, second = (await one(`select horsegpt.svc_watch() w`)).w; expect(first.alerts >= 1 && first.report === true && second.alerts === 0 && second.report === false, JSON.stringify([first, second]));
  await asOwner(); expect(await one(`select 1 x from horsegpt.notifications where user_id = $1 and kind = 'staff_alert'`, [h]), "staff not told"); expect(!(await one(`select 1 x from horsegpt.notifications where user_id = $1 and kind = 'staff_alert'`, [m])), "a member was told");
  const r = await one(`select body from horsegpt.evening_reports`); expect(r.body.waiting.legal_late === 1 && r.body.new_members >= 2, JSON.stringify(r));
  await as("authenticated", h); expect((await rows(`select * from horsegpt.admin_watch_now()`)).some((w) => w.rule_key === "legal_late" && w.amount === 1), "not in the list");
});
await check("history is searchable by staff; the file is the Owner's and is logged", async () => {
  const h = await admin(), o = await admin("owner"); await as("authenticated", h); await db.query(`select horsegpt.admin_word_set('spam 50% off', 'flag', $1)`, [WHY]);
  expect((await rows(`select * from horsegpt.admin_history(p_text => '50% off')`)).length === 1 && (await rows(`select * from horsegpt.admin_history(p_text => '50x off')`)).length === 0, "search");
  const file = `select * from horsegpt.admin_history_export(now() - interval '1 day', now() + interval '1 minute', $1)`; await mustFail(file, [WHY], /HG_OWNER_ONLY/);
  await as("authenticated", o); expect((await rows(file, [WHY])).length > 0, "empty file"); expect((await rows(`select * from horsegpt.admin_history(p_kind => 'history.')`)).length === 1, "not logged");
});
await check("a data source is stopped and its speed changed inside its range", async () => {
  await asOwner(); const src = await one(`select id from horsegpt.data_sources limit 1`), pull = await one(`select id from horsegpt.ingest_scrapers limit 1`); await as("authenticated", await admin());
  const set = `select horsegpt.admin_source_set($1, $2, $3, $4)`; const now = async (id) => (await rows(`select * from horsegpt.admin_sources()`)).find((s) => s.id === id);
  if (src) { await db.query(set, ["source", src.id, { running: false }, WHY]); expect((await now(src.id)).running === false, "still running"); }
  if (pull) { await mustFail(set, ["puller", pull.id, { minutes_between: 1 }, WHY], /HG_BAD_VALUE/); await db.query(set, ["puller", pull.id, { running: false, a_minute: 5 }, WHY]); expect((await now(pull.id)).a_minute === 5, "speed"); }
  await mustFail(set, ["source", "00000000-0000-4000-8000-000000000000", { running: true }, WHY], /HG_NOT_FOUND/);
});
await finish();
