// The Racing app's own database rules, run AS the signed-in role: picks that close at post time, picks nobody else can see before that,
// points worked out once, typed results others confirm, races made from real shows, leagues, and no betting links.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_racing_app.mjs   (each check is rolled back)
import { check, mustFail, db, as, asOwner, finish } from "./harness/rls-harness.mjs";
import { assert, one, rows, count, member, minor, joinActive, block, showWithField, postResults } from "./harness/wave5_groups-helpers.mjs";

const as_ = (id) => as("authenticated", id);
const same = (got, want, what) => assert(JSON.stringify(got) === JSON.stringify(want), `${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const TODAY = "current_date";
let raceNo = 0;
async function race(owner, { track = "Sample Downs", starts = "now() + interval '2 hours'", day = TODAY } = {}) {
  await as_(owner);
  const c = await one(`insert into horsegpt.race_cards (track, race_date, race_no, starts_at) values ($1, ${day}, $2, ${starts}) returning id, rules, source`, [track, ++raceNo]);
  const e = [];
  for (const [i, n] of ["Sample Dancer", "Sample Comet", "Sample Dust", "Sample Moon"].entries())
    e.push((await one(`insert into horsegpt.race_entries (card_id, program_no, horse_name) values ($1, $2, $3) returning id`, [c.id, String(i + 1), n])).id);
  return { ...c, e };
}
const pick = (card, win, extra = {}) => db.query(
  `insert into horsegpt.race_picks (card_id, win_entry, place_entry, show_entry, exacta_first, exacta_second, note, best) values ($1,$2,$3,$4,$5,$6,$7,$8)
   on conflict (card_id, user_id) do update set win_entry = excluded.win_entry, place_entry = excluded.place_entry, show_entry = excluded.show_entry, exacta_first = excluded.exacta_first,
   exacta_second = excluded.exacta_second, note = excluded.note, best = excluded.best`,
  [card, win, extra.place ?? null, extra.show ?? null, extra.x1 ?? null, extra.x2 ?? null, extra.note ?? null, extra.best ?? false]);
const run = async (card) => { await asOwner(); await db.query(`update horsegpt.race_cards set starts_at = now() - interval '1 hour' where id = $1`, [card]); };
const results = async (who, card, f) => { await as_(who); await db.query(`select horsegpt.race_card_results($1, $2)`, [card, JSON.stringify(f)]); };
const board = (args = "current_date - 30, current_date") => rows(`select * from horsegpt.race_board(${args})`);
const setting = async (k, v) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [k, JSON.stringify(v)]); };

await check("picks close at post time: no new pick, no change, no leaving, no new horse, and the time can't be moved to open it again", async () => {
  const A = await member(), B = await member(), c = await race(A);
  await as_(B); await pick(c.id, c.e[0]);
  await run(c.id);
  await as_(B);
  await mustFail(`update horsegpt.race_picks set win_entry = '${c.e[1]}' where card_id = '${c.id}'`, [], /HG_LOCKED/);
  await mustFail(`delete from horsegpt.race_picks where card_id = '${c.id}'`, [], /HG_LOCKED/);
  await as_(A);
  await mustFail(`insert into horsegpt.race_picks (card_id, win_entry) values ('${c.id}', '${c.e[0]}')`, [], /HG_LOCKED/);
  await mustFail(`update horsegpt.race_cards set starts_at = now() + interval '3 hours' where id = '${c.id}'`, [], /HG_LOCKED/);
  await mustFail(`insert into horsegpt.race_entries (card_id, program_no, horse_name) values ('${c.id}', '9', 'Sample Late')`, [], /HG_LOCKED/);
});

await check("other members' picks stay hidden until the race closes; a blocked member's and a private player's stay hidden after", async () => {
  const A = await member(), B = await member(), C = await member(), D = await member(), c = await race(A);
  for (const u of [B, C, D]) { await as_(u); await pick(c.id, c.e[0], { note: "Mine" }); }
  await db.query(`insert into horsegpt.race_players (shows) values ('only_me')`);
  await block(C, A);
  await as_(A);
  same(await count(`select count(*) n from horsegpt.race_picks where card_id = $1`, [c.id]), 0, "nothing before post time");
  same((await rows(`select * from horsegpt.race_card_picks($1)`, [c.id])).length, 0, "nothing through the list either");
  same((await rows(`select * from horsegpt.race_pick_shares($1)`, [c.id])).map((r) => [r.entry_id, r.total]), [[null, 3]], "only how many picked");
  await as_(B); same(await count(`select count(*) n from horsegpt.race_picks where card_id = $1`, [c.id]), 1, "my own");
  await run(c.id); await as_(A);
  same((await rows(`select user_id from horsegpt.race_picks where card_id = $1`, [c.id])).map((r) => r.user_id), [B], "after: only the open player");
  same((await rows(`select * from horsegpt.race_pick_shares($1)`, [c.id])).filter((r) => r.entry_id).map((r) => [r.entry_id, r.picks, r.total]), [[c.e[0], 3, 3]], "shares count everybody");
});

await check("a member can't write a finish, a result, a rule or somebody else's league of points", async () => {
  const A = await member(), c = await race(A);
  same(c.rules.win, 5, "rules are the ones in force"); same(c.source, "typed", "typed");
  for (const set of ["status = 'official'", "rules = '{\"win\": 900}'", "results_at = now()", `results_by = '${A}'`])
    await mustFail(`update horsegpt.race_cards set ${set} where id = '${c.id}'`, [], /HG_RACE_FIXED/);
  await mustFail(`update horsegpt.race_entries set finish_pos = 1 where id = '${c.e[0]}'`, [], /HG_RACE_FIXED/);
  await mustFail(`insert into horsegpt.race_scores (card_id, user_id, race_date, points) values ('${c.id}', '${A}', current_date, 999)`, [], /permission denied/);
  await mustFail(`insert into horsegpt.race_votes (card_id, user_id, race_date) values ('${c.id}', '${A}', current_date)`, [], /permission denied/);
  await mustFail(`select horsegpt.race_score_card('${c.id}')`, [], /permission denied/);
  await mustFail(`select horsegpt.race_show_sync('${c.id}')`, [], /permission denied/);
  await mustFail(`select horsegpt.svc_race_tick()`, [], /permission denied/);
  const made = await one(`insert into horsegpt.race_cards (track, race_date, race_no, status, rules, results_by) values ('Sample Trick', current_date, 9, 'official', '{"win": 900}', '${A}') returning status, rules, results_by`);
  same([made.status, made.rules.win, made.results_by], ["open", 5, null], "what the phone sends is not believed");
});

await check("scoring: win, place, show, exacta, best pick doubled; a correction writes over the points and never adds them twice", async () => {
  const A = await member(), B = await member(), c = await race(A);
  await as_(B); await pick(c.id, c.e[0], { place: c.e[1], show: c.e[2], x1: c.e[0], x2: c.e[1], best: true });
  await run(c.id);
  await results(A, c.id, { [c.e[0]]: 1, [c.e[1]]: 2, [c.e[2]]: 3 });
  await as_(B);
  const s = await one(`select points, win_hit, exacta_hit, best, safe, held from horsegpt.race_scores where card_id = $1`, [c.id]);
  same(s, { points: 25, win_hit: true, exacta_hit: true, best: true, safe: true, held: false }, "5x2 + 3 + 2 + 10");
  const n = await rows(`select title, body from horsegpt.notifications where kind = 'race_scored'`);
  same(n.map((x) => x.body), ["You earned 25 points."], "told once");
  await results(A, c.id, { [c.e[1]]: 1, [c.e[0]]: 2, [c.e[2]]: 3 });
  await as_(B);
  same(await rows(`select points from horsegpt.race_scores where card_id = $1`, [c.id]), [{ points: 5 }], "place 3 + show 2, one row");
  same((await board()).find((r) => r.is_me).points, 5, "the board reads the same row");
});

await check("dead heat: both winners pay; a scratched horse earns nothing and doesn't count as a try", async () => {
  const A = await member(), B = await member(), C = await member(), D = await member(), c = await race(A);
  await as_(B); await pick(c.id, c.e[0]); await as_(C); await pick(c.id, c.e[1]); await as_(D); await pick(c.id, c.e[3]);
  await as_(A); await db.query(`update horsegpt.race_entries set scratched = true where id = $1`, [c.e[3]]);
  await as_(D); same((await rows(`select kind from horsegpt.notifications`)).map((r) => r.kind), ["race_scratched"], "told about the scratch");
  await mustFail(`update horsegpt.race_picks set win_entry = '${c.e[3]}' where card_id = '${c.id}'`, [], /HG_PICK_SCRATCHED/);
  await run(c.id); await results(A, c.id, { [c.e[0]]: 1, [c.e[1]]: 1, [c.e[2]]: 3 });
  await asOwner();
  const by = Object.fromEntries((await rows(`select user_id, points, win_pick from horsegpt.race_scores where card_id = $1`, [c.id])).map((r) => [r.user_id, [r.points, r.win_pick]]));
  same([by[B], by[C], by[D]], [[5, true], [5, true], [0, false]], "both winners, void pick");
});

await check("surprise winner: extra points only with enough picks and few on the winner", async () => {
  await setting("race_longshot_least", 5); await setting("race_longshot_share", 20);
  const A = await member(), c = await race(A), who = [];
  for (let i = 0; i < 5; i++) { const m = await member(); who.push(m); await as_(m); await pick(c.id, i ? c.e[1] : c.e[0]); }
  await run(c.id); await results(A, c.id, { [c.e[0]]: 1 });
  await as_(who[0]); same(await one(`select points, surprise from horsegpt.race_scores where card_id = $1`, [c.id]), { points: 10, surprise: true }, "5 + 5");
});

await check("typed results: the typist's own points wait for another member; nobody confirms their own", async () => {
  const A = await member(), B = await member(), c = await race(A);
  await as_(A); await pick(c.id, c.e[0]);
  await run(c.id); await results(A, c.id, { [c.e[0]]: 1 });
  same((await board()).filter((r) => r.is_me).length, 0, "not on the board yet");
  await mustFail(`select horsegpt.race_confirm('${c.id}', true)`, [], /HG_OWN_RESULTS/);
  await as_(B); await db.query(`select horsegpt.race_confirm($1, true)`, [c.id]);
  same((await one(`select agree, disagree, mine from horsegpt.race_confirm_counts($1)`, [c.id])), { agree: 1, disagree: 0, mine: true }, "counted");
  await as_(A); same((await board()).find((r) => r.is_me).points, 5, "on the board once confirmed");
  await results(A, c.id, { [c.e[1]]: 1 });
  same((await board()).filter((r) => r.is_me).length, 0, "a correction needs a new confirmation");
});

await check("results wait for the race, need a winner, and only the member who added it types them", async () => {
  const A = await member(), B = await member(), c = await race(A);
  await as_(A); await mustFail(`select horsegpt.race_card_results('${c.id}', '{"${c.e[0]}": 1}')`, [], /HG_NOT_RUN/);
  await run(c.id); await as_(A); await mustFail(`select horsegpt.race_card_results('${c.id}', '{"${c.e[0]}": 2}')`, [], /HG_NO_FINISH/);
  await as_(B); await mustFail(`select horsegpt.race_card_results('${c.id}', '{"${c.e[0]}": 1}')`, [], /HG_NOT_YOURS/);
});

await check("one best pick a day: it moves while picks are open and stays once its race has run", async () => {
  const A = await member(), B = await member(), one_ = await race(A), two = await race(A), three = await race(A);
  await as_(B); await pick(one_.id, one_.e[0], { best: true }); await pick(two.id, two.e[0], { best: true });
  same((await rows(`select card_id from horsegpt.race_picks where best`)).map((r) => r.card_id), [two.id], "moved");
  await run(two.id); await as_(B);
  await mustFail(`insert into horsegpt.race_picks (card_id, win_entry, best) values ('${three.id}', '${three.e[0]}', true)`, [], /HG_BEST_USED/);
  await mustFail(`insert into horsegpt.race_picks (card_id, show_entry, best) values ('${three.id}', '${three.e[0]}', true)`, [], /HG_BEST_WIN/);
});

await check("a race others picked in stays: no delete, no new name, no horse taken out", async () => {
  const A = await member(), B = await member(), c = await race(A);
  await as_(B); await pick(c.id, c.e[0]);
  await as_(A);
  await mustFail(`delete from horsegpt.race_cards where id = '${c.id}'`, [], /HG_HAS_PICKS/);
  await mustFail(`update horsegpt.race_cards set track = 'Sample Other' where id = '${c.id}'`, [], /HG_HAS_PICKS/);
  await mustFail(`delete from horsegpt.race_entries where id = '${c.e[0]}'`, [], /HG_HAS_PICKS/);
  await mustFail(`update horsegpt.race_entries set horse_name = 'Sample Swap' where id = '${c.e[0]}'`, [], /HG_HAS_PICKS/);
  await db.query(`delete from horsegpt.race_entries where id = $1`, [c.e[3]]);
  await asOwner(); await db.query(`delete from auth.users where id = $1`, [B]);
  await as_(A); await db.query(`delete from horsegpt.race_cards where id = $1`, [c.id]);
  same(await count(`select count(*) n from horsegpt.race_cards where id = $1`, [c.id]), 0, "nobody left in it: it goes");
});

await check("no betting site gets in: links, notes, league names, and Admin can add more", async () => {
  const A = await member(), c = await race(A);
  await as_(A);
  await mustFail(`update horsegpt.race_cards set stream_url = 'https://www.twinspires.com/live' where id = '${c.id}'`, [], /HG_BET_LINK/);
  await mustFail(`update horsegpt.race_cards set stream_url = 'http://example.org/x' where id = '${c.id}'`, [], /stream_url/);
  await mustFail(`insert into horsegpt.race_picks (card_id, win_entry, note) values ('${c.id}', '${c.e[0]}', 'Use my DraftKings code')`, [], /HG_BET_LINK/);
  await db.query(`update horsegpt.race_cards set stream_url = 'https://example.org/live' where id = $1`, [c.id]);
  await setting("race_blocked_sites", "samplebets.example, other.example");
  await as_(A);
  await mustFail(`update horsegpt.race_cards set replay_url = 'https://SampleBets.example/a' where id = '${c.id}'`, [], /HG_BET_LINK/);
  await setting("race_blocked_sites", "");
  await as_(A); same((await one(`select horsegpt.no_bet_links('see fanduel.com') a, horsegpt.no_bet_links(null) b, horsegpt.no_bet_links('Sharp works') c`)), { a: false, b: true, c: true }, "the built-in list stays");
});

await check("limits: races a day come from Admin", async () => {
  const A = await member(); await setting("race_cards_per_day", 1); await race(A);
  await as_(A); await mustFail(`insert into horsegpt.race_cards (track, race_date, race_no) values ('Sample Two', current_date, 1)`, [], /HG_RATE_LIMIT/);
});

await check("a class at a real show: opened once, its entries come in, private classes stay out, nobody edits it by hand", async () => {
  const P = await member(), A = await member(), B = await member(), { ev, cls } = await showWithField(P);
  await as_(A);
  same((await rows(`select class_name, entries, card_id from horsegpt.race_show_classes($1)`, [ev])), [{ class_name: "Open Reining", entries: 3, card_id: null }], "only the public class");
  const id = (await one(`select horsegpt.race_open_class($1) id`, [cls])).id;
  await as_(B); same((await one(`select horsegpt.race_open_class($1) id`, [cls])).id, id, "same race for everybody");
  const c = await one(`select source, discipline, race_type, status, starts_at is not null timed from horsegpt.race_cards where id = $1`, [id]);
  same(c, { source: "show", discipline: "reining", race_type: "Open Reining", status: "open", timed: true }, "facts from the show");
  same((await rows(`select horse_name from horsegpt.race_entries where card_id = $1 order by horse_name`, [id])).length, 3, "field");
  const hid = await (async () => { await asOwner(); return (await one(`select id from horsegpt.classes where event_id = $1 and name = 'Private Class'`, [ev])).id; })();
  await as_(A);
  await mustFail(`select horsegpt.race_open_class('${hid}')`, [], /HG_NO_CLASS/);
  await mustFail(`update horsegpt.race_cards set distance = '6 f' where id = '${id}'`, [], /HG_SHOW_RACE/);
  await mustFail(`insert into horsegpt.race_entries (card_id, program_no, horse_name) values ('${id}', '50', 'Sample Fake')`, [], /HG_SHOW_RACE/);
  await mustFail(`select horsegpt.race_card_results('${id}', '{}')`, [], /HG_SHOW_RACE/);
});

await check("the show's own results score the race by themselves, a scratch is passed on, and a hidden class hides the race", async () => {
  const P = await member(), A = await member(), B = await member(), { ev, cls } = await showWithField(P);
  await as_(A); const id = (await one(`select horsegpt.race_open_class($1) id`, [cls])).id;
  const e = Object.fromEntries((await rows(`select id, horse_name from horsegpt.race_entries where card_id = $1`, [id])).map((r) => [r.horse_name, r.id]));
  await pick(id, e["Sample Spin Doctor"], { best: true }); await as_(B); await pick(id, e["Sample Gold Chip"]);
  await asOwner(); await db.query(`update horsegpt.entries set status = 'scratched' where class_id = $1 and horse_name = 'Sample Gold Chip'`, [cls]);
  await as_(B); same((await rows(`select title from horsegpt.notifications`)).map((r) => r.title), ["Sample Gold Chip is scratched"], "scratch passed on");
  await postResults(P, ev, cls);
  await as_(A); same((await one(`select status from horsegpt.race_cards where id = $1`, [id])).status, "closed", "runs posted: picks closed, not final");
  await asOwner(); await db.query(`update horsegpt.classes set status = 'final' where id = $1`, [cls]);
  await as_(A);
  same((await one(`select status from horsegpt.race_cards where id = $1`, [id])).status, "official", "official with the class");
  same((await one(`select points, held from horsegpt.race_scores where card_id = $1`, [id])), { points: 10, held: false }, "win 5 doubled");
  await asOwner(); await db.query(`update horsegpt.results set place = 2, status = 'corrected' where class_id = $1 and horse_name = 'Sample Spin Doctor'`, [cls]);
  await db.query(`update horsegpt.results set place = 1, status = 'corrected' where class_id = $1 and horse_name = 'Sample Slide Away'`, [cls]);
  await as_(A); same((await one(`select points from horsegpt.race_scores where card_id = $1`, [id])).points, 0, "the correction reached the points");
  await asOwner(); await db.query(`update horsegpt.classes set show_on_horsegpt = false where id = $1`, [cls]);
  await as_(A); same(await count(`select count(*) n from horsegpt.race_cards where id = $1`, [id]), 0, "class hidden: race hidden");
});

await check("barrel race split by divisions: the fastest time wins, not each division's first place", async () => {
  const P = await member(), A = await member(), { ev, cls } = await showWithField(P);
  await as_(A); const id = (await one(`select horsegpt.race_open_class($1) id`, [cls])).id;
  await asOwner();
  await db.query(`insert into horsegpt.results (event_id, class_id, horse_name, rider_name, division, place, time_seconds, status) values
    ($1,$2,'Sample Slide Away','Sample Rider B','2D',1,17.9,'official'), ($1,$2,'Sample Spin Doctor','Sample Rider A','1D',1,17.2,'official'), ($1,$2,'Sample Gold Chip','Sample Rider C','1D',2,17.3,'official')`, [ev, cls]);
  same((await rows(`select horse_name, finish_pos from horsegpt.race_entries where card_id = $1 order by finish_pos`, [id])).map((r) => [r.horse_name, r.finish_pos]),
    [["Sample Spin Doctor", 1], ["Sample Gold Chip", 2], ["Sample Slide Away", 3]], "by the clock");
});

await check("a followed horse entered at a show tells its follower once; a typed race never does", async () => {
  const P = await member(), A = await member(), F = await member(), { cls } = await showWithField(P);
  await asOwner(); await db.query(`insert into horsegpt.result_follows (user_id, kind, src, ref, name) values ($1, 'horse', 'any', 'x', 'SAMPLE GOLD CHIP'), ($1, 'horse', 'any', 'y', 'Sample Dancer')`, [F]);
  await race(A); await as_(A); await db.query(`select horsegpt.race_open_class($1)`, [cls]);
  await as_(F);
  same((await rows(`select title from horsegpt.notifications where kind = 'race_entered'`)).map((r) => r.title), ["Sample Gold Chip is entered"], "one notice");
  same((await rows(`select horse_name from horsegpt.race_followed(current_date) order by 1`)).map((r) => r.horse_name), ["Sample Dancer", "Sample Gold Chip"], "both in the list");
});

await check("boards: friends, following, a track, a league; a private player is on nobody's board; young riders keep their safe name", async () => {
  const A = await member(), B = await member({ first_name: "Bravo" }), C = await member(), Y = await minor(), c = await race(A, { track: "Sample Oval" });
  for (const u of [B, C, Y]) { await as_(u); await pick(c.id, c.e[0]); }
  await as_(C); await db.query(`insert into horsegpt.race_players (shows) values ('only_me')`);
  await run(c.id); await results(A, c.id, { [c.e[0]]: 1 });
  await asOwner(); await db.query(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'member', $2)`, [A, B]);
  await as_(A);
  const all = await board();
  same(all.map((r) => r.user_id).sort(), [B, Y].sort(), "private player left out");
  assert(all.find((r) => r.user_id === Y).name.startsWith("Young rider"), "safe name for a young rider");
  const said = await rows(`select user_id, who from horsegpt.race_card_picks($1)`, [c.id]);
  assert(said.find((r) => r.user_id === Y).who.startsWith("Young rider"), "the same safe name beside their pick");
  same(said.map((r) => r.who).sort(), all.map((r) => r.name).sort(), "one name a member, on the board and beside the pick");
  same((await board("current_date, current_date, null, null, null, 'following'")).map((r) => r.user_id), [B], "following");
  same((await board("current_date, current_date, null, null, null, 'friends'")).length, 0, "not friends until both follow");
  same((await board("current_date, current_date, null, 'sample oval'")).length, 2, "track"); same((await board("current_date, current_date, null, 'Sample Nowhere'")).length, 0, "other track");
  same((await board("current_date, current_date, null, null, null, 'all', null, 'share', 2")).length, 0, "share needs enough picks");
});

await check("leagues: started as a group, seen by who may see the group, counted from its own days, invite-only ones stay hidden", async () => {
  const A = await member(), B = await member(), X = await member(), Y = await minor(), c = await race(A);
  const start = (open) => `select * from horsegpt.race_league_start('Sample Friends League', 'league', 'For fun', ${open}, 'points', current_date, current_date + 30, 1)`;
  await as_(Y); await mustFail(start(true), [], /HG_ADULTS_ONLY/);
  await as_(A); const l = await one(start(false));
  await asOwner(); const g = (await one(`select group_id from horsegpt.race_leagues where id = $1`, [l.id])).group_id; await joinActive(g, B);
  await as_(B); await pick(c.id, c.e[0]); await as_(X); await pick(c.id, c.e[0]);
  await run(c.id); await results(A, c.id, { [c.e[0]]: 1 });
  await as_(B);
  same((await rows(`select name, points from horsegpt.race_league_days($1) where race_date is not null`, [l.id])).map((r) => r.points), [5], "members only");
  same((await rows(`select name, joined from horsegpt.race_league_list(true)`)), [{ name: "Sample Friends League", joined: true }], "mine");
  await as_(X);
  same((await rows(`select * from horsegpt.race_league_days($1)`, [l.id])).length, 0, "outsider sees nothing");
  same(await count(`select count(*) n from horsegpt.race_leagues`), 0, "nor the league"); same((await rows(`select * from horsegpt.race_league_list(false)`)).length, 0, "nor in the list");
  await mustFail(`select * from horsegpt.race_league_start('Sample Steal', 'league', '', true, 'points', current_date, current_date + 7, 1, null, null, null, null, '${l.id}')`, [], /HG_NOT_YOURS/);
  await mustFail(`select * from horsegpt.race_league_start('Bet at fanduel.com', 'club', '', true, null, null, null, 1, null, null, 'horse', 'Sample Dancer')`, [], /HG_BET_LINK/);
});

await check("race of the day: one vote a day, only after the results", async () => {
  const A = await member(), B = await member(), one_ = await race(A), two = await race(A);
  await as_(B); await mustFail(`select horsegpt.race_vote('${one_.id}')`, [], /HG_NOT_RUN/);
  for (const c of [one_, two]) { await run(c.id); await results(A, c.id, { [c.e[0]]: 1 }); }
  await as_(B); await db.query(`select horsegpt.race_vote($1)`, [one_.id]); await db.query(`select horsegpt.race_vote($1)`, [two.id]);
  same((await rows(`select card_id, votes, mine from horsegpt.race_vote_counts(current_date, current_date)`)), [{ card_id: two.id, votes: 1, mine: true }], "moved, not added");
});

await check("hidden results: the notice doesn't give the result away; notices can be turned off", async () => {
  const A = await member(), B = await member(), C = await member(), c = await race(A);
  await as_(B); await pick(c.id, c.e[0]); await db.query(`insert into horsegpt.race_players (hide_results) values (true)`);
  await as_(C); await pick(c.id, c.e[0]); await db.query(`insert into horsegpt.race_players (tell_scored) values (false)`);
  await run(c.id); await results(A, c.id, { [c.e[0]]: 1 });
  await as_(B); assert(!/point|earn/i.test((await one(`select body from horsegpt.notifications`)).body), "nothing given away");
  await as_(C); same(await count(`select count(*) n from horsegpt.notifications`), 0, "turned off");
});

await check("timed job: tells pickers once before post time, and only when its switch is on", async () => {
  const A = await member(), B = await member(), c = await race(A, { starts: "now() + interval '10 minutes'" });
  await as_(B); await pick(c.id, c.e[0]);
  await as("service_role"); same((await one(`select horsegpt.svc_race_tick() r`)).r.told, 0, "off");
  await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = true where key = 'race_soon_notices'`);
  await as("service_role"); same((await one(`select horsegpt.svc_race_tick() r`)).r.told, 1, "once"); same((await one(`select horsegpt.svc_race_tick() r`)).r.told, 0, "not twice");
});

await check("judge along: closer scores earn more, from Admin's numbers", async () => {
  const P = await member(), A = await member(), { ev, cls } = await showWithField(P);
  await postResults(P, ev, cls);
  await db.query(`insert into horsegpt.fan_scores (user_id, result_id, class_id, score) select $1, id, class_id, score + case when run_order = 1 then 0 else 1 end from horsegpt.results where class_id = $2 and score is not null`, [A, cls]);
  await as_(A); same(await rows(`select place, is_me, runs, points from horsegpt.fan_judge_board($1)`, [ev]), [{ place: 1, is_me: true, runs: 2, points: 8 }], "5 + 3");
});

await check("the member who typed a race deletes their account: the race, others' picks and points stay, with nobody's name on it; a race nobody else picked goes", async () => {
  const A = await member(), B = await member(), c = await race(A), alone = await race(A);
  await as_(A); await pick(c.id, c.e[0]); await pick(alone.id, alone.e[0]);
  await as_(B); await pick(c.id, c.e[0]);
  await run(c.id); await results(A, c.id, { [c.e[0]]: 1 });
  await asOwner(); await db.query(`delete from auth.users where id = $1`, [A]);
  same(await rows(`select created_by, results_by, status from horsegpt.race_cards where id = $1`, [c.id]), [{ created_by: null, results_by: null, status: "official" }], "the race stays");
  same((await rows(`select user_id from horsegpt.race_scores where card_id = $1`, [c.id])).map((r) => r.user_id), [B], "only the leaver's points go");
  same(await count(`select count(*) n from horsegpt.race_entries where card_id = $1`, [c.id]), 4, "the horses stay");
  same(await count(`select count(*) n from horsegpt.race_cards where id = $1`, [alone.id]), 0, "nobody else picked");
  await as_(B); await mustFail(`select horsegpt.race_card_results('${c.id}', '{"${c.e[1]}": 1}')`, [], /HG_NOT_YOURS/);
});

await check("entered notices: nobody is told about a name taken down, a private rider or horse, a hidden class, or across a block; an open one is told", async () => {
  const follow = (u, kind, name) => db.query(`insert into horsegpt.result_follows (user_id, kind, src, ref, name) values ($1, $2, 'any', $3, $3)`, [u, kind, name]);
  const told = async (change) => {
    const P = await member(), A = await member(), F = await member(), { ev, cls } = await showWithField(P);
    await asOwner(); await follow(F, "rider", "Sample Rider B"); await follow(F, "horse", "Sample Slide Away");
    const en = await one(`select id, horse_name, rider_name from horsegpt.entries where class_id = $1 and rider_name = 'Sample Rider B'`, [cls]);
    await change({ P, F, ev, cls, en });
    await as_(A); const id = (await one(`select horsegpt.race_open_class($1) id`, [cls])).id;
    await as_(F); const seen = await count(`select count(*) n from horsegpt.race_entries where card_id = $1 and jockey = 'Sample Rider B'`, [id]);
    const n = await count(`select count(*) n from horsegpt.notifications where kind = 'race_entered'`);
    await asOwner(); await db.query(`delete from horsegpt.suppressions where reason = 'race test'`); await db.query(`delete from horsegpt.result_follows where user_id = $1`, [F]);
    return [seen, n];
  };
  const profile = async (owner, visibility) => (await one(`insert into horsegpt.profiles (kind, slug, name, owner_id, visibility) values ('rider', 'sample-' || substr(gen_random_uuid()::text, 1, 8), 'Sample Rider B', $1, $2) returning id`, [owner, visibility])).id;
  same(await told(async () => {}), [1, 1], "open: told once");
  same(await told(async () => db.query(`insert into horsegpt.suppressions (target_kind, value, reason) values ('rider_name', 'Sample Rider B', 'race test')`)), [0, 0], "name taken down");
  same(await told(async ({ P, en }) => db.query(`update horsegpt.entries set rider_profile_id = $1 where id = $2`, [await profile(P, "private"), en.id])), [0, 0], "private rider");
  same(await told(async ({ P, F, en }) => { await db.query(`update horsegpt.entries set rider_profile_id = $1 where id = $2`, [await profile(P, "members"), en.id]); await block(F, P); }), [0, 0], "blocked");
});

await check("league seats: everyone reads the same people and points; a blocked, gone or deleted member keeps their points with no name; coming back is a new seat", async () => {
  const [A, B, C, D] = [await member(), await member(), await member(), await member()], X = await member();
  await as_(A); const l = await one(`select * from horsegpt.race_league_start('Sample Pairs', 'league', 'x', true, 'head_to_head', current_date - 1, current_date + 30, 1)`);
  await asOwner(); const g = (await one(`select group_id from horsegpt.race_leagues where id = $1`, [l.id])).group_id;
  for (const u of [B, C, D]) await joinActive(g, u);
  await as_(B); await db.query(`insert into horsegpt.race_players (shows) values ('only_me')`);
  const c = await race(D); for (const u of [B, C, D]) { await as_(u); await pick(c.id, c.e[u === C ? 1 : 0]); }
  await run(c.id); await results(D, c.id, { [c.e[0]]: 1, [c.e[1]]: 2 }); await as_(A); await db.query(`select horsegpt.race_confirm($1, true)`, [c.id]);
  const read = async (u) => { await as_(u); return rows(`select seat, name, handle, gone, points from horsegpt.race_league_days($1)`, [l.id]); };
  const facts = (r) => r.map((x) => [x.seat, x.points]), first = facts(await read(A));
  same(first.map((x) => x[1]).sort(), [0, 0, 5, 5], "four seats");
  await block(A, C);
  const blocked = await read(A); same(facts(blocked), first, "same people and points"); same(blocked.filter((r) => r.name === "A member").map((r) => r.handle), [null], "no name for the blocked one");
  same(facts(await read(D)), first, "the other side reads the same");
  assert((await read(D)).every((r) => r.name !== "A member"), "inside the league an only-me player has a name, as the setting says");
  same((await read(X)).filter((r) => r.name === "A member").length, 1, "outside it they have none");
  await as_(C); await mustFail(`select * from horsegpt.race_league_seats`, [], /permission denied/);
  await asOwner(); await db.query(`delete from horsegpt.group_members where group_id = $1 and user_id = $2`, [g, C]);
  same(facts(await read(A)), first, "left"); same((await read(D)).filter((r) => r.gone).map((r) => r.name), ["A member who left"], "no name");
  await asOwner(); await db.query(`delete from auth.users where id = $1`, [D]);
  same(facts(await read(A)), first, "account deleted: the points stay, also from a race they typed"); same((await read(B)).filter((r) => r.gone).length, 2, "both gone");
  await joinActive(g, C); await as_(B); same((await rows(`select jsonb_array_length(spans) n, gone from horsegpt.race_league_days($1) order by 1 desc`, [l.id]))[0], { n: 2, gone: false }, "back with a second seat");
});

await check("no post time: results wait for the day; a name taken down leaves a typed race; a line whose entry was deleted is gone and scratched", async () => {
  const A = await member(), B = await member(), P = await member(), c = await race(A, { starts: "null", day: "current_date + 1" });
  await as_(A); await mustFail(`select horsegpt.race_card_results('${c.id}', '{"${c.e[0]}": 1}')`, [], /HG_NOT_RUN/);
  await asOwner(); await db.query(`update horsegpt.race_entries set jockey = 'Sample Taken Down' where id = $1`, [c.e[1]]); await db.query(`insert into horsegpt.suppressions (target_kind, value, reason) values ('rider_name', 'sample taken down', 'race test')`);
  await as_(B); same(await count(`select count(*) n from horsegpt.race_entries where card_id = $1`, [c.id]), 3, "that line is gone");
  const { cls } = await showWithField(P); await as_(B); const id = (await one(`select horsegpt.race_open_class($1) id`, [cls])).id, n = await count(`select count(*) n from horsegpt.race_entries where card_id = $1`, [id]);
  await asOwner(); await db.query(`delete from horsegpt.entries where id = (select show_entry_id from horsegpt.race_entries where card_id = $1 limit 1)`, [id]);
  same(await count(`select count(*) n from horsegpt.race_entries where card_id = $1 and show_entry_id is null and scratched`, [id]), 1, "scratched");
  await as_(B); same(await count(`select count(*) n from horsegpt.race_entries where card_id = $1`, [id]), n - 1, "and not shown");
});

await check("signed-out visitors get nothing", async () => {
  await as("anon");
  for (const t of ["race_scores", "race_players", "race_leagues", "race_votes", "race_confirms"]) await mustFail(`select * from horsegpt.${t}`, [], /permission denied/);
  for (const f of ["race_board(current_date, current_date)", "race_league_list(true)", "race_show_classes(null)", "race_followed(current_date)"]) await mustFail(`select * from horsegpt.${f}`, [], /permission denied/);
});

await finish();
