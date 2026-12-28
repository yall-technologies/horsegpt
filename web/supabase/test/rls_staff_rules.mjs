// The rules page: who may read and change a rule, its range, plans, putting values back, and turning an app off.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_staff_rules.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, asService, expect, member, one, promptWith, rows, staffFunctions, WHY } from "./harness/staff-helpers.mjs";

const set = `select horsegpt.admin_rule_set($1, $2, $3::jsonb, $4, $5::jsonb) r`;
const change = async (source, key, value, was = null) => (await one(set, [source, key, JSON.stringify(value), WHY, was === null ? null : JSON.stringify(was)])).r;
const MAIN = await promptWith("chat.system", "New main words."), AGENT = await promptWith("chat.agent", "New agent words.");
const rule = async (source, key) => (await rows(`select * from horsegpt.admin_rules() where source = $1 and rule_key = $2`, [source, key]))[0];

await check("a member and a visitor can't run one staff function", async () => {
  const fns = await staffFunctions(); expect(fns.length === 37, `found ${fns.length}`);
  const m = await member();
  for (const f of fns) {
    await as("authenticated", m); await mustFail(`select * from horsegpt.${f.name}(${f.args ?? ""})`, [], /HG_ADMIN_ONLY|HG_OWNER_ONLY/);
    await as("anon", null); await mustFail(`select * from horsegpt.${f.name}(${f.args ?? ""})`, [], /permission denied/);
  }
});
await check("nobody reads the staff tables straight, staff neither", async () => {
  const h = await admin();
  for (const who of [["anon", null], ["authenticated", h]]) for (const t of ["rule_facts", "rule_plans", "support_desk", "support_sort_rules", "suggestion_answers", "staff_notes", "word_list"]) {
    await as(...who); await mustFail(`select * from horsegpt.${t}`, [], /permission denied/);
  }
});
await check("the inside functions are closed to everybody signed in", async () => {
  await as("authenticated", await admin("owner"));
  for (const f of ["rule_rows()", "rule_write('switch', 'stop_ai', 'true', 'x', null)", "watch_counts()", "watch_alert('a', 'b', 1, '/')", "svc_watch()", "prompt_publish('chat.system', 'Other words for the test')", "prompt_activate('chat.system', 1)"]) await mustFail(`select * from horsegpt.${f}`, [], /permission denied/);
});
await check("every kind of rule has a plain name and can be saved again with its own value", async () => {
  await as("authenticated", await admin("owner"));
  const all = await rows(`select * from horsegpt.admin_rules()`);
  const kinds = new Set(all.map((r) => r.source));
  expect(kinds.size === 12, [...kinds].join());
  const bad = []; for (const r of all) { const { p } = (await rows(`select horsegpt.admin_rule_set($1, $2, $3::jsonb, $4) p`, [r.source, r.rule_key, JSON.stringify(r.value), WHY]))[0]; if (p !== "unchanged") bad.push(r.rule_key); }
  expect(bad.length === 0, bad.join());
});
await check("a change of each kind is saved, logged and can be put back", async () => {
  const o = await admin("owner"); await as("authenticated", o);
  const all = await rows(`select distinct on (source) * from horsegpt.admin_rules() where kind in ('integer', 'number', 'boolean', 'longtext') and not money
    and coalesce(value, 'null') <> 'null' and cardinality(choices) = 0 order by source, rule_key`);
  expect(all.length >= 10, `${all.length} kinds`);
  for (const r of all) {
    const next = r.kind === "boolean" ? !r.value : r.kind === "longtext" ? `${r.value} And be kind.` : Number(r.value) === Number(r.max_value ?? -1) ? Number(r.min_value) : r.max_value === null ? r.value + 1 : Number(r.max_value);
    await change(r.source, r.rule_key, next, r.value);
    expect(JSON.stringify((await rule(r.source, r.rule_key)).value) === JSON.stringify(next), `${r.source} ${r.rule_key} not saved`);
    const h = await rows(`select * from horsegpt.admin_rule_history($1, $2)`, [r.source, r.rule_key]);
    expect(h[0] && JSON.stringify(h[0].was) === JSON.stringify(r.value) && h[0].reason === WHY, `${r.source} not logged: ${JSON.stringify(h[0])}`);
    await db.query(`select horsegpt.admin_rule_put_back($1, $2, $3, $4)`, [r.source, r.rule_key, h[0].id, WHY]);
    expect(JSON.stringify((await rule(r.source, r.rule_key)).value) === JSON.stringify(r.value), `${r.source} not put back`);
  }
});
await check("a value out of range, a stale screen and a missing reason are refused", async () => {
  await as("authenticated", await admin("owner"));
  await mustFail(set, ["ai", "specialist_parallel_max", "99", WHY, null], /HG_BAD_VALUE/);
  await mustFail(set, ["setting", "attribution_first_or_last", '"middle"', WHY, null], /HG_BAD_VALUE: one of/);
  await mustFail(set, ["ai", "specialist_parallel_max", "2", WHY, "77"], /HG_CHANGED/);
  await mustFail(set, ["ai", "specialist_parallel_max", "2", "", null], /HG_REASON/);
  await mustFail(set, ["switch", "app_accounts_signin", "false", WHY, null], /HG_BAD_VALUE/);
});
await check("a helper can't change an Owner's rule, can stop a money switch, and can't start one", async () => {
  await asOwner(); const money = (await one(`select key from horsegpt.feature_flags where touches_money order by key limit 1`)).key;
  await db.query(`update horsegpt.feature_flags set enabled = true where key = $1`, [money]);
  await as("authenticated", await admin("helper"));
  await mustFail(set, ["prompt", "chat.system", JSON.stringify(MAIN), WHY, null], /HG_OWNER_ONLY/);
  await change("switch", money, false);
  await mustFail(set, ["switch", money, "true", WHY, null], /Owner/);
  await as("authenticated", await admin("owner"));
  expect((await change("switch", money, true)) === "confirm_needed", "first press turned it on");
  expect((await change("switch", money, true)) === "on", "second press didn't turn it on");
});
// Where each kind of rule is kept, so a rule marked for the Owner is tried on its own table as well as on the rules page.
const KEPT_IN = { setting: ["system_settings", "key"], switch: ["feature_flags", "key"], feature: ["feature_switches", "key"], ai: ["ai_runtime_settings", "key"], commerce: ["commerce_rules", "rule_key"],
  show: ["lane2_rules", "rule_key"], rate: ["rate_limit_rules", "route_key"], health: ["slo_rules", "rule_key"], rulebook: ["rulebook_settings", "key"], refresh: ["refresh_rules", "refresh_class"],
  visibility: ["visibility_defaults", "key"], prompt: ["prompts", "key"] };
await check("every rule marked for the Owner is refused to a helper on the rules page and on its own table", async () => {
  const h = await admin("helper"); await as("authenticated", h);
  const all = await rows(`select * from horsegpt.admin_rules()`), kept = all.filter((r) => r.owner_only); expect(kept.length > 60, `${kept.length} rules`);
  for (const k of new Set(all.map((r) => r.source))) expect(KEPT_IN[k], `no table named for ${k}`);
  const state = async () => { await asOwner(); return JSON.stringify(await rows(`select source, rule_key, value from horsegpt.rule_rows() where owner_only order by 1, 2`)); }, before = await state();
  for (const r of kept) {
    const [table, col] = KEPT_IN[r.source], name = r.rule_key.replace(/\.(tries|seconds|on|limit)$/, ""); await as("authenticated", h);
    const other = r.kind === "boolean" ? !r.value : r.kind === "integer" ? Number(r.value) === Number(r.min_value) ? Number(r.value) + 1 : Number(r.min_value) : null;
    if (other !== null) await mustFail(set, [r.source, r.rule_key, JSON.stringify(other), WHY, null], /HG_OWNER_ONLY/);
    await mustFail(`update horsegpt.${table} set ${col} = ${col} where ${col} = $1`, [name], /permission denied|HG_OWNER_ONLY/);
    await mustFail(`delete from horsegpt.${table} where ${col} = $1`, [name], /permission denied|HG_OWNER_ONLY/);
  }
  expect((await state()) === before, "a rule changed");
});
await check("a chat feature marked for the Owner can't be renamed, swapped or made again by a helper; the others and the Owner still can", async () => {
  const h = await admin("helper"), o = await admin("owner"), KEY = "ai_monthly_cap_usd"; await as("authenticated", h);
  await mustFail(`update horsegpt.feature_switches set value = '1' where key = $1`, [KEY], /HG_OWNER_ONLY/); await mustFail(`update horsegpt.feature_switches set key = 'old_cap' where key = $1`, [KEY], /HG_OWNER_ONLY/);
  expect((await db.query(`update horsegpt.feature_switches set enabled = false where key = 'voice'`)).rowCount === 1, "a helper's own feature"); await change("feature", "voice", true);
  await as("authenticated", o); expect((await db.query(`update horsegpt.feature_switches set value = '10' where key = $1`, [KEY])).rowCount === 1, "the Owner"); await change("feature", KEY, false);
  await as("authenticated", h); expect((await db.query(`update horsegpt.feature_switches set updated_by = null where key = $1`, [KEY])).rowCount === 1, "a name can't come off, so an account can't be deleted");
  await asOwner(); await db.query(`delete from horsegpt.feature_switches where key = $1`, [KEY]); await as("authenticated", h);
  await mustFail(`insert into horsegpt.feature_switches (key, value) values ($1, '1')`, [KEY], /HG_OWNER_ONLY/); await mustFail(`update horsegpt.feature_switches set key = $1 where key = 'voice'`, [KEY], /HG_OWNER_ONLY/);
});
await check("a helper's ask waits for the Owner; a yes makes the change and a no doesn't", async () => {
  const h = await admin("helper"), o = await admin("owner"); await as("authenticated", h);
  const ask = `select horsegpt.admin_rule_plan('prompt', $1, $2::jsonb, $3) s`;
  expect((await one(ask, ["chat.system", JSON.stringify(MAIN), WHY])).s === "waiting", "didn't wait");
  expect((await one(ask, ["chat.agent", JSON.stringify(AGENT), WHY])).s === "waiting", "didn't wait");
  const plans = await rows(`select * from horsegpt.admin_rule_plans()`), id = (k) => plans.find((p) => p.rule_key === k).id;
  await mustFail(`select horsegpt.admin_rule_decide($1, 'yes')`, [id("chat.system")], /HG_OWNER_ONLY/);
  await as("authenticated", o); await db.query(`select horsegpt.admin_rule_decide($1, 'yes')`, [id("chat.system")]); await db.query(`select horsegpt.admin_rule_decide($1, 'no')`, [id("chat.agent")]);
  expect((await rule("prompt", "chat.system")).value === MAIN, "yes didn't change it");
  expect((await rule("prompt", "chat.agent")).value !== AGENT, "no changed it");
  await mustFail(`select horsegpt.admin_rule_decide($1, 'yes')`, [id("chat.agent")], /HG_NOT_OPEN/);
});
await check("a planned change is made at its time and not before, and another helper can't call it off", async () => {
  const h = await admin("helper"); await as("authenticated", h);
  const plan = `select horsegpt.admin_rule_plan('ai', 'specialist_parallel_max', '7', $1, $2)`;
  await mustFail(plan, [WHY, new Date(Date.now() - 6e4).toISOString()], /HG_TIME/);
  await db.query(plan, [WHY, new Date(Date.now() + 36e5).toISOString()]);
  await asService(); expect((await one(`select horsegpt.svc_rule_plans_run() n`)).n === 0, "ran early");
  await asOwner(); const p = await one(`select id from horsegpt.rule_plans where rule_key = 'specialist_parallel_max'`);
  await as("authenticated", await admin("helper")); await mustFail(`select horsegpt.admin_rule_decide($1, 'cancel')`, [p.id], /HG_OWNER_ONLY/);
  await asOwner(); await db.query(`update horsegpt.rule_plans set run_at = now() - interval '1 minute'`);
  await asService(); expect((await one(`select horsegpt.svc_rule_plans_run() n`)).n === 1, "didn't run");
  await as("authenticated", h); expect((await rule("ai", "specialist_parallel_max")).value === 7, "not changed");
});
const plan = (source, key, value, at) => one(`select horsegpt.admin_rule_plan($1, $2, $3::jsonb, $4, $5) s`, [source, key, JSON.stringify(value), WHY, at]);
const IN_AN_HOUR = () => new Date(Date.now() + 36e5).toISOString();
const runPlans = async () => { await asOwner(); await db.query(`update horsegpt.rule_plans set run_at = now() - interval '1 minute' where run_at is not null`); await asService(); return (await one(`select horsegpt.svc_rule_plans_run() n`)).n; };
const plansNow = async () => { await asOwner(); return rows(`select rule_key, status, note from horsegpt.rule_plans order by asked_at, rule_key`); };
await check("no plan, ask or yes ever turns a money switch on; a plan can turn one off", async () => {
  const h = await admin("helper"), o = await admin("owner"); await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = false where key = 'cash_money_on'`);
  const ask = `select horsegpt.admin_rule_plan('switch', 'cash_money_on', 'true', $1, $2)`;
  await as("authenticated", o); await mustFail(ask, [WHY, IN_AN_HOUR()], /HG_MONEY_ON/); await as("authenticated", h); await mustFail(ask, [WHY, null], /HG_MONEY_ON/);
  // One that got in some other way still can't: not by a yes, and not at its time.
  await asOwner(); const { id } = await one(`insert into horsegpt.rule_plans (source, rule_key, value, reason, status, asked_by) values ('switch', 'cash_money_on', 'true', $1, 'waiting', $2) returning id`, [WHY, h]);
  await db.query(`insert into horsegpt.rule_plans (source, rule_key, value, reason, status, asked_by, run_at) values ('switch', 'cash_money_on', 'true', $1, 'planned', $2, now())`, [WHY, o]);
  await as("authenticated", o); await mustFail(`select horsegpt.admin_rule_decide($1, 'yes')`, [id], /HG_MONEY_ON/); expect((await runPlans()) === 0, "a plan turned it on");
  await as("authenticated", o); expect((await rule("switch", "cash_money_on")).value === false, "money is on");
  await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = true where key = 'cash_money_on'`);
  await as("authenticated", o); await plan("switch", "cash_money_on", false, IN_AN_HOUR()); expect((await runPlans()) === 1, "off didn't run");
  await as("authenticated", o); expect((await rule("switch", "cash_money_on")).value === false, "still on");
});
await check("taking somebody off staff calls off what they planned and asked for, and leaves what the Owner said yes to", async () => {
  const h = await admin("helper"), o = await admin("owner"); await as("authenticated", h);
  await plan("switch", "maintenance_mode", true, IN_AN_HOUR()); await plan("prompt", "chat.agent", AGENT, null); await plan("prompt", "chat.system", MAIN, IN_AN_HOUR());
  await as("authenticated", o); const yes = (await rows(`select * from horsegpt.admin_rule_plans()`)).find((p) => p.rule_key === "chat.system");
  await db.query(`select horsegpt.admin_rule_decide($1, 'yes')`, [yes.id]); await db.query(`select horsegpt.admin_staff_remove($1, $2)`, [h, WHY]);
  const by = Object.fromEntries((await plansNow()).map((p) => [p.rule_key, p.status]));
  expect(by.maintenance_mode === "cancelled" && by["chat.agent"] === "cancelled" && by["chat.system"] === "planned", JSON.stringify(by));
  expect((await runPlans()) === 1, "the wrong plans ran"); await as("authenticated", o);
  expect((await rule("switch", "maintenance_mode")).value === false && (await rule("prompt", "chat.system")).value === MAIN, "not as decided");
});
await check("a plan asks at its time if the person may still change the rule", async () => {
  const h = await admin("helper"), was = await admin("owner"); await as("authenticated", h); await plan("switch", "maintenance_mode", true, IN_AN_HOUR());
  await as("authenticated", was); await plan("prompt", "chat.agent", AGENT, IN_AN_HOUR());
  // Gone or made a helper without the staff page, so nothing was called off.
  await asOwner(); await db.query(`delete from horsegpt.admins where user_id = $1`, [h]); await db.query(`update horsegpt.admins set role = 'helper' where user_id = $1`, [was]);
  expect((await runPlans()) === 0, "it ran"); const after = await plansNow();
  expect(after.length === 2 && after.every((p) => p.status === "failed" && /may not change this rule anymore/.test(p.note)), JSON.stringify(after));
  await as("authenticated", await admin("owner")); expect((await rule("switch", "maintenance_mode")).value === false, "the site closed");
});
await check("a due change to an Owner's chat feature is made by the timed job, and nobody signed in can start that job", async () => {
  const h = await admin("helper"), o = await admin("owner"), KEYS = ["ai_monthly_cap_usd", "ai_free_share_pct"], was = {};
  await as("authenticated", o); was[KEYS[0]] = (await rule("feature", KEYS[0])).value; await plan("feature", KEYS[0], !was[KEYS[0]], IN_AN_HOUR());
  await as("authenticated", h); was[KEYS[1]] = (await rule("feature", KEYS[1])).value; await plan("feature", KEYS[1], !was[KEYS[1]], IN_AN_HOUR());
  await as("authenticated", o); const { id } = (await rows(`select * from horsegpt.admin_rule_plans()`)).find((p) => p.rule_key === KEYS[1]); await db.query(`select horsegpt.admin_rule_decide($1, 'yes')`, [id]);
  await asOwner(); await db.query(`update horsegpt.rule_plans set run_at = now() - interval '1 minute'`);
  for (const who of [h, o]) { await as("authenticated", who); await mustFail(`select horsegpt.svc_rule_plans_run()`, [], /permission denied/); }
  expect((await plansNow()).every((p) => p.status === "planned"), "a due change was touched"); expect((await runPlans()) === 2, "the job didn't make both"); await as("authenticated", o);
  for (const k of KEYS) expect((await rule("feature", k)).value === !was[k], `${k} not changed`);
});
await check("the Owner puts every rule back to a time, but never turns a money switch on that way", async () => {
  await asOwner(); const money = (await one(`select key from horsegpt.feature_flags where touches_money order by key limit 1`)).key;
  await db.query(`update horsegpt.feature_flags set enabled = true where key = $1`, [money]);
  const at = new Date(Date.now() - 6e4).toISOString(), h = await admin("helper"); await as("authenticated", await admin("owner"));
  const before = (await rule("ai", "specialist_parallel_max")).value; await change("ai", "specialist_parallel_max", before + 1); await change("switch", money, false);
  expect((await rows(`select * from horsegpt.admin_rules_since($1)`, [at])).length === 2, "the list of changes is wrong");
  expect((await one(`select horsegpt.admin_rules_back_to($1, $2) n`, [at, WHY])).n === 1, "wrong number put back");
  expect((await rule("ai", "specialist_parallel_max")).value === before && (await rule("switch", money)).value === false, "not as it was");
  await as("authenticated", h); await mustFail(`select horsegpt.admin_rules_back_to($1, $2)`, [at, WHY], /HG_OWNER_ONLY/);
});
await check("the day this goes on, no part of the site closes for a member", async () => {
  const m = await member(); await as("authenticated", m);
  const { off } = (await one(`select horsegpt.app_state() s`)).s; expect(off.length === 0, `closed: ${off.join(", ")}`);
});
await check("an app turned off is off for everybody; one kept to a role is off for the others, on for staff", async () => {
  const m = await member(), h = await admin(); const off = async () => (await one(`select horsegpt.app_state() s`)).s.off;
  await as("authenticated", h); await change("switch", "app_news", false);
  await db.query(`select horsegpt.admin_switch_audience('app_jobs', 100, '{producer}', '{}', $1)`, [WHY]);
  expect((await off()).includes("app_news") && !(await off()).includes("app_jobs"), "staff");
  await as("authenticated", m); expect((await off()).includes("app_news") && (await off()).includes("app_jobs"), "member");
  await as("anon", null); expect((await off()).includes("app_news"), "visitor");
  await asOwner(); await db.query(`update horsegpt.accounts set roles = '{producer}' where user_id = $1`, [m]);
  await as("authenticated", m); expect(!(await off()).includes("app_jobs"), "a producer should see it");
  await as("authenticated", h); await mustFail(`select horsegpt.admin_switch_audience('app_jobs', 0, '{}', '{}', $1)`, [WHY], /HG_BAD_VALUE/);
  await mustFail(`select horsegpt.admin_switch_audience('stop_ai', 50, '{}', '{}', $1)`, [WHY], /HG_BAD_VALUE/);
});
await check("closed for repairs closes the site for members and visitors, not staff", async () => {
  await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = true where key = 'maintenance_mode'`);
  const closed = async () => (await one(`select horsegpt.app_state() s`)).s.closed, m = await member(), h = await admin();
  await as("authenticated", m); expect(await closed(), "member"); await as("anon", null); expect(await closed(), "visitor");
  await as("authenticated", h); expect(!(await closed()), "staff");
});
await check("the payout stop holds invite money, a creator's Learn sale and an inviter's share of one, and lets each go when it is off", async () => {
  const [seller, buyer] = [await member(), await member()]; await asOwner(); await db.query(`set local session_replication_role = replica`); // rows by themselves, without the sale behind them
  await db.query(`alter table horsegpt.creator_earnings drop constraint creator_earnings_purchase_id_fkey`); // undone with the test
  const share = await one(`insert into horsegpt.affiliate_ledger (tx_id, recipient_id, payee_id, tier, split_bps, amount_cents) values (gen_random_uuid(), $1, $1, 1, 4000, 100) returning id`, [seller]);
  const sale = await one(`insert into horsegpt.creator_earnings (creator_id, payee_id, entry_kind, source_kind, purchase_id, buyer_id, item_title, gross_cents, platform_fee_bps, platform_fee_cents, net_cents, creator_age_group, payout_route, available_on, test_mode, stripe_ref)
    values ($1, $1, 'sale', 'course', gen_random_uuid(), $2, 'Course', 1000, 1000, 100, 900, '18_plus', 'member', current_date, false, 'stop-1') returning id`, [seller, buyer]);
  const cut = await one(`insert into horsegpt.learn_affiliate_earnings (earning_id, tier, affiliate_id, payee_id, buyer_id, entry_kind, source_kind, platform_fee_cents, pool_bps, pool_cents, tier_bps, amount_cents, affiliate_age_group, payout_route, available_on, test_mode, stripe_ref)
    values ($1, 1, $2, $2, $3, 'sale', 'course', 100, 3333, 33, 4000, 13, '18_plus', 'member', current_date, false, 'stop-1') returning id`, [sale.id, seller, buyer]);
  await db.query(`set local session_replication_role = origin`);
  const pay = [[`update horsegpt.affiliate_ledger set status = 'payable' where id = $1`, share.id], [`select horsegpt.svc_learn_mark_paid_out(array[$1::uuid], 'po_1')`, sale.id], [`select horsegpt.svc_learn_affiliate_mark_paid_out(array[$1::uuid], 'po_1')`, cut.id]];
  await db.query(`update horsegpt.feature_flags set enabled = true where key = 'payout_freeze'`); for (const [sql, id] of pay) await mustFail(sql, [id], /HG_PAYOUTS_STOPPED/);
  await db.query(`update horsegpt.creator_earnings set item_title = 'Course one' where id = $1`, [sale.id]); // anything but paying still works
  await db.query(`update horsegpt.feature_flags set enabled = false where key = 'payout_freeze'`); for (const [sql, id] of pay) await db.query(sql, [id]);
  expect((await one(`select status from horsegpt.affiliate_ledger where id = $1`, [share.id])).status === "payable", "invite money");
  for (const [t, id] of [["creator_earnings", sale.id], ["learn_affiliate_earnings", cut.id]]) expect((await one(`select paid_out_at at from horsegpt.${t} where id = $1`, [id])).at, `${t} not paid`);
});
await check("the import stop holds every new import", async () => {
  await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = true where key = 'scraper_kill'`);
  await mustFail(`insert into horsegpt.ingest_runs default values`, [], /HG_IMPORTS_STOPPED/);
});
await finish();
