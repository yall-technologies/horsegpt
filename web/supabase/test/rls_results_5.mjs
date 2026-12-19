// StatBook (Results and standings), part 5: telemetry and the health card (W28). Only the server adds to a measure;
// members can't read the numbers, admins can; the daily roll counts the app's own rows and can run again without
// doubling; a stop-ship (repeated money found) alerts every admin once a day; the return measure keeps one row
// per member per day. Lists (W9): a sport hidden in the upload_sports list takes no new member results.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_results_5.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { one, q, expect, member, admin } from "./harness/horses_results-helpers.mjs";

const APP = "results-standings";
const track = (m, dim = "", v = 1) => one(`select horsegpt.telemetry_track($1, $2, $3, $4) ok`, [APP, m, dim, v]);
const today = (m, dim = "") => one(`select coalesce(sum(total), 0)::numeric t, coalesce(sum(n), 0)::int n from horsegpt.telemetry_daily
  where day = current_date and app = $1 and measure = $2 and dim = $3`, [APP, m, dim]);

await check("only the server adds to a measure; counted and unknown measures are refused; set keeps the last value", async () => {
  const M = await member();
  await as("authenticated", M);
  await mustFail(`select horsegpt.telemetry_track('${APP}', 'searches', '', 1)`, [], /permission denied/);
  await as("service_role", null);
  expect((await track("searches")).ok && (await track("searches")).ok, "track refused");
  expect(!(await track("runs_added")).ok, "a counted measure was added to");
  expect(!(await track("no_such_measure")).ok, "unknown measure taken");
  expect(!(await track("searches", "Bad Dim!")).ok, "bad dim taken");
  await track("dup_money", "", 3);
  await track("dup_money", "", 0);
  await asOwner();
  const s = await today("searches"), d = await today("dup_money");
  expect(Number(s.t) === 2 && s.n === 2, `searches ${JSON.stringify(s)}`);
  expect(Number(d.t) === 0 && d.n === 1, `set measure ${JSON.stringify(d)}`);
});

await check("members can't read telemetry or the health card; admins can", async () => {
  const M = await member(), A = await admin();
  await as("service_role", null);
  await track("horse_views");
  await as("authenticated", M);
  expect((await q(`select 1 from horsegpt.telemetry_daily`)).length === 0, "member read telemetry");
  await mustFail(`select * from horsegpt.results_health_card()`, [], /Only an admin/);
  await mustFail(`select horsegpt.results_telemetry_roll()`, [], /Only the server or an admin/);
  await as("authenticated", A);
  const card = await q(`select measure, today from horsegpt.results_health_card() where measure = 'horse_views'`);
  expect(card.length === 1 && Number(card[0].today) >= 1, `admin card ${JSON.stringify(card)}`);
  expect((await q(`select distinct measure from horsegpt.results_health_card()`)).length === 34, "card misses measures");
});

await check("the roll counts the app's own rows and running it again doesn't double", async () => {
  const M = await member();
  await as("authenticated", M);
  await db.query(`select horsegpt.follow_target('event', 'SAMPLE-ROLL-1', 'SAMPLE', '{}', false, null)`);
  await db.query(`select horsegpt.follow_target('event', 'SAMPLE-ROLL-2', 'SAMPLE', '{}', false, null)`);
  await as("service_role", null);
  const before = Number((await one(`select count(*) n from horsegpt.result_follows`)).n);
  await db.query(`select horsegpt.results_telemetry_roll()`);
  await db.query(`select horsegpt.results_telemetry_roll()`);
  await asOwner();
  const f = await today("follows_per_member");
  expect(Number(f.t) === before && f.n >= 1, `follows ${JSON.stringify(f)} vs ${before}`);
});

await check("a stop-ship alerts every admin once a day; the open-days measure keeps one row per member per day", async () => {
  const A1 = await admin(), A2 = await admin(), M = await member();
  await as("service_role", null);
  await track("dup_money", "", 5);
  await db.query(`select horsegpt.results_telemetry_roll()`);
  await db.query(`select horsegpt.results_telemetry_roll()`);
  await asOwner();
  const got = await q(`select user_id from horsegpt.notifications where kind = 'results_health_dup_money' and user_id = any($1)`, [[A1, A2, M]]);
  expect(got.length === 2 && !got.some((g) => g.user_id === M), `stop-ship ${JSON.stringify(got)}`);
  await as("authenticated", M);
  await db.query(`select horsegpt.results_opened()`);
  await db.query(`select horsegpt.results_opened()`);
  await asOwner();
  expect(Number((await one(`select count(*) n from horsegpt.result_open_days where member_id = $1`, [M])).n) === 1, "open day doubled");
});

await check("a sport hidden in the Admin list takes no new member results; shown again, it does", async () => {
  const M = await member();
  const add = () => db.query(`select horsegpt.sport_result_submit('vaulting', 'SAMPLE VAULT MEET', current_date, null, null, 1, 'SAMPLE VAULTER', null, null, null, null, null, 'Posted sheet at the gate')`);
  await asOwner();
  await db.query(`update horsegpt.results_lists set enabled = false where list_key = 'upload_sports' and item_key = 'vaulting'`);
  await as("authenticated", M);
  await mustFail(`select horsegpt.sport_result_submit('vaulting', 'SAMPLE VAULT MEET', current_date, null, null, 1, 'SAMPLE VAULTER', null, null, null, null, null, 'Posted sheet at the gate')`, [], /not taking results/);
  await asOwner();
  await db.query(`update horsegpt.results_lists set enabled = true where list_key = 'upload_sports' and item_key = 'vaulting'`);
  await as("authenticated", M);
  await add();
  await asOwner();
  expect(Number((await one(`select count(*) n from horsegpt.sport_result_uploads where submitted_by = $1`, [M])).n) === 1, "shown sport refused");
});

await finish();
