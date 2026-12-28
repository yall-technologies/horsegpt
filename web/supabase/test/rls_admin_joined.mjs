// Admin and Support beside the apps already here (20261228000000 to 000900): one second look, the stop on payouts, the AI's
// instructions, help words and Download my data. Deleting the people and pages that hold its records: rls_admin_deletes.mjs.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_admin_joined.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { ask, flag, hide, looks, post, set, world } from "./harness/admin-world.mjs";
import { admin, asService, expect, member, one, rows, WHY } from "./harness/staff-helpers.mjs";

const SET = `select horsegpt.admin_rule_set($1, $2, $3::jsonb, $4)`;
const switchIs = async (key) => { await asOwner(); return (await one(`select enabled from horsegpt.feature_flags where key = $1`, [key])).enabled; };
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

await check("Download my data has my ratings, my answered suggestions and what staff hid of mine, and never who did it or staff's own notes", async () => {
  const w = await world(), mine = async (who) => { await as("authenticated", who); return (await one(`select horsegpt.my_data_export() x`)).x; };
  const x = await mine(w.m); expect(x.support_ratings.length === 1 && x.support_ratings[0].rating === "good" && x.support_ratings[0].rating_note === "Quick answer", JSON.stringify(x.support_ratings));
  expect(x.suggestion_answers.length === 1 && x.suggestion_answers[0].answer === "Good idea" && x.suggestion_answers[0].suggestion === "A hay counter", JSON.stringify(x.suggestion_answers));
  expect(x.things_staff_hid.length === 3 && x.things_staff_hid.filter((t) => t.status === "kept").length === 1, JSON.stringify(x.things_staff_hid));
  const mineOnly = JSON.stringify([x.support_ratings, x.suggestion_answers, x.things_staff_hid]); for (const id of [w.h, w.h2, w.o, w.other]) expect(!mineOnly.includes(id), "it names somebody else");
  for (const words of ["Looked at it again", "Called about hay", "Called again"]) expect(!JSON.stringify(x).includes(words), `it has staff's own words: ${words}`);
  const y = await mine(w.other); expect(y.support_ratings.length === 0 && y.things_staff_hid.length === 0, "somebody else's download has mine"); expect(y.posts.length === 0, "posts");
});

await finish();
