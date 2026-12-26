// Runs a rider added and challenges for points (20261225120400): who may mark, check and see them, and the Admin limits. Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_result_added.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { member } from "./harness/profiles_social-helpers.mjs";

const rows = async (sql, params) => (await db.query(sql, params)).rows;
const one = async (sql, params) => (await rows(sql, params))[0];
const same = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };
const SAY = "select horsegpt.app_run_say($1, $2)";
const checks = async (run) => { const c = await one("select said_right::int r, said_wrong::int w, mine, for_me from horsegpt.app_run_checks(array[$1::uuid])", [run]); return [c.r, c.w, c.mine, c.for_me]; };
const START = "select horsegpt.result_challenge_start($1, current_date + $2::int, current_date + $3::int) id";
const JOIN = "select horsegpt.result_challenge_join($1, 'horse', 'barrel', 'sample dash', 'SAMPLE DASH') id";
const setLimit = async (key, value) => { await asOwner(); await db.query("update horsegpt.system_settings set value = to_jsonb($2::int) where key = $1", [key, value]); };

const newcomer = async () => { await asOwner(); await as("authenticated", await member()); };

async function added(seen = "members") {
  const uid = await member();
  await as("authenticated", uid);
  const { id } = await one("insert into horsegpt.app_runs (horse_name, event_name, run_on, time_text, place, visibility) values ('SAMPLE DASH', 'Sample Show', '2026-01-02', '15.5', 2, $1) returning id", [seen]);
  return { uid, id };
}

await check("other members mark a shared run, the rider's own mark never counts, and a changed run starts over", async () => {
  const { uid, id } = await added();
  await mustFail(SAY, [id, "right"], /HG_NOT_FOUND/);
  await db.query("select horsegpt.result_vote_save(horsegpt.app_run_key(r), 'right') from horsegpt.app_runs r where r.id = $1", [id]);
  same(await checks(id), [0, 0, null, false], "the rider's own mark");
  await newcomer();
  await db.query(SAY, [id, "right"]);
  same(await checks(id), [1, 0, "right", false], "someone else's mark");
  await as("authenticated", uid);
  await db.query("update horsegpt.app_runs set place = 1 where id = $1", [id]);
  same(await checks(id), [0, 0, null, false], "after the place changed");
});

await check("a run only its rider sees can't be marked", async () => {
  const { id } = await added("private");
  await newcomer();
  await mustFail(SAY, [id, "right"], /HG_NOT_FOUND/);
});

await check("a run the show confirmed is unchecked again when its facts change, and stays checked when only its audience does", async () => {
  const { uid, id } = await added();
  await asOwner();
  const state = async () => { await asOwner(); return Object.values(await one("select verification, verified_at is null empty from horsegpt.app_runs where id = $1", [id])); };
  await db.query("update horsegpt.app_runs set verification = 'verified', verified_at = now() where id = $1", [id]);
  await as("authenticated", uid);
  await db.query("update horsegpt.app_runs set visibility = 'private' where id = $1", [id]);
  same(await state(), ["verified", false], "a new audience");
  await as("authenticated", uid);
  await db.query("update horsegpt.app_runs set money_cents = 99900 where id = $1", [id]);
  same(await state(), ["unverified", true], "new money");
});

await check("a run its rider moves to another horse, show, sport or points is unchecked again, and one whose horse was deleted is not", async () => {
  const { uid, id } = await added();
  const asRider = async (sql, params = [id]) => { await asOwner(); await as("authenticated", uid); await db.query(sql, params); };
  const confirm = async () => { await asOwner(); await db.query("update horsegpt.app_runs set verification = 'verified', verified_at = now() where id = $1", [id]); };
  const state = async () => { await asOwner(); return (await one("select verification v from horsegpt.app_runs where id = $1", [id])).v; };
  await asOwner();
  const horse = async () => (await one("insert into horsegpt.animals (owner_id, name) values ($1, 'SAMPLE DASH') returning id", [uid])).id;
  const [first, second] = [await horse(), await horse()];
  const { id: show } = await one("insert into horsegpt.events (owner_id, name, slug, starts_on, ends_on) values ($1, 'Sample Show', 'sample-' || gen_random_uuid(), '2026-01-02', '2026-01-02') returning id", [uid]);
  await asRider("update horsegpt.app_runs set animal_id = $2 where id = $1", [id, first]);
  for (const [set, value] of [["animal_id", second], ["event_id", show], ["discipline", "Poles"], ["points", 12]]) {
    await confirm();
    await asRider(`update horsegpt.app_runs set ${set} = $2 where id = $1`, [id, value]);
    same(await state(), "unverified", set);
  }
  await confirm();
  await db.query("delete from horsegpt.animals where id = $1", [second]);
  same([await state(), (await one("select animal_id from horsegpt.app_runs where id = $1", [id])).animal_id], ["verified", null], "its horse was deleted");
});

await check("a pick changes until the first day, then it is held, also for someone who left and comes back", async () => {
  const [a, b] = [await member(), await member()];
  const PICK = "select horsegpt.result_challenge_join($1, 'horse', 'barrel', $2, $2) id";
  const picks = async (id) => (await rows("select ref from horsegpt.result_challenge_entries where challenge_id = $1", [id])).map((r) => r.ref);
  const peek = (code) => one("select people::int, joined, held_ref from horsegpt.result_challenge_peek($1)", [code]);
  await as("authenticated", a);
  const { id } = await one(START, ["Barn", 1, 20]);
  const { code } = await one("select code from horsegpt.result_challenges where id = $1", [id]);
  await as("authenticated", b);
  await db.query(PICK, [code, "sample one"]);
  await db.query(PICK, [code, "sample two"]);
  same([await picks(id), await peek(code)], [["sample two"], { people: 1, joined: true, held_ref: null }], "before the start");
  await asOwner();
  await db.query("update horsegpt.result_challenges set starts_on = current_date - 1 where id = $1", [id]);
  await as("authenticated", b);
  await mustFail(PICK, [code, "sample one"], /HG_HELD/);
  await db.query(PICK, [code, "sample two"]);
  await db.query("select horsegpt.result_challenge_leave($1)", [id]);
  same([await rows("select 1 from horsegpt.result_challenges where id = $1", [id]), await peek(code)], [[], { people: 0, joined: false, held_ref: "sample two" }], "after leaving");
  await as("authenticated", a);
  same(await picks(id), [], "the others don't see who left");
  await as("authenticated", b);
  await mustFail(PICK, [code, "sample one"], /HG_HELD/);
  await db.query(PICK, [code, "sample two"]);
  same(await picks(id), ["sample two"], "back with the same pick");
});

await check("a challenge is seen by those in it, joined by its link, and ended by whoever started it", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  await as("authenticated", a);
  const { id } = await one(START, ["Barn", 0, 30]);
  const { code } = await one("select code from horsegpt.result_challenges where id = $1", [id]);
  await as("authenticated", b);
  same(await rows("select 1 from horsegpt.result_challenges where id = $1", [id]), [], "before joining");
  same((await one("select people::int, joined from horsegpt.result_challenge_peek($1)", [code])), { people: 0, joined: false }, "the link");
  same((await one(JOIN, [code])).id, id, "joined");
  await db.query(JOIN, [code]);
  same((await rows("select user_id from horsegpt.result_challenge_entries where challenge_id = $1", [id])).map((r) => r.user_id), [b], "once each");
  await mustFail("update horsegpt.result_challenge_entries set name = 'x'", [], /permission denied/);
  await mustFail("insert into horsegpt.result_challenges (owner_id, name, starts_on, ends_on, points_run, points_check, points_win) values ($1, 'x', '2026-01-01', '2026-01-02', 9, 9, 9)", [b], /permission denied/);
  await as("authenticated", c);
  same(await rows("select 1 from horsegpt.result_challenge_entries where challenge_id = $1", [id]), [], "a stranger");
  await db.query("select horsegpt.result_challenge_leave($1)", [id]);
  await as("authenticated", b);
  same((await rows("select 1 from horsegpt.result_challenges where id = $1", [id])).length, 1, "a stranger can't end it");
  await as("authenticated", a);
  await db.query("select horsegpt.result_challenge_leave($1)", [id]);
  await as("authenticated", b);
  same(await rows("select 1 from horsegpt.result_challenge_entries where challenge_id = $1", [id]), [], "ended for everyone");
  await as("anon", null);
  await mustFail("select 1 from horsegpt.result_challenges", [], /permission denied/);
  await mustFail("select * from horsegpt.result_challenge_peek($1)", [code], /permission denied/);
});

await check("the Admin limits and the dates hold, and a started challenge keeps its points", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  for (const [k, v] of [["challenges_max", 1], ["challenge_people_max", 2], ["challenge_days_max", 30], ["challenge_points_run", 7]]) await setLimit(k, v);
  await as("authenticated", a);
  await mustFail(START, ["Long", 0, 30], /HG_BAD_DATES/);
  await mustFail(START, ["Back", 5, 1], /HG_BAD_DATES/);
  const { id } = await one(START, ["Barn", 0, 29]);
  await mustFail(START, ["Second", 0, 2], /HG_RATE_LIMIT/);
  const { code } = await one("select code from horsegpt.result_challenges where id = $1", [id]);
  await setLimit("challenge_points_run", 1);
  for (const u of [a, b]) { await as("authenticated", u); await db.query(JOIN, [code]); }
  same(await one("select points_run from horsegpt.result_challenges where id = $1", [id]), { points_run: 7 }, "its points");
  await as("authenticated", c);
  await mustFail(JOIN, [code], /HG_FULL/);
  await asOwner();
  await db.query("update horsegpt.result_challenges set starts_on = current_date - 9, ends_on = current_date - 1 where id = $1", [id]);
  await as("authenticated", b);
  await mustFail(JOIN, [code], /HG_NOT_FOUND/);
});
await finish();
