// Race picks: a race follows its show everywhere, and a closed race stays as it was.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_racing_app_4.mjs   (each check is rolled back)
import { check, db, asOwner, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, count, member, one, postResults, showWithField } from "./harness/wave5_groups-helpers.mjs";
import { as_, board, pick, race, same } from "./harness/racing-helpers.mjs";

/** A change to the show itself, without the show office's own rules on who may publish. */
const quietly = async (sql, params) => { await asOwner(); await db.query(`set local session_replication_role = replica`); await db.query(sql, params); await db.query(`set local session_replication_role = origin`); };

await check("a class or show that is hidden takes its race, horses, picks and points along, and they come back with it", async () => {
  const P = await member(), A = await member(), B = await member(), { ev, cls } = await showWithField(P);
  await as_(A); const id = (await one(`select horsegpt.race_open_class($1) id`, [cls])).id;
  await pick(id, (await one(`select id from horsegpt.race_entries where card_id = $1 and horse_name = 'Sample Spin Doctor'`, [id])).id);
  await postResults(P, ev, cls); await asOwner(); await db.query(`update horsegpt.classes set status = 'final' where id = $1`, [cls]);
  const seen = async () => { await as_(B); return [
    await count(`select count(*) n from horsegpt.race_cards where id = $1`, [id]) > 0, await count(`select count(*) n from horsegpt.race_entries where card_id = $1`, [id]) > 0,
    await count(`select count(*) n from horsegpt.race_picks where card_id = $1`, [id]) > 0, await count(`select count(*) n from horsegpt.race_card_picks($1)`, [id]) > 0,
    (await board("current_date - 30, current_date + 30")).length > 0 ]; };
  const ALL = [true, true, true, true, true], NONE = [false, false, false, false, false];
  same(await seen(), ALL, "the show is up");
  for (const [what, hide, back] of [
    ["the class is hidden", `update horsegpt.classes set show_on_horsegpt = false where id = $1`, `update horsegpt.classes set show_on_horsegpt = true where id = $1`],
    ["the show is a draft again", `update horsegpt.events set status = 'draft' where id = (select event_id from horsegpt.classes where id = $1)`, `update horsegpt.events set status = 'published' where id = (select event_id from horsegpt.classes where id = $1)`],
    ["the show is taken down", `insert into horsegpt.suppressions (target_kind, value) select 'event', event_id::text from horsegpt.classes where id = $1`, `delete from horsegpt.suppressions where target_kind = 'event' and value = (select event_id::text from horsegpt.classes where id = $1)`],
  ]) {
    await quietly(hide, [cls]); same(await seen(), NONE, what);
    await quietly(back, [cls]); same(await seen(), ALL, `${what}, then back`);
  }
  await asOwner(); await db.query(`update horsegpt.classes set show_on_horsegpt = false where id = $1`, [cls]);
  await as_(A); same(await count(`select count(*) n from horsegpt.race_picks where card_id = $1`, [id]), 1, "my own pick stays mine");
});

await check("whether a horse was picked is answered only to who added the race and to an admin", async () => {
  const A = await member(), B = await member(), S = await admin(), c = await race(A);
  await as_(B); await pick(c.id, c.e[1]);
  const asked = async (who) => { await as_(who); return [(await one(`select horsegpt.race_line_picked($1) x`, [c.e[0]])).x, (await one(`select horsegpt.race_line_picked($1) x`, [c.e[1]])).x]; };
  same([await asked(B), await asked(await member())], [[null, null], [null, null]], "another member");
  same([await asked(A), await asked(S)], [[false, true], [false, true]], "who added it, and an admin");
  await as_(A); await mustFail(`delete from horsegpt.race_entries where id = '${c.e[1]}'`, [], /HG_HAS_PICKS/);
  await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = false where key = 'app_racing_fan'`);
  same([await asked(A), await asked(S)], [[null, null], [null, null]], "switched off");
});

await check("a race that has closed keeps its day; an open one can still move, and an admin can put a wrong day right", async () => {
  const A = await member(), S = await admin(); await as_(A);
  const id = (await one(`insert into horsegpt.race_cards (track, race_date, race_no, surface, created_by) values ('Sample Downs', current_date + 1, 1, 'dirt', $1) returning id`, [A])).id;
  const day = (n) => db.query(`update horsegpt.race_cards set race_date = current_date + ${n} where id = $1`, [id]);
  await day(2);
  await asOwner(); await day(-3);
  await as_(A); same((await one(`select horsegpt.race_closed($1) x`, [id])).x, true, "closed");
  await mustFail(`update horsegpt.race_cards set race_date = current_date + 1 where id = '${id}'`, [], /HG_LOCKED/);
  await as_(S); await day(1);
  same((await one(`select horsegpt.race_closed($1) x`, [id])).x, false, "an admin moved it");
});
await finish();
