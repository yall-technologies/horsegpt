// Second looks, the word list, legal letters, the watch, the evening report, history and data sources.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_staff_watch.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, asService, expect, member, one, rows, WHY } from "./harness/staff-helpers.mjs";

const flag = async (key, on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]); };
const post = async (m, body) => { await as("authenticated", m); return (await one(`insert into horsegpt.posts (body) values ($1) returning id`, [body])).id; };
const hide = async (h, m, id) => {
  await as("authenticated", m); await db.query(`select horsegpt.report_item('post', $1, 'spam')`, [id]);
  await asOwner(); const r = await one(`select id from horsegpt.reports where target_id = $1 order by created_at desc limit 1`, [id]);
  await as("authenticated", h); await db.query(`select horsegpt.admin_resolve_report($1, 'hide', 'Looks like spam')`, [r.id]); return r.id;
};

await check("the owner of a hidden post is told, asks once, and another person on staff puts it back", async () => {
  const m = await member(), other = await member(), h = await admin(), h2 = await admin(), p = await post(m, "My good horse"); await hide(h, other, p);
  await asOwner(); expect(Number((await one(`select count(*) n from horsegpt.notifications where user_id = $1 and kind = 'item_hidden'`, [m])).n) === 1, "not told");
  await as("authenticated", other); expect((await rows(`select * from horsegpt.my_hidden_items()`)).length === 0, "somebody else sees it");
  await as("authenticated", m); const [item] = await rows(`select * from horsegpt.my_hidden_items()`); expect(item?.can_ask, JSON.stringify(item));
  const ask = `select horsegpt.second_look_ask($1, 'It is only a horse photo')`; await as("authenticated", other); await mustFail(ask, [item.report_id], /HG_NOT_OPEN/);
  await as("authenticated", m); await db.query(ask, [item.report_id]); await mustFail(ask, [item.report_id], /HG_NOT_OPEN/);
  await as("authenticated", h); const [q] = await rows(`select * from horsegpt.admin_second_looks()`), decide = `select horsegpt.admin_second_look_decide($1, true, 'You are right, sorry about that')`;
  expect(q.hidden_by_me, "should say it was mine"); await mustFail(decide, [q.id], /HG_NOT_ALLOWED/); await as("authenticated", h2); await db.query(decide, [q.id]);
  await asOwner(); expect((await one(`select hidden_at from horsegpt.posts where id = $1`, [p])).hidden_at === null, "still hidden");
  await as("authenticated", m); const after = await rows(`select * from horsegpt.my_hidden_items()`);
  expect(after.length === 1 && after[0].look_status === "put_back" && after[0].look_answer === "You are right, sorry about that" && !after[0].can_ask, `the member can't read the answer: ${JSON.stringify(after)}`);
});
await check("hiding a private message tells nobody, and a whole member is told but sent to support", async () => {
  const m = await member(), other = await member(), h = await admin();
  const told = async () => { await asOwner(); return rows(`select body from horsegpt.notifications where user_id = $1 and kind = 'item_hidden'`, [m]); };
  const mine = async () => { await as("authenticated", m); return rows(`select * from horsegpt.my_hidden_items()`); };
  const hidden = async (kind, id) => { await asOwner(); const r = await one(`insert into horsegpt.reports (reporter, target_kind, target_id, target_owner, reason) values ($1, $2, $3, $4, 'harassment') returning id`, [other, kind, id, m]);
    await as("authenticated", h); await db.query(`select horsegpt.admin_resolve_report($1, 'hide', 'Rude words')`, [r.id]); return r.id; };
  for (const kind of ["message", "group_message"]) {
    const id = await hidden(kind, "00000000-0000-4000-8000-00000000000" + kind.length % 10); expect((await told()).length === 0, `${kind}: the sender was told`); expect((await mine()).length === 0, `${kind}: on the list`);
    await mustFail(`select horsegpt.second_look_ask($1, 'It was only a joke')`, [id], /HG_NOT_OPEN/);
  }
  const id = await hidden("member", m); const note = await told(); expect(note.length === 1 && /email support@/.test(note[0].body) && !/second look/.test(note[0].body), JSON.stringify(note));
  const list = await mine(); expect(list.length === 1 && list[0].target_kind === "member" && list[0].can_ask === false, JSON.stringify(list)); await mustFail(`select horsegpt.second_look_ask($1, 'Please look again')`, [id], /HG_NOT_OPEN/);
});
await check("a second look can be asked for exactly the kinds staff can put back", async () => {
  await asOwner(); const { src } = await one(`select prosrc src from pg_proc where oid = 'horsegpt.admin_second_look_decide(uuid, boolean, text)'::regprocedure`);
  const back = [...src.matchAll(/when '([a-z_]+)' then update/g)].map((x) => x[1]).sort();
  const can = (await rows(`select k from unnest(array['profile', 'animal', 'member', 'post', 'comment', 'message', 'group', 'group_post', 'group_message', 'meet_profile', 'barn_announcement']) k where horsegpt.second_look_can(k) order by k`)).map((x) => x.k);
  expect(back.length === 8 && back.join() === can.join(), `${back} / ${can}`);
});
await check("with second looks off nobody is told and nobody can ask", async () => {
  await flag("second_looks", false); const m = await member(), other = await member(), h = await admin(), p = await post(m, "Another horse"); await hide(h, other, p);
  await asOwner(); expect(Number((await one(`select count(*) n from horsegpt.notifications where user_id = $1 and kind = 'item_hidden'`, [m])).n) === 0, "told");
  await as("authenticated", m); expect((await rows(`select * from horsegpt.my_hidden_items()`)).every((x) => !x.can_ask), "can ask");
});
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
  const o = await admin("owner"); await asOwner(); await db.query(`update horsegpt.system_settings set value = '0' where key = 'evening_report_hour'`); const base = Number((await one(`select count(*) n from horsegpt.audit_log where at > now() - interval '1 day' and target_kind in ('setting', 'switch')`)).n);
  await db.query(`update horsegpt.feature_flags set enabled = false where key = 'cash_money_on'`); await as("authenticated", o); const put = (s, k, v) => db.query(`select horsegpt.admin_rule_set($1, $2, $3::jsonb, $4)`, [s, k, JSON.stringify(v), WHY]);
  await put("setting", "second_look_days", 12); await put("switch", "maintenance_mode", true); await put("prompt", "chat.agent", "New agent words, long enough to keep."); await put("switch", "cash_money_on", true);
  await db.query(`select horsegpt.admin_rule_plan('setting', 'second_look_days', '20', $1, now() + interval '1 day')`, [WHY]);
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
