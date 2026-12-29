// The Racing app, second part: who a notice may name, seats that keep a league's finished weeks the same for everybody, names taken down, days, and the download.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_racing_app_2.mjs   (each check is rolled back)
import { readdirSync, readFileSync } from "node:fs";
import { check, mustFail, db, asOwner, finish } from "./harness/rls-harness.mjs";
import { assert, one, rows, count, member, joinActive, block, showWithField } from "./harness/wave5_groups-helpers.mjs";
import { as_, DAY, pick, race, results, run, same } from "./harness/racing-helpers.mjs";

await check("entered notices: nobody is told about a name taken down, a private rider or horse, or across a block; an open one is told", async () => {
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
  same(await told(async ({ P, en }) => { const a = await one(`insert into horsegpt.animals (owner_id, name, visibility) values ($1, 'Sample Slide Away', 'private') returning id`, [P]);
    await db.query(`update horsegpt.entries set animal_id = $1 where id = $2`, [a.id, en.id]); }), [0, 0], "private horse");
  same(await told(async ({ P, F, en }) => { await db.query(`update horsegpt.entries set rider_profile_id = $1 where id = $2`, [await profile(P, "members"), en.id]); await block(F, P); }), [0, 0], "blocked");
});

await check("league seats: everyone reads the same people and points; a blocked, gone or deleted member keeps their points with no name; coming back is a new seat", async () => {
  const [A, B, C, D] = [await member(), await member(), await member(), await member()], X = await member();
  await as_(A); const l = await one(`select * from horsegpt.race_league_start('Sample Pairs', 'league', 'x', true, 'head_to_head', ${DAY} - 1, ${DAY} + 30, 1)`);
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
  const A = await member(), B = await member(), P = await member(), c = await race(A, { starts: "null", day: `${DAY} + 1` });
  await as_(A); await mustFail(`select horsegpt.race_card_results('${c.id}', '{"${c.e[0]}": 1}')`, [], /HG_NOT_RUN/);
  await asOwner(); await db.query(`update horsegpt.race_entries set jockey = 'Sample Taken Down' where id = $1`, [c.e[1]]); await db.query(`insert into horsegpt.suppressions (target_kind, value, reason) values ('rider_name', 'sample taken down', 'race test')`);
  await as_(B); same(await count(`select count(*) n from horsegpt.race_entries where card_id = $1`, [c.id]), 3, "that line is gone");
  const { cls } = await showWithField(P); await as_(B); const id = (await one(`select horsegpt.race_open_class($1) id`, [cls])).id, n = await count(`select count(*) n from horsegpt.race_entries where card_id = $1`, [id]);
  await asOwner(); await db.query(`delete from horsegpt.entries where id = (select show_entry_id from horsegpt.race_entries where card_id = $1 limit 1)`, [id]);
  same(await count(`select count(*) n from horsegpt.race_entries where card_id = $1 and show_entry_id is null and scratched`, [id]), 1, "scratched");
  await as_(B); same(await count(`select count(*) n from horsegpt.race_entries where card_id = $1`, [id]), n - 1, "and not shown");
});

// These two places are 25 hours apart, so whatever the time is, it is never the same day in both. The check reads the same at any hour.
await check("days are the race's and the league's own, never the server's: results, a seat, the last day to join; a made-up time zone becomes Central", async () => {
  const EARLY = "Pacific/Kiritimati", LATE = "Pacific/Pago_Pago", day = (tz) => `horsegpt.race_today('${tz}')`, A = await member(), B = await member();
  await as_(A);
  const add = async (no, tz) => { const c = await one(`insert into horsegpt.race_cards (track, race_date, race_no, tz) values ('Sample Far Track', ${day(EARLY)}, $1, $2) returning id, tz`, [no, tz]);
    return { ...c, e: (await one(`insert into horsegpt.race_entries (card_id, program_no, horse_name) values ($1, '1', 'Sample Dancer') returning id`, [c.id])).id }; };
  const [here, there, odd] = [await add(1, EARLY), await add(2, LATE), await add(3, "Sample/Nowhere")];
  same(odd.tz, "America/Chicago", "made-up zone");
  const kept = (await rows(`select name from pg_timezone_names where horsegpt.race_tz(name) = name`)).map((r) => r.name);
  assert(kept.length > 300, `only ${kept.length} zones kept`); for (const tz of kept) new Intl.DateTimeFormat("en-US", { timeZone: tz });
  for (const tz of ["Factory", "posixrules", "localtime", "posix/America/Chicago", "right/America/Chicago"]) same((await one(`select horsegpt.race_tz($1) tz`, [tz])).tz, "America/Chicago", tz);
  await mustFail(`select horsegpt.race_card_results('${there.id}', '{"${there.e}": 1}')`, [], /HG_NOT_RUN/);
  await mustFail(`update horsegpt.race_cards set tz = '${EARLY}' where id = '${there.id}'`, [], /HG_RACE_FIXED/);
  await results(A, here.id, { [here.e]: 1 });
  const league = async (tz) => { await as_(A); const { id } = await one(`select * from horsegpt.race_league_start('Sample Far League', 'league', 'x', true, 'points', ${day(LATE)}, ${day(LATE)}, 1, p_tz => '${tz}')`);
    await asOwner(); await joinActive((await one(`select group_id from horsegpt.race_leagues where id = $1`, [id])).group_id, B); return id; };
  const [over, on] = [await league(EARLY), await league(LATE)];
  for (const [id, tz] of [[over, EARLY], [on, LATE]]) same(await count(`select count(*) n from horsegpt.race_league_seats where league_id = $1 and joined_on = ${day(tz)}`, [id]), 2, `seats from today in ${tz}`);
  await db.query(`delete from horsegpt.group_members where user_id = $1`, [B]);
  for (const [id, tz] of [[over, EARLY], [on, LATE]]) same(await count(`select count(*) n from horsegpt.race_league_seats where league_id = $1 and left_on = ${day(tz)}`, [id]), 1, `left today in ${tz}`);
  await as_(await member()); same((await rows(`select id, tz from horsegpt.race_league_list(false)`)), [{ id: on, tz: LATE }], "its last day isn't over until it is over there");
});

await check("download my data: every table of this app is in it, with my own game only; a horse taken down has no name", async () => {
  const { prosrc } = await one(`select prosrc from pg_proc where oid = 'horsegpt.racing_my_data()'::regprocedure`), dir = new URL("../migrations/", import.meta.url);
  const tables = readdirSync(dir).filter((f) => /_horsegpt_race_/.test(f)).flatMap((f) => [...readFileSync(new URL(f, dir), "utf8").matchAll(/create table (?:if not exists )?horsegpt\.(\w+)/g)].map((m) => m[1]));
  assert(tables.length >= 6, `only ${tables.length} tables looked at`);
  same([...tables, "race_cards", "race_entries", "race_picks", "fan_scores", "fantasy_picks"].filter((t) => !new RegExp(`\\b${t}\\b`).test(prosrc)), [], "not in the download");
  const A = await member(), B = await member(), X = await member(), c = await race(A);
  await as_(A); const l = await one(`select * from horsegpt.race_league_start('Sample Pairs', 'league', 'x', true, 'points', ${DAY}, ${DAY} + 7, 1)`);
  await asOwner(); await joinActive((await one(`select group_id from horsegpt.race_leagues where id = $1`, [l.id])).group_id, B);
  await as_(B); await pick(c.id, c.e[0], { place: c.e[1], note: "Sample note of B" }); await db.query(`insert into horsegpt.race_players (shows) values ('only_me')`);
  await as_(A); await pick(c.id, c.e[2], { note: "Sample note of A" });
  await run(c.id); await results(A, c.id, { [c.e[0]]: 1 }); await as_(B); await db.query(`select horsegpt.race_confirm($1, true)`, [c.id]); await db.query(`select horsegpt.race_vote($1)`, [c.id]);
  await asOwner(); await db.query(`insert into horsegpt.suppressions (target_kind, value, reason) values ('horse_name', 'sample comet', 'race test')`);
  const mine = async (u) => { await as_(u); return (await one(`select horsegpt.my_data_export() x`)).x; };
  const KEYS = ["race_game_settings", "race_picks", "race_points", "race_results_confirmed", "race_votes", "races_added", "race_leagues_started", "race_league_seats"];
  const sizes = (x) => KEYS.map((k) => x[k].length), [a, b, x] = [await mine(A), await mine(B), await mine(X)];
  same(sizes(a), [0, 1, 1, 0, 0, 1, 1, 1], "who runs it"); same(sizes(b), [1, 1, 1, 1, 1, 0, 0, 1], "who plays"); same(sizes(x), [0, 0, 0, 0, 0, 0, 0, 0], "a stranger");
  same(b.race_picks[0].horses, { [c.e[0]]: "Sample Dancer" }, "horses"); same([a.races_added[0].horses.length, a.race_leagues_started[0].name, b.race_league_seats[0].name], [4, "Sample Pairs", "Sample Pairs"], "names");
  same(a.races_added[0].horses.map((h) => h.horse_name ?? null), ["Sample Dancer", null, "Sample Dust", "Sample Moon"], "a name taken down is out of the races I added too");
  for (const [who, other, text] of [[a, B, "note of B"], [b, A, "note of A"]]) assert(!JSON.stringify(KEYS.map((k) => who[k])).includes(other) && !JSON.stringify(who).includes(text), "another member is in it");
});

await finish();
