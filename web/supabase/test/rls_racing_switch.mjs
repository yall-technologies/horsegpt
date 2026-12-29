// The off switch of Race picks (app_racing_fan): off closes every road in the database, a show and an account's own rights go on, and on brings everything back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_racing_switch.mjs   (each check is rolled back)
import { check, mustFail, db, as, asOwner, finish } from "./harness/rls-harness.mjs";
import { admin, one, rows, member, postResults, showWithField } from "./harness/wave5_groups-helpers.mjs";
import { as_, board, DAY, pick, race, results, run, same } from "./harness/racing-helpers.mjs";

const TABLES = ["fan_scores", "fantasy_picks", "race_cards", "race_confirms", "race_entries", "race_leagues", "race_picks", "race_players", "race_scores", "race_votes"];
const flip = async (on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $1 where key = 'app_racing_fan'`, [on]); };
const OFF = /HG_OFF: Race picks is switched off/;
const count = async (t) => Number((await one(`select count(*) n from horsegpt.${t}`)).n);
const league = (name) => rows(`select * from horsegpt.race_league_start($1, 'league', 'For fun', true, 'points', ${DAY}, ${DAY} + 30, 1)`, [name]);

/** A member with something in every table: a finished race, an open one, a league, a vote, a confirmation, a fan stable and a score beside the judges. */
async function played() {
  const P = await member(), A = await member(), B = await member(), { ev, cls } = await showWithField(P);
  const c = await race(A); await pick(c.id, c.e[0]);
  await as_(B); await pick(c.id, c.e[1]);
  await run(c.id); await results(A, c.id, { [c.e[0]]: 1, [c.e[1]]: 2 });
  await as_(B); await db.query(`select horsegpt.race_confirm($1, true)`, [c.id]);
  await db.query(`select horsegpt.race_vote($1)`, [c.id]);
  await db.query(`insert into horsegpt.race_players (shows) values ('members')`);
  await db.query(`select horsegpt.fantasy_pick($1, 'Sample Spin Doctor', 'Sample Rider A')`, [ev]);
  const [l] = await league("Sample Friday League"), open = await race(B); await pick(open.id, open.e[0]);
  await asOwner(); await db.query(`insert into horsegpt.results (event_id, class_id, horse_name, rider_name, place, score, status, run_order) values ($1, $2, 'Sample Slide Away', 'Sample Rider B', 1, null, 'unofficial', 9)`, [ev, cls]);
  const { id: res } = await one(`select id from horsegpt.results where class_id = $1`, [cls]);
  await as_(B); await db.query(`select horsegpt.fan_score_set($1, 71.5)`, [res]);
  return { P, A, B, ev, cls, c, l, open, res };
}
/** Every read a member has, by the name of the function: how many rows it gives. */
const reads = ({ ev, cls, c, l, open }) => ({
  race_board: `horsegpt.race_board(${DAY} - 30, ${DAY})`, race_card_picks: `horsegpt.race_card_picks('${c.id}')`, race_confirm_counts: `horsegpt.race_confirm_counts('${c.id}') where agree > 0`,
  race_pick_shares: `horsegpt.race_pick_shares('${c.id}') where total > 0`, race_vote_counts: `horsegpt.race_vote_counts(${DAY} - 30, ${DAY})`, race_show_classes: `horsegpt.race_show_classes('${ev}')`,
  race_league_days: `horsegpt.race_league_days('${l.id}')`, race_league_list: `horsegpt.race_league_list(true)`, race_leaderboard_rows: `horsegpt.race_leaderboard_rows(90)`,
  fan_events: `horsegpt.fan_events(100)`, fan_classes: `horsegpt.fan_classes('${ev}')`, fan_class_board: `horsegpt.fan_class_board('${cls}')`, fantasy_field: `horsegpt.fantasy_field('${ev}')`,
  fantasy_my_picks: `horsegpt.fantasy_my_picks('${ev}')`, fantasy_leaderboard: `horsegpt.fantasy_leaderboard('${ev}')`, open_race: `horsegpt.race_entries where card_id = '${open.id}'`,
});
const nonzero = async (w) => { const out = []; for (const [k, q] of Object.entries(reads(w))) if (Number((await one(`select count(*) n from ${q}`)).n) > 0) out.push(k); return out; };

await check("nothing is missed: every table has the switch rule, and every function that reads past the row rules asks for the switch", async () => {
  await asOwner();
  const has = await rows(`select tablename t from pg_policies where schemaname = 'horsegpt' and permissive = 'RESTRICTIVE' and cmd = 'ALL' and qual ~ 'race_on\\(' and with_check ~ 'race_on\\(' order by 1`);
  same(has.map((r) => r.t), TABLES, "tables with the rule");
  const own = await rows(`select tablename t from pg_tables where schemaname = 'horsegpt' and tablename ~ '^(race_|fan_|fantasy_)' order by 1`);
  same(own.map((r) => r.t).filter((t) => !TABLES.includes(t)), ["race_league_seats"], "tables without it");
  same((await one(`select has_table_privilege('authenticated', 'horsegpt.race_league_seats', 'select, insert, update, delete') x`)).x, false, "no member reaches the seats");
  const open = await rows(`select p.proname n from pg_proc p where p.pronamespace = 'horsegpt'::regnamespace and p.prosecdef and has_function_privilege('authenticated', p.oid, 'execute')
    and p.prosrc ~ '\\m(${[...TABLES, "race_league_seats"].join("|")})\\M' and p.prosrc !~ 'race_on\\(' order by 1`);
  // These answer yes, no or a number to the row rules themselves, and give no row away.
  same(open.map((r) => r.n), ["race_adds_left", "race_closed", "race_line_picked", "race_others_picked", "race_player_open", "race_typed_ok"], "functions that don't ask");
});

await check("off: a member and an admin read nothing and write nothing, by table or by function", async () => {
  const w = await played(), S = await admin();
  await as_(w.B); same(await nonzero(w), Object.keys(reads(w)), "on: everything has rows");
  for (const t of TABLES) if (!(await count(t))) throw new Error(`nothing in ${t} to hide`);
  await flip(false);
  for (const who of [w.A, w.B, S]) {
    await as_(who); same(await nonzero(w), [], "off: no function gives a row");
    for (const t of TABLES) same(await count(t), 0, `off: ${t}`);
  }
  await as_(w.B);
  const { c, l, open, ev, cls, res } = w, no = /row-level security/;
  await mustFail(`insert into horsegpt.race_cards (track, race_date, race_no) values ('Sample Downs', ${DAY}, 29)`, [], no);
  await mustFail(`insert into horsegpt.race_entries (card_id, program_no, horse_name) values ('${open.id}', '9', 'Sample Late')`, [], no);
  await mustFail(`insert into horsegpt.race_picks (card_id, win_entry) values ('${open.id}', '${open.e[1]}')`, [], /row-level security|every pick must be/);
  for (const q of [`update horsegpt.race_cards set surface = 'turf'`, `update horsegpt.race_entries set scratched = true`, `update horsegpt.race_picks set note = 'x'`, `update horsegpt.race_players set shows = 'only_me'`,
    `delete from horsegpt.race_picks`, `delete from horsegpt.race_entries`, `delete from horsegpt.race_cards`, `delete from horsegpt.fantasy_picks`, `delete from horsegpt.fan_scores`]) same((await db.query(q)).rowCount, 0, q);
  for (const q of [`race_open_class('${cls}')`, `race_confirm('${c.id}', false)`, `race_vote('${c.id}')`, `race_card_results('${open.id}', '{}')`, `race_results_save('${open.id}', '{}')`,
    `race_league_start('Sample Two', 'club', 'x', true, null, null, null, 1, null, null, 'horse', 'Sample Comet')`, `fantasy_pick('${ev}', 'Sample Gold Chip', 'Sample Rider C')`, `fan_score_set('${res}', 70)`])
    await mustFail(`select horsegpt.${q}`, [], OFF);
  await flip(true);
  await as_(w.B); same(await nonzero(w), Object.keys(reads(w)), "on again: everything is back");
  same((await rows(`select id from horsegpt.race_leagues`)).map((r) => r.id), [l.id], "the league is back");
});

await check("off: a show still saves entries and results, its races are scored, and nobody gets a race notice", async () => {
  const P = await member(), A = await member(), { ev, cls } = await showWithField(P);
  await as_(A); const { id } = await one(`select horsegpt.race_open_class($1) id`, [cls]);
  const line = async (h) => (await one(`select id from horsegpt.race_entries where card_id = $1 and horse_name = $2`, [id, h])).id;
  await pick(id, await line("Sample Spin Doctor"));
  await asOwner(); await db.query(`insert into horsegpt.result_follows (user_id, kind, src, ref, name) values ($1, 'horse', 'any', 'x', 'Sample New Star')`, [A]);
  const before = await count("notifications");
  await flip(false);
  const office = async () => { await as_(P); await db.query(`reset role`); }; // the office's own person, past the column grants
  await office();
  await db.query(`insert into horsegpt.entries (event_id, class_id, entrant_id, horse_name, rider_name, status) values ($1, $2, $3, 'Sample New Star', 'Sample Rider E', 'entered')`, [ev, cls, P]);
  await db.query(`update horsegpt.entries set status = 'scratched' where class_id = $1 and horse_name = 'Sample Spin Doctor'`, [cls]);
  await db.query(`update horsegpt.entries set status = 'entered' where class_id = $1 and horse_name = 'Sample Spin Doctor'`, [cls]);
  await postResults(P, ev, cls); await office(); same((await db.query(`update horsegpt.classes set status = 'final' where id = $1`, [cls])).rowCount, 1, "the office closes the class"); await asOwner();
  same((await one(`select status from horsegpt.race_cards where id = $1`, [id])).status, "official", "the race followed its show");
  same((await rows(`select points from horsegpt.race_scores where card_id = $1`, [id])).length, 1, "scored");
  await as("service_role"); same((await one(`select horsegpt.svc_race_tick() r`)).r, { told: 0, shows: 0 }, "the timed job rests");
  await asOwner(); same(await count("notifications"), before, "no notice");
  await flip(true); await as_(A);
  same((await board(`${DAY}, ${DAY} + 30`)).map((r) => r.is_me), [true], "the points are there when it is on again");
});

await check("off: Download my data still holds every race list, and an account can still be deleted", async () => {
  const { B } = await played();
  await as_(B); const on = (await one(`select horsegpt.my_data_export() x`)).x;
  await flip(false); await as_(B); const off = (await one(`select horsegpt.my_data_export() x`)).x;
  for (const k of ["race_game_settings", "race_picks", "race_results_confirmed", "race_votes", "races_added", "race_leagues_started", "race_league_seats", "scores_beside_the_judges", "fan_stable_picks"]) {
    if (!on[k].length) throw new Error(`${k} is empty`);
    same(off[k], on[k], k);
  }
  await asOwner(); await db.query(`delete from auth.users where id = $1`, [B]);
  same((await rows(`select 1 from horsegpt.race_picks where user_id = $1`, [B])).length, 0, "their picks went with them");
});

await check("only a row that says off closes it: a missing row leaves Race picks open, as on the screens", async () => {
  const A = await member(); await race(A);
  await asOwner(); await db.query(`delete from horsegpt.feature_flags where key = 'app_racing_fan'`);
  await as_(A); same((await count("race_cards")) > 0, true, "still open");
  await as("anon"); await mustFail(`select horsegpt.race_on()`, [], /permission denied/);
});

await finish();
