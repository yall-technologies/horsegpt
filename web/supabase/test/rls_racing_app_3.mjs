// Race picks, who sees what: "Only me" on every board, lines, picks, and tied places.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_racing_app_3.mjs   (each check is rolled back)
import { check, db, asOwner, finish } from "./harness/rls-harness.mjs";
import { admin, block, one, rows, count, member, postResults, showWithField } from "./harness/wave5_groups-helpers.mjs";
import { as_, board, pick, race, results, run, same } from "./harness/racing-helpers.mjs";

const test = async () => { const t = await member(); await asOwner(); await db.query(`update horsegpt.accounts set is_test = true where user_id = $1`, [t]); return t; };
const shows = async (who, v) => { await as_(who); await db.query(`insert into horsegpt.race_players (shows) values ($1) on conflict (user_id) do update set shows = excluded.shows`, [v]); };
const follow = (a, b) => db.query(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'member', $2)`, [a, b]);

await check("\"Only me\" and \"Friends\" hold on every board and list that names a player, and the player still sees their own line", async () => {
  const P = await member(), A = await member(), B = await member(), F = await member(), { ev, cls } = await showWithField(P);
  await as_(A); await db.query(`select horsegpt.fantasy_pick($1, 'Sample Spin Doctor', 'Sample Rider A')`, [ev]);
  await postResults(P, ev, cls);
  await asOwner(); await db.query(`insert into horsegpt.fan_scores (user_id, result_id, class_id, score) select $1, id, class_id, score from horsegpt.results where class_id = $2 and score is not null`, [A, cls]);
  await follow(A, F); await follow(F, A);
  const c = await race(B); await as_(A); await pick(c.id, c.e[0]);
  await run(c.id); await results(B, c.id, { [c.e[0]]: 1 });
  const seen = async (who) => { await as_(who); return [
    await count(`select count(*) n from horsegpt.fantasy_leaderboard($1)`, [ev]), await count(`select count(*) n from horsegpt.fan_judge_board($1)`, [ev]),
    (await board()).filter((r) => r.user_id === A).length, await count(`select count(*) n from horsegpt.race_card_picks($1) where user_id = $2`, [c.id, A]),
    await count(`select count(*) n from horsegpt.race_picks where user_id = $1`, [A]) ]; };
  const ALL = [1, 1, 1, 1, 1], NONE = [0, 0, 0, 0, 0];
  same(await seen(B), ALL, "members: another member sees the stable, the judge board, the race board, the pick list and the pick");
  await shows(A, "friends");
  same([await seen(B), await seen(F), await seen(A)], [NONE, ALL, ALL], "friends: a stranger, a friend, the player");
  await shows(A, "only_me");
  same([await seen(B), await seen(F), await seen(A)], [NONE, NONE, ALL], "only me: a stranger, a friend, the player");
  await shows(A, "members"); await asOwner(); await block(B, A);
  same((await seen(B)).slice(0, 3), [0, 0, 0], "a blocked player is still left out");
});

await check("each line reaches the members it is meant for", async () => {
  const told = async (made, reader) => {
    const T = await test(), R = await member(), F = await reader(), { cls } = await showWithField(made === "show" ? T : R);
    await asOwner();
    const en = await one(`select id from horsegpt.entries where class_id = $1 and horse_name = 'Sample Gold Chip'`, [cls]);
    const p = await one(`insert into horsegpt.profiles (kind, slug, name, owner_id, visibility) values ('rider', 'sample-' || substr(gen_random_uuid()::text, 1, 8), 'Sample Rider C', $1, 'members') returning id`, [made === "rider" ? T : R]);
    const a = await one(`insert into horsegpt.animals (owner_id, name, visibility) values ($1, 'Sample Gold Chip', 'members') returning id`, [made === "horse" ? T : R]);
    await db.query(`update horsegpt.entries set rider_profile_id = $1, animal_id = $2 where id = $3`, [p.id, a.id, en.id]);
    await db.query(`insert into horsegpt.result_follows (user_id, kind, src, ref, name) values ($1, 'horse', 'any', 'x', 'SAMPLE GOLD CHIP')`, [F]);
    await as_(await test()); await db.query(`select horsegpt.race_open_class($1)`, [cls]);
    await asOwner(); const n = await count(`select count(*) n from horsegpt.notifications where kind = 'race_entered' and user_id = $1`, [F]);
    await db.query(`delete from horsegpt.result_follows where user_id = $1`, [F]);
    return n;
  };
  const by = async (reader) => { const out = []; for (const made of ["none", "show", "rider", "horse"]) out.push(await told(made, reader)); return out; };
  same(await by(member), [1, 0, 0, 0], "a member: real show, then a test account's show, rider and horse");
  same(await by(test), [1, 1, 1, 1], "a test account");
  same(await by(admin), [1, 1, 1, 1], "an admin");
});

await check("test accounts' picks stay out of a member's shares, counts and boards; a test account still sees its own", async () => {
  const A = await member(), T = await test(), B = await member(), c = await race(A);
  await as_(T); await pick(c.id, c.e[1]); await as_(B); await pick(c.id, c.e[0]);
  const total = async (who) => { await as_(who); return (await one(`select total from horsegpt.race_pick_shares($1) where entry_id is null`, [c.id])).total; };
  same([await total(B), await total(T)], [1, 2], "picked so far, for a member and for the test account");
  await run(c.id); await results(A, c.id, { [c.e[0]]: 1, [c.e[1]]: 2 });
  await as_(B);
  same((await rows(`select picks, total from horsegpt.race_pick_shares($1) where entry_id is not null`, [c.id])), [{ picks: 1, total: 1 }], "shares after the race");
  same((await board()).map((r) => r.user_id), [B], "the board a member reads");
  await as_(T); same((await board()).map((r) => r.user_id).sort(), [B, T].sort(), "the board the test account reads");
});

await check("tied players share a place, and the next place skips past them", async () => {
  const A = await member(), P = []; for (let i = 0; i < 4; i++) P.push(await member());
  const c = await race(A);
  for (const [i, h] of [0, 0, 1, 2].entries()) { await as_(P[i]); await pick(c.id, c.e[h], h === 1 ? { place: c.e[1] } : {}); }
  await run(c.id); await results(A, c.id, { [c.e[0]]: 1, [c.e[1]]: 2 });
  await as_(A); const b = await board();
  same(P.map((u) => { const r = b.find((x) => x.user_id === u); return [r.place, r.points]; }), [[1, 5], [1, 5], [3, 3], [4, 0]], "place and points");
});

await check("a real show's class first opened by a test account: members see it, pick in it and are on its board", async () => {
  const P = await member(), T = await test(), B = await member(), { ev, cls } = await showWithField(P);
  await as_(T); const id = (await one(`select horsegpt.race_open_class($1) id`, [cls])).id;
  await as_(B); same((await one(`select horsegpt.race_open_class($1) id`, [cls])).id, id, "the same race");
  await pick(id, (await one(`select id from horsegpt.race_entries where card_id = $1 and horse_name = 'Sample Spin Doctor'`, [id])).id);
  await postResults(P, ev, cls); await asOwner(); await db.query(`update horsegpt.classes set status = 'final' where id = $1`, [cls]);
  const other = await member(); await as_(other);
  same((await board("current_date - 30, current_date + 30")).map((r) => r.user_id), [B], "on the board another member reads");
});
await finish();
