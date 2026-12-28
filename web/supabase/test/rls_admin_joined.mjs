// Admin and Support beside the apps already here (20261228000000 to 000900): one second look, the stop on payouts, the AI's
// instructions, help words, Download my data, and deleting the people and pages that hold this app's records.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_admin_joined.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, asService, expect, member, one, promptWith, rows, WHY } from "./harness/staff-helpers.mjs";

const set = (source, key, value) => one(`select horsegpt.admin_rule_set($1, $2, $3::jsonb, $4) r`, [source, key, JSON.stringify(value), WHY]);
const SET = `select horsegpt.admin_rule_set($1, $2, $3::jsonb, $4)`;
const switchIs = async (key) => { await asOwner(); return (await one(`select enabled from horsegpt.feature_flags where key = $1`, [key])).enabled; };
const flag = async (key, on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]); };
const post = async (m, body) => { await as("authenticated", m); return (await one(`insert into horsegpt.posts (body) values ($1) returning id`, [body])).id; };
/** Reported by `by`, hidden by `h`. */
const hide = async (h, by, kind, id) => {
  await as("authenticated", by); await db.query(`select horsegpt.report_item($1, $2, 'spam')`, [kind, id]); await asOwner();
  const r = await one(`select id from horsegpt.reports where target_id = $1 order by created_at desc limit 1`, [id]);
  await as("authenticated", h); await db.query(`select horsegpt.admin_resolve_report($1, 'hide', 'Looks like spam')`, [r.id]);
};
const ask = async (m, kind, id) => { await as("authenticated", m); await db.query(`select horsegpt.second_look_ask($1, $2, 'It is only a horse photo')`, [kind, id]); };
const looks = () => rows(`select * from horsegpt.admin_second_looks()`);
const done = () => rows(`select * from horsegpt.admin_second_looks_done()`);

await check("a second look waits in one list, moves to the answered ones when staff decide, and the alert counts only the waiting", async () => {
  const m = await member(), other = await member(), h = await admin(), h2 = await admin(), back = await post(m, "My good horse"), kept = await post(m, "Another horse");
  const waiting = async () => { await asOwner(); return (await one(`select amount n from horsegpt.watch_counts() where rule_key = 'looks_waiting'`)).n; };
  for (const p of [back, kept]) { await hide(h, other, "post", p); await ask(m, "post", p); }
  expect((await waiting()) === 2, "both should be counted"); await as("authenticated", h2); expect((await done()).length === 0, "nothing is answered yet");
  const list = await looks(); expect(list.length === 2, `${list.length} waiting`);
  for (const [p, action] of [[back, "restore"], [kept, "keep"]]) await db.query(`select horsegpt.admin_second_look_decide($1, $2, 'Looked at it again')`, [list.find((x) => x.target_id === p).id, action]);
  expect((await looks()).length === 0, "still waiting"); const after = await done();
  expect(after.length === 2 && after.find((x) => x.target_id === back).put_back === true && after.find((x) => x.target_id === kept).put_back === false, JSON.stringify(after));
  expect(after.every((x) => x.ask_note === "It is only a horse photo" && x.staff_note === "Looked at it again" && x.decided_by_name && x.owner_name && x.decided_at), JSON.stringify(after[0]));
  expect((await waiting()) === 0, "answered ones are still counted");
  await as("authenticated", m); await mustFail(`select * from horsegpt.admin_second_looks_done()`, [], /HG_ADMIN_ONLY/);
  await as("anon", null); await mustFail(`select * from horsegpt.admin_second_looks_done()`, [], /permission denied/);
});
await check("a post flagged by the word list counts as found by a check, not as a member's report", async () => {
  const m = await member(); await as("authenticated", await admin()); await db.query(`select horsegpt.admin_word_set('zorkle', 'flag', $1)`, [WHY]); await flag("word_list", true);
  const p = await post(m, "Selling a zorkle"); await asOwner(); const r = await one(`select found_by_check, reporter from horsegpt.reports where target_id = $1`, [p]);
  expect(r.found_by_check === true && r.reporter === null, JSON.stringify(r));
});

const STOP = "payout_freeze";
const history = async (who) => { await as("authenticated", who); return rows(`select * from horsegpt.admin_rule_history('switch', $1)`, [STOP]); };
await check("any staff person stops payouts with one press; only the Owner lets them go again, with two", async () => {
  const h = await admin("helper"), o = await admin("owner"); await flag(STOP, false); await as("authenticated", h);
  const [r] = await rows(`select money, money_opens from horsegpt.admin_rules() where source = 'switch' and rule_key = $1`, [STOP]); expect(r.money === true && r.money_opens === false, JSON.stringify(r));
  expect((await set("switch", STOP, true)).r === "on", "the helper's one press didn't stop payouts");
  await mustFail(SET, ["switch", STOP, "false", WHY], /Owner/); await mustFail(`select horsegpt.admin_set_flag($1, false, $2)`, [STOP, WHY], /Owner/); expect(await switchIs(STOP), "a helper lifted it");
  await as("authenticated", o); expect((await set("switch", STOP, false)).r === "confirm_needed", "one press"); expect(await switchIs(STOP), "one press lifted it");
  await as("authenticated", o); expect((await set("switch", STOP, false)).r === "off", "two presses"); expect(!(await switchIs(STOP)), "still stopped");
});
await check("no plan, yes, put-back or way back to an earlier time lifts the stop on payouts", async () => {
  const h = await admin("helper"), o = await admin("owner"); await flag(STOP, false); const at = new Date(Date.now() - 6e4).toISOString();
  await as("authenticated", h); await set("switch", STOP, true); const soon = new Date(Date.now() + 36e5).toISOString(), plan = `select horsegpt.admin_rule_plan('switch', $1, 'false', $2, $3)`;
  for (const [who, when] of [[h, null], [h, soon], [o, soon]]) { await as("authenticated", who); await mustFail(plan, [STOP, WHY, when], /HG_MONEY_ON/); }
  // One that got in some other way still can't: not by a yes, and not at its time.
  await asOwner(); const { id } = await one(`insert into horsegpt.rule_plans (source, rule_key, value, reason, status, asked_by) values ('switch', $1, 'false', $2, 'waiting', $3) returning id`, [STOP, WHY, h]);
  await db.query(`insert into horsegpt.rule_plans (source, rule_key, value, reason, status, asked_by, run_at) values ('switch', $1, 'false', $2, 'planned', $3, now())`, [STOP, WHY, o]);
  await as("authenticated", o); await mustFail(`select horsegpt.admin_rule_decide($1, 'yes')`, [id], /HG_MONEY_ON/); await asService(); expect((await one(`select horsegpt.svc_rule_plans_run() n`)).n === 0, "the plan ran");
  const [last] = await history(o); expect(last.was === false && last.became === true, JSON.stringify(last)); await mustFail(`select horsegpt.admin_rule_put_back('switch', $1, $2, $3)`, [STOP, last.id, WHY], /HG_MONEY_STOP/);
  await db.query(`select horsegpt.admin_rules_back_to($1, $2)`, [at, WHY]); expect(await switchIs(STOP), "going back in time lifted it");
});
await check("an instruction to the AI is refused when a place the app fills in is gone or new", async () => {
  await asOwner(); const { key, body } = await one(`select key, body from horsegpt.prompts where active and body ~ '\\{\\{\\w+\\}\\}' order by key limit 1`); await as("authenticated", await admin("owner"));
  await mustFail(SET, ["prompt", key, JSON.stringify(body.replace(/\{\{\w+\}\}/g, "something")), WHY], /HG_BAD_VALUE: keep \{\{/);
  await mustFail(SET, ["prompt", key, JSON.stringify(`${body} {{made_up}}`), WHY], /HG_BAD_VALUE: take out \{\{made_up\}\}/);
  await set("prompt", key, `${body} Be kind.`); await asOwner(); expect((await one(`select body from horsegpt.prompts where key = $1 and active`, [key])).body.endsWith("Be kind."), "not saved");
});
await check("help articles carry the words people search for, for a visitor and for the AI's own key", async () => {
  await as("authenticated", await admin()); const words = "zorkle gate code";
  await db.query(`select horsegpt.admin_help_save(null, $1, $2)`, [{ slug: "sample-article", title: "Sample article", body: "Words", area: "safety", published: true, sort: 5, search_words: words }, WHY]);
  for (const role of ["anon", "service_role"]) {
    await as(role, null); const list = await rows(`select * from horsegpt.help_list()`);
    expect(list.find((a) => a.slug === "sample-article")?.search_words === words && list.find((a) => a.slug === "make-page")?.search_words.includes("farm"), `${role}: ${list.length} articles`);
  }
});

/** A member with something in every place this app keeps, and the four staff people who touched it. */
async function world() {
  const [m, other] = [await member(), await member()], [h, h2, o] = [await admin(), await admin(), await admin("owner")], w = { m, other, h, h2, o }, agent = await promptWith("chat.agent", "Be kind.");
  await as("authenticated", h); await db.query(`select horsegpt.admin_word_set('zorkle', 'flag', $1)`, [WHY]); await flag("word_list", true);
  await as("authenticated", o); await db.query(`select horsegpt.admin_sort_rule_save(null, $1, $2)`, [{ name: "Hay tickets", words: ["hay"], assign_to: h, add_label: "hay" }, WHY]);
  await as("authenticated", m); for (const words of ["Where is my hay", "More hay please"]) await db.query(`select * from horsegpt.support_ticket_create('other', 'Need help', $1)`, [words]);
  await asOwner(); w.ticket = (await one(`select id from horsegpt.support_tickets where user_id = $1 order by ticket_no limit 1`, [m])).id;
  await as("authenticated", h); await db.query(`select horsegpt.admin_support_reply($1, 'We are looking')`, [w.ticket]); await asOwner(); await db.query(`update horsegpt.support_tickets set status = 'closed' where id = $1`, [w.ticket]);
  await as("authenticated", m); await db.query(`select horsegpt.support_rate($1, 'good', 'Quick answer')`, [w.ticket]);
  const say = async (who, body) => { await as("authenticated", who); return (await one(`insert into horsegpt.area_suggestions (area, body) values ('tools', $1) returning id`, [body])).id; };
  [w.mine, w.theirs] = [await say(m, "A hay counter"), await say(other, "Count my hay")];
  await as("authenticated", h); await db.query(`select horsegpt.admin_suggestion_answer($1, 'planned', 'Good idea', null, null, $2)`, [w.mine, WHY]); await db.query(`select horsegpt.admin_suggestion_answer($1, 'heard', null, null, $2, $3)`, [w.theirs, w.mine, WHY]);
  await db.query(`select horsegpt.admin_note_add($1, 'Called about hay')`, [m]); await as("authenticated", h2); await db.query(`select horsegpt.admin_note_add($1, 'Called again')`, [m]);
  await as("authenticated", m); w.page = (await one(`insert into horsegpt.profiles (kind, name, slug) values ('farm', 'Sample Hay Barn', 'sample-hay-' || substr(gen_random_uuid()::text, 1, 8)) returning id`)).id;
  w.settled = await post(m, "My good horse"); w.asked = await post(m, "My other horse"); w.flagged = await post(m, "A zorkle for sale");
  for (const [kind, id] of [["post", w.settled], ["post", w.asked], ["profile", w.page]]) { await hide(h, other, kind, id); await ask(m, kind, id); }
  await as("authenticated", h2); const [first] = (await looks()).filter((x) => x.target_id === w.settled); await db.query(`select horsegpt.admin_second_look_decide($1, 'keep', 'Looked at it again')`, [first.id]);
  await as("authenticated", h); await set("switch", "maintenance_mode", true); await set("switch", "maintenance_mode", false);
  await db.query(`select horsegpt.admin_rule_plan('prompt', 'chat.agent', $1, $2)`, [JSON.stringify(agent), WHY]);
  await db.query(`select horsegpt.admin_rule_plan('switch', 'maintenance_mode', 'true', $1, now() + interval '1 day')`, [WHY]);
  await as("authenticated", o); const { id } = await one(`select id from horsegpt.admin_rule_plans() where rule_key = 'chat.agent'`); await db.query(`select horsegpt.admin_rule_decide($1, 'no')`, [id]);
  await set("switch", "cash_money_on", !(await one(`select value from horsegpt.admin_rules() where source = 'switch' and rule_key = 'cash_money_on'`)).value);
  await db.query(`select horsegpt.admin_help_save(null, $1, $2)`, [{ slug: "sample-article", title: "Sample article", body: "Words", area: "safety", published: true, sort: 5 }, WHY]);
  await db.query(`select horsegpt.admin_impersonation_start($1, 'They said yes on the phone')`, [m]); await asOwner(); return w;
}
await check("Download my data has my ratings, my answered suggestions and what staff hid of mine, and never who did it or staff's own notes", async () => {
  const w = await world(), mine = async (who) => { await as("authenticated", who); return (await one(`select horsegpt.my_data_export() x`)).x; };
  const x = await mine(w.m); expect(x.support_ratings.length === 1 && x.support_ratings[0].rating === "good" && x.support_ratings[0].rating_note === "Quick answer", JSON.stringify(x.support_ratings));
  expect(x.suggestion_answers.length === 1 && x.suggestion_answers[0].answer === "Good idea" && x.suggestion_answers[0].suggestion === "A hay counter", JSON.stringify(x.suggestion_answers));
  expect(x.things_staff_hid.length === 3 && x.things_staff_hid.filter((t) => t.status === "kept").length === 1, JSON.stringify(x.things_staff_hid));
  const mineOnly = JSON.stringify([x.support_ratings, x.suggestion_answers, x.things_staff_hid]); for (const id of [w.h, w.h2, w.o, w.other]) expect(!mineOnly.includes(id), "it names somebody else");
  for (const words of ["Looked at it again", "Called about hay", "Called again"]) expect(!JSON.stringify(x).includes(words), `it has staff's own words: ${words}`);
  const y = await mine(w.other); expect(y.support_ratings.length === 0 && y.things_staff_hid.length === 0, "somebody else's download has mine"); expect(y.posts.length === 0, "posts");
});

// The database clears a deleted person's rows one key at a time, in the order the keys were made. A copy of the live
// database can have them in another order, so each delete is tried with the keys made again in several orders.
const MINE = ["support_desk", "support_sort_rules", "support_tickets", "support_messages", "suggestion_answers", "area_suggestions", "area_suggestion_votes", "staff_notes", "rule_plans", "word_list",
  "hidden_items", "reports", "report_actions", "admins", "help_articles", "impersonation_sessions"].map((t) => `horsegpt.${t}`);
const ORDERS = { "as they are": null, "newest first": "oid desc", "this app first": "not mine, md5(oid::text)", "this app last": "mine, md5(oid::text)", "mixed one way": "md5(oid::text || 'a')", "mixed another way": "md5(oid::text || 'b')" };
async function keysInOrder(by) {
  if (!by) return;
  await asOwner(); const keys = await rows(`select * from (select c.oid, c.conrelid::regclass::text t, c.conname n, pg_get_constraintdef(c.oid) d, c.conrelid::regclass::text = any ($1) mine from pg_constraint c
    where c.contype = 'f' and c.conparentid = 0 and (c.conrelid::regclass::text = any ($1) or c.confrelid in ('auth.users'::regclass, 'horsegpt.accounts'::regclass, 'horsegpt.profiles'::regclass, 'horsegpt.posts'::regclass))) k order by ${by}`, [MINE]);
  await db.query(keys.map((k) => `alter table ${k.t} drop constraint "${k.n}"; alter table ${k.t} add constraint "${k.n}" ${k.d};`).join("\n"));
}
const gone = (...who) => (w) => db.query(`delete from auth.users where id = any ($1)`, [who.map((k) => w[k])]);
const closed = (...who) => async (w) => {
  await db.query(`update horsegpt.system_settings set value = 'true' where key = 'delete_closed_accounts'`); await db.query(`set local session_replication_role = replica`);
  await db.query(`update horsegpt.accounts set status = 'closed', reactivate_until = now() - interval '1 day' where user_id = any ($1)`, [who.map((k) => w[k])]); await db.query(`set local session_replication_role = origin`);
  const { n } = await one(`select horsegpt.service_purge_closed_accounts(100) n`); expect(n === who.length, `cleaned up ${n} of ${who.length}`);
};
const row = (t, k) => async (w) => { const r = await db.query(`delete from horsegpt.${t} where id = $1`, [w[k]]); expect(r.rowCount === 1, `deleted ${r.rowCount}`); };
const EVERYONE = ["m", "other", "h", "h2", "o"];
const DELETES = { "the member": gone("m"), "who reported": gone("other"), "the helper who hid, answered and planned": gone("h"), "the helper who decided": gone("h2"), "the Owner": gone("o"),
  "everybody at once": gone(...EVERYONE), "the member, by the nightly clean-up": closed("m"), "the helper, by the nightly clean-up": closed("h"), "everybody, by the nightly clean-up": closed(...EVERYONE),
  "the member's page": row("profiles", "page"), "a hidden post": row("posts", "asked"), "a flagged post": row("posts", "flagged"), "the ticket": row("support_tickets", "ticket"),
  "a suggestion others are joined to": row("area_suggestions", "mine"), "the suggestion that was joined": row("area_suggestions", "theirs") };
const LEFT = `select (select count(*) from horsegpt.support_desk d where not exists (select 1 from horsegpt.support_tickets t where t.id = d.ticket_id))
  + (select count(*) from horsegpt.suggestion_answers a where not exists (select 1 from horsegpt.area_suggestions s where s.id = a.suggestion_id))
  + (select count(*) from horsegpt.staff_notes n where not exists (select 1 from auth.users u where u.id = n.member_id))
  + (select count(*) from horsegpt.hidden_items h where not exists (select 1 from auth.users u where u.id = h.owner)) n`;
const troubles = async () => Number((await one(`select count(*) n from core.event_dlq`)).n);
for (const [order, by] of Object.entries(ORDERS)) {
  await check(`with the keys ${order}, everybody and everything holding this app's records can be deleted`, async () => {
    await keysInOrder(by); const w = await world(), before = await troubles(), bad = [];
    for (const [what, run] of Object.entries(DELETES)) {
      await asOwner(); await db.query("savepoint one_delete");
      try { await run(w); await db.query("set constraints all immediate"); const left = Number((await one(LEFT)).n), more = (await troubles()) - before; if (left || more) bad.push(`${what}: ${left} rows left behind, ${more} new troubles`); }
      catch (e) { bad.push(`${what}: ${e.message}`); }
      await db.query("rollback to savepoint one_delete");
    }
    expect(bad.length === 0, bad.join("\n       "));
  });
}
await finish();
