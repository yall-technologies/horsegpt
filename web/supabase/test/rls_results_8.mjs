// StatBook (Results and standings), part 8: freshness per source and correction windows (W44, ST-115). Only the
// server records what each source holds; a change marks it updated now; a source older than the stale setting reads
// stale and admins get one alert a day; a correction's deadline is the event date plus its association's window.
// Admin Studio (W51): admins add trivia; hiding a list item keeps the numbers in it.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_results_8.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { one, q, expect, member, admin } from "./harness/horses_results-helpers.mjs";

const src = async (key) => one(`select * from horsegpt.results_sources() where results_key = $1`, [key]);

await check("only the server records freshness; a change marks the source updated now", async () => {
  const A = await member();
  await as("authenticated", A);
  await mustFail(`select horsegpt.results_source_seen('barrel', current_date, 10)`, [], /permission denied|Only the server/);
  await as("service_role", null);
  await db.query(`select horsegpt.results_source_seen('barrel', '2026-11-01', 10)`);
  const first = await one(`select horsegpt.results_source_seen('barrel', '2026-11-01', 10) as changed`);
  expect(first.changed === false, "an unchanged source counted as updated");
  const moved = await one(`select horsegpt.results_source_seen('barrel', '2026-11-02', 11) as changed`);
  expect(moved.changed === true, "a new event didn't count as updated");
  await asOwner();
  const s = await src("barrel");
  expect(s.stale === false && s.age_minutes === 0 && String(s.latest_on).length > 0, `barrel ${JSON.stringify(s)}`);
});

await check("a source past the stale setting reads stale and admins get one alert a day", async () => {
  const boss = await admin();
  await asOwner();
  await db.query(`update horsegpt.data_sources set results_changed_at = now() - interval '30 hours' where results_key = 'prca'`);
  expect((await src("prca")).stale === true, "prca not stale after 30 hours");
  await as("service_role", null);
  await db.query(`select horsegpt.results_health_alerts()`);
  await db.query(`select horsegpt.results_health_alerts()`);
  await asOwner();
  const sent = await q(`select 1 from horsegpt.notifications where user_id = $1 and kind = 'results_health_stale_sources'`, [boss]);
  expect(sent.length === 1, `stale alerts ${sent.length}`);
  await db.query(`update horsegpt.data_sources set results_changed_at = now() where results_key = 'prca'`);
});

await check("rider-added runs are counted here", async () => {
  await as("service_role", null);
  await db.query(`select horsegpt.results_sources_local_seen()`);
  await asOwner();
  const s = await src("rider_added");
  expect(s.changed_at != null, "rider-added freshness not recorded");
});

await check("a correction's deadline is the event date plus its association's window", async () => {
  const A = await member();
  await as("authenticated", A);
  const id = (await one(`select horsegpt.request_correction('equine', 'Sample Reining Classic', 'nrha', 'My score was typed wrong', null, '2026-11-01', gen_random_uuid()) as id`)).id;
  const other = (await one(`select horsegpt.request_correction('barrel', 'Sample Jackpot', 'other', 'Wrong horse on my run', null, '2026-11-01', gen_random_uuid()) as id`)).id;
  await asOwner();
  const d = await one(`select deadline::text from horsegpt.result_corrections where id = $1`, [id]);
  expect(d.deadline === "2026-12-27", `nrha deadline ${d.deadline}`);
  const o = await one(`select deadline::text from horsegpt.result_corrections where id = $1`, [other]);
  expect(o.deadline === "2026-12-01", `other deadline ${o.deadline}`);
});

await check("admins add trivia (logged, answer hidden from members); hiding a list item keeps its numbers", async () => {
  const boss = await admin(), A = await member();
  await as("authenticated", A);
  await mustFail(`select horsegpt.admin_add_trivia(current_date, 'Who won the sample open?', array['Sample A','Sample B'], 1, 'Sample results page', 'sample reason')`, [], /Only an admin/);
  await as("authenticated", boss);
  await mustFail(`select horsegpt.admin_add_trivia(current_date, 'Who won the sample open?', array['Sample A','Sample B'], 3, 'Sample results page', 'sample reason')`, [], /one of the choices/);
  const id = (await one(`select horsegpt.admin_add_trivia(current_date, 'Who won the sample open?', array['Sample A','Sample B'], 2, 'Sample results page', 'sample reason') as id`)).id;
  await db.query(`select horsegpt.admin_set_results_list_item('auto_check_rules', 'wrong_division', 'Time does not fit the division cut-offs', null, 30, false, 'sample reason')`);
  await as("authenticated", A);
  await mustFail(`select answer_index from horsegpt.trivia_questions where id = $1`, [id], /permission denied/);
  await asOwner();
  expect((await one(`select answer_index from horsegpt.trivia_questions where id = $1`, [id])).answer_index === 1, "answer stored wrong");
  const l = await one(`select extra, enabled from horsegpt.results_lists where list_key = 'auto_check_rules' and item_key = 'wrong_division'`);
  expect(l.enabled === false && l.extra.split_seconds === 0.5, `list item ${JSON.stringify(l)}`);
  await db.query(`update horsegpt.results_lists set enabled = true where list_key = 'auto_check_rules' and item_key = 'wrong_division'`);
});

await finish("rls_results_8");
