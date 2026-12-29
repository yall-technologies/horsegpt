// Row-level security tests for groups, barn announcements, meet, fan judging and fantasy
// (migration 20261217020000_horsegpt_wave5_groups.sql). Run AS the signed-in role, never as the service key.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_wave5_groups_2.mjs
// Part 2 of 2.
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, rows, count, member, minor, admin, block, showWithField, postResults } from "./harness/wave5_groups-helpers.mjs";

await check("meet: only opted-in adults see each other; mutual interest before messaging; block and report", async () => {
  await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = true where key = 'app_meet'`); // Meet starts off; undone with the check
  const a = await member(); const b = await member(); const c = await member(); const ad = await admin();
  await as("authenticated", a);
  await db.query(`select horsegpt.meet_set(true, 'Barrel racer looking for riding buddies', array['riding_buddy','dating'], 'Barrels', 'UT')`);
  await as("authenticated", c);
  assert((await count(`select count(*) n from horsegpt.meet_cards()`)) === 0, "not-opted-in sees cards");
  assert((await count(`select count(*) n from horsegpt.meet_profiles where user_id = $1`, [a])) === 0, "not-opted-in reads table");
  await as("authenticated", b);
  await db.query(`select horsegpt.meet_set(true, 'Trail rider', array['friends'], null, 'UT')`);
  const cards = await rows(`select * from horsegpt.meet_cards()`);
  assert(cards.length === 1 && cards[0].user_id === a, "b sees a");
  await mustFail(`select horsegpt.meet_message($1)`, [a], /HG_NOT_MATCHED/);
  assert((await one(`select horsegpt.meet_choose($1, 'interested') s`, [a])).s === "saved", "first interest");
  assert((await count(`select count(*) n from horsegpt.meet_cards()`)) === 0, "chosen card gone");
  await as("authenticated", a);
  assert((await count(`select count(*) n from horsegpt.meet_choices where target = $1`, [a])) === 0, "a can see b's interest in table");
  assert((await one(`select horsegpt.meet_choose($1, 'interested') s`, [b])).s === "match", "mutual = match");
  assert((await count(`select count(*) n from horsegpt.meet_matches()`)) === 1, "match listed");
  const thread = (await one(`select horsegpt.meet_message($1) t`, [b])).t;
  assert(thread, "dm thread opened");
  await db.query(`select horsegpt.report_item('meet_profile', $1, 'fake')`, [b]);
  await block(a, b);
  await as("authenticated", a);
  assert((await count(`select count(*) n from horsegpt.meet_matches()`)) === 0, "blocked match shows");
  await mustFail(`select horsegpt.meet_message($1)`, [b], /HG_NOT_MATCHED/);
  await as("authenticated", ad);
  const r = await one(`select * from horsegpt.admin_reports('open') where target_kind = 'meet_profile'`);
  await db.query(`select horsegpt.admin_resolve_report($1, 'hide')`, [r.id]);
  await as("authenticated", c);
  await db.query(`select horsegpt.meet_set(true, 'New here')`);
  const seen = await rows(`select user_id from horsegpt.meet_cards()`);
  assert(seen.length === 1 && seen[0].user_id === a, "hidden card still shown");
  await mustFail(`update horsegpt.meet_profiles set hidden_at = null where user_id = $1`, [c], /permission denied|admin/);
});
await check("meet: a member who turns out to be under 18 disappears from Meet at once", async () => {
  await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = true where key = 'app_meet'`); // Meet starts off; undone with the check
  const a = await member(); const b = await member();
  for (const u of [a, b]) { await as("authenticated", u); await db.query(`select horsegpt.meet_set(true, 'hi')`); }
  await asOwner();
  await db.query(`alter table horsegpt.accounts disable trigger accounts_guard_age`);
  await db.query(`update horsegpt.accounts set adult_on = current_date + 300 where user_id = $1`, [b]);
  await db.query(`alter table horsegpt.accounts enable trigger accounts_guard_age`);
  await as("authenticated", a);
  assert((await count(`select count(*) n from horsegpt.meet_cards()`)) === 0, "minor card shown");
  await as("authenticated", b);
  assert((await one(`select * from horsegpt.meet_status()`)).status === "not_allowed", "minor status");
});
await check("fantasy: pick up to 5 from the field (hidden classes left out), points from real results, leaderboard", async () => {
  const producer = await member(); const p1 = await member(); const p2 = await member(); const kid = await minor();
  const { ev, cls } = await showWithField(producer);
  await as("authenticated", p1);
  const field = await rows(`select * from horsegpt.fantasy_field($1)`, [ev]);
  assert(field.length === 3 && !field.some((f) => f.horse_name === "Sample Secret"), `field ${field.map((f) => f.horse_name)}`);
  await db.query(`select horsegpt.fantasy_pick($1, 'Sample Spin Doctor', 'Sample Rider A')`, [ev]);
  await db.query(`select horsegpt.fantasy_pick($1, 'sample slide away', 'SAMPLE RIDER B')`, [ev]);
  await mustFail(`select horsegpt.fantasy_pick($1, 'Sample Secret', 'Sample Rider D')`, [ev], /HG_NOT_IN_FIELD/);
  await mustFail(`insert into horsegpt.fantasy_picks (event_id, horse_name, pick_key) values ($1, 'x', 'x|')`, [ev], /permission denied/);
  await as("authenticated", p2);
  await db.query(`select horsegpt.fantasy_pick($1, 'Sample Gold Chip', 'Sample Rider C')`, [ev]);
  await as("authenticated", kid);
  await db.query(`select horsegpt.fantasy_pick($1, 'Sample Slide Away', 'Sample Rider B')`, [ev]);
  await as("authenticated", p2);
  assert((await count(`select count(*) n from horsegpt.fantasy_picks where event_id = $1`, [ev])) === 1, "sees others' picks");
  await postResults(producer, ev, cls);
  await as("authenticated", p1);
  const board = await rows(`select * from horsegpt.fantasy_leaderboard($1)`, [ev]);
  assert(board[0].points === 18 && board[0].is_me && board[0].place === 1, `board ${JSON.stringify(board)}`);
  const kidRow = board.find((r) => r.points === 8);
  assert(kidRow && kidRow.display_name === "Young rider J. Y.", `minor shown as ${kidRow?.display_name}`);
  assert(board.find((r) => r.points === 0), "zero-point player listed");
  const mine = await rows(`select * from horsegpt.fantasy_my_picks($1)`, [ev]);
  assert(mine.reduce((s, r) => s + r.points, 0) === 18, "my picks points");
  await as("anon", null);
  await mustFail(`select * from horsegpt.fantasy_leaderboard($1)`, [ev], /permission denied/);
});
await check("fantasy: at most 5 picks; picks close when the event starts", async () => {
  const producer = await member(); const p = await member();
  const { ev, cls } = await showWithField(producer);
  await asOwner();
  for (let i = 0; i < 4; i++) await db.query(`insert into horsegpt.entries (event_id, class_id, entrant_id, horse_name, rider_name, status) values ($1, $2, $4, $3, 'Sample Rider X', 'entered')`, [ev, cls, `Sample Extra ${i}`, producer]);
  await as("authenticated", p);
  const field = await rows(`select * from horsegpt.fantasy_field($1)`, [ev]);
  for (const f of field.slice(0, 5)) await db.query(`select horsegpt.fantasy_pick($1, $2, $3)`, [ev, f.horse_name, f.rider_name]);
  await mustFail(`select horsegpt.fantasy_pick($1, $2, $3)`, [ev, field[5].horse_name, field[5].rider_name], /HG_PICKS_FULL/);
  assert((await one(`select horsegpt.fantasy_pick($1, $2, $3, true) n`, [ev, field[0].horse_name, field[0].rider_name])).n === 4, "remove pick");
  const started = await showWithField(producer, 0);
  await as("authenticated", p);
  await mustFail(`select horsegpt.fantasy_pick($1, 'Sample Spin Doctor', 'Sample Rider A')`, [started.ev], /HG_PICKS_CLOSED/);
});
await check("fan judging: score a run, see the official score once posted, then locked; others' scores private; hidden classes refused", async () => {
  const producer = await member(); const f1 = await member(); const f2 = await member(); const f3 = await member();
  const { ev, cls } = await showWithField(producer, 0);
  await asOwner();
  const run = (await one(`insert into horsegpt.results (event_id, class_id, horse_name, rider_name, status, run_order) values ($1, $2, 'Sample Spin Doctor', 'Sample Rider A', 'unofficial', 1) returning id`, [ev, cls])).id;
  const hiddenCls = (await one(`select id from horsegpt.classes where event_id = $1 and not show_on_horsegpt`, [ev])).id;
  const secret = (await one(`insert into horsegpt.results (event_id, class_id, horse_name, status) values ($1, $2, 'Sample Secret', 'official') returning id`, [ev, hiddenCls])).id;
  for (const [u, s] of [[f1, 73], [f2, 71.5], [f3, 75]]) {
    await as("authenticated", u);
    await db.query(`select horsegpt.fan_score_set($1, $2)`, [run, s]);
  }
  await as("authenticated", f1);
  await mustFail(`select horsegpt.fan_score_set($1, 70)`, [secret], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.fan_score_set($1, 2000)`, [run], /HG_BAD_SCORE/);
  await mustFail(`insert into horsegpt.fan_scores (result_id, class_id, score) values ($1, $2, 1)`, [run, cls], /permission denied/);
  assert((await count(`select count(*) n from horsegpt.fan_scores where result_id = $1`, [run])) === 1, "reads others' scores");
  let b = await one(`select * from horsegpt.fan_class_board($1)`, [cls]);
  assert(Number(b.my_score) === 73 && b.official_score === null && Number(b.fan_avg) === 73.17 && b.fans === 3, `board ${JSON.stringify(b)}`);
  const classes = await rows(`select * from horsegpt.fan_classes($1)`, [ev]);
  assert(classes.length === 1 && classes[0].scored_by_me === 1, "fan classes");
  await asOwner();
  await db.query(`update horsegpt.results set status = 'official', score = 74.5, place = 1 where id = $1`, [run]);
  await as("authenticated", f1);
  b = await one(`select * from horsegpt.fan_class_board($1)`, [cls]);
  assert(Number(b.official_score) === 74.5 && b.official, "official score shown");
  await mustFail(`select horsegpt.fan_score_set($1, 74)`, [run], /HG_LOCKED/);
});

await finish();
