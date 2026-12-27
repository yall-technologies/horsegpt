// Racing beside the apps before it: its notices beside the site's emails, a show that changes a horse, two copies of a horse, and one download for all.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_racing_joined.mjs   (each check is rolled back)
import { check, mustFail, db, asOwner, finish } from "./harness/rls-harness.mjs";
import { one, rows, member, showWithField } from "./harness/wave5_groups-helpers.mjs";
import { as_, pick, race, results, run, same } from "./harness/racing-helpers.mjs";

const horse = async (who, name) => { await as_(who); return (await one(`insert into horsegpt.animals (name, visibility) values ($1, 'members') returning id`, [name])).id; };

await check("race notices stay in the app: none waits to be emailed, even for a member who asked for results by email", async () => {
  const A = await member(), B = await member(), c = await race(A);
  await asOwner(); await db.query(`insert into horsegpt.notification_prefs (user_id, category, in_app, email) values ($1, 'results_alerts', true, true)`, [B]);
  await db.query(`select horsegpt.notify($1, 'results_alerts', 'result_follow', 'Sample Dancer: 1 new thing')`, [B]);
  await as_(B); await pick(c.id, c.e[0]);
  await run(c.id); await results(A, c.id, { [c.e[0]]: 1 });
  await asOwner();
  same(await rows(`select kind, email_state from horsegpt.notifications where user_id = $1 order by kind`, [B]),
    [{ kind: "race_scored", email_state: "none" }, { kind: "result_follow", email_state: "pending" }], "only the followed result is emailed");
});

await check("a copy of a horse named in a race stays as it is", async () => {
  const A = await member(), kept = await horse(A, "Sample Dusty Echo"), copy = await horse(A, "Sample Dusty Echo"), c = await race(A);
  await asOwner(); await db.query(`update horsegpt.race_entries set animal_id = $2 where id = $1`, [c.e[0], copy]);
  await as_(A); await mustFail(`select horsegpt.horse_merge('${kept}', '${copy}')`, [], /HG_BUSY: race_entries/);
});

await check("one download holds the member's races beside the other apps' lists; Racing's part can't be asked for by itself", async () => {
  const A = await member(), c = await race(A); await pick(c.id, c.e[1]);
  const x = (await one(`select horsegpt.my_data_export() x`)).x;
  same([x.race_picks.length, x.races_added.length], [1, 1], "Racing's");
  await mustFail(`select horsegpt.racing_my_data()`, [], /permission denied/);
});

await finish();
