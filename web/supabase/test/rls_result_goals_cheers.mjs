// Goals, cheers and follow choices (20261225120600): a member reads only their own, counts carry no names, and the Admin limits hold. Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_result_goals_cheers.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { member } from "./harness/profiles_social-helpers.mjs";

const [RUN, OTHER, THIRD] = ["a", "b", "c"].map((c) => c.repeat(64));
const GOAL = "select horsegpt.result_goal_save($1, $2, $3, $4)";
const CHEER = "select horsegpt.result_cheer_save($1, $2)";
const CHOOSE = "select horsegpt.result_follow_choose($1, $2, $3, $4)";
const TELL = "select horsegpt.svc_result_follow_tell_some('horse', 'barrel', 'sample', $1, $2, $3, '/results') as n";
const same = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };
const enter = async (uid) => { await asOwner(); await as("authenticated", uid); };
const goals = async (uid) => { await enter(uid); return (await db.query("select kind, target from horsegpt.result_goals order by kind")).rows.map((r) => [r.kind, r.target]); };
const setTo = async (key, n) => { await asOwner(); await db.query("update horsegpt.system_settings set value = to_jsonb($2::int) where key = $1", [key, n]); };
const follow = async (uid) => {
  await asOwner();
  return (await db.query("insert into horsegpt.result_follows (user_id, kind, src, ref, name, alerts) values ($1, 'horse', 'barrel', 'sample', 'Sample Horse', true) returning id", [uid])).rows[0].id;
};
const choices = async (id) => { await asOwner(); const { rows: [r] } = await db.query("select tell, quiet, pinned from horsegpt.result_follows where id = $1", [id]); return [r.tell, r.quiet, r.pinned]; };

await check("a goal is saved once per season and kind, changed in place, taken away, and read only by its member", async () => {
  const [a, b] = [await member(), await member()];
  await enter(a);
  await db.query(GOAL, [2024, "rodeo", "runs", 20]);
  await db.query(GOAL, [2024, "rodeo", "runs", 30]);
  await db.query(GOAL, [2024, "rodeo", "money", 5000]);
  same([await goals(a), await goals(b)], [[["money", 5000], ["runs", 30]], []], "goals");
  await enter(b);
  await db.query(GOAL, [2024, "rodeo", "runs", null]);
  same(await goals(a), [["money", 5000], ["runs", 30]], "somebody else took it away");
  await db.query(GOAL, [2024, "rodeo", "runs", null]);
  same(await goals(a), [["money", 5000]], "taken away");
});

await check("goals keep to the Admin limit, a saved one can still change, and only known kinds and sizes are taken", async () => {
  const a = await member();
  await setTo("results_goals_max", 1);
  await enter(a);
  await db.query(GOAL, [2024, "rodeo", "runs", 20]);
  await mustFail(GOAL, [2024, "rodeo", "wins", 2], /HG_RATE_LIMIT/);
  await db.query(GOAL, [2024, "rodeo", "runs", 21]);
  await db.query(GOAL, [2025, "rodeo", "wins", 2]);
  await mustFail(GOAL, [2023, "rodeo", "luck", 2], /check constraint/);
  await mustFail(GOAL, [2023, "rodeo", "wins", 0], /check constraint/);
  await mustFail("insert into horsegpt.result_goals (season, counted_by, kind, target) values (2020, 'rodeo', 'runs', 1)", [], /permission denied/);
});

await check("a cheer counts once, others see the number and never who, and the daily limit holds", async () => {
  const [a, b] = [await member(), await member()];
  await enter(a);
  await db.query(CHEER, [RUN, true]);
  await db.query(CHEER, [RUN, true]);
  await enter(b);
  same((await db.query("select * from horsegpt.result_cheer_counts($1)", [[RUN, OTHER]])).rows, [{ run_key: RUN, cheers: "1", mine: false }], "what others see");
  same((await db.query("select 1 from horsegpt.result_cheers")).rowCount, 0, "rows others read");
  await db.query(CHEER, [RUN, false]);
  await enter(a);
  same((await db.query("select * from horsegpt.result_cheer_counts($1)", [[RUN]])).rows, [{ run_key: RUN, cheers: "1", mine: true }], "still mine");
  await setTo("results_cheers_per_day", 1);
  await enter(a);
  await mustFail(CHEER, [OTHER, true], /HG_RATE_LIMIT/);
  await mustFail("insert into horsegpt.result_cheers (run_key) values ($1)", [THIRD], /permission denied/);
});

await check("only the follower changes a follow's choices, and a choice left out stays", async () => {
  const [a, b] = [await member(), await member()];
  const id = await follow(a);
  same(await choices(id), ["all", false, false], "at the start");
  await enter(b);
  await db.query(CHOOSE, [id, "won", true, true]);
  same(await choices(id), ["all", false, false], "changed by somebody else");
  await enter(a);
  await db.query(CHOOSE, [id, "paid", true, null]);
  await db.query(CHOOSE, [id, null, null, true]);
  same(await choices(id), ["paid", true, true], "after two changes");
  await enter(a);
  await mustFail(CHOOSE, [id, "never", null, null], /check constraint/);
});

await check("the timed job tells only followers with that choice, once, and members can't run it", async () => {
  const [a, b] = [await member(), await member()];
  const [mine] = [await follow(a), await follow(b)];
  await enter(a);
  await db.query(CHOOSE, [mine, "won", null, null]);
  await mustFail(TELL, ["won", ["k1"], ["k1"]], /permission denied/);
  await asOwner();
  await as("service_role", a);
  const tell = async (...args) => (await db.query(TELL, args)).rows[0].n;
  same([await tell("won", [], ["k1"]), await tell("won", ["k2"], ["k1", "k2"]), await tell("won", ["k2"], ["k1", "k2"])], [0, 1, 0], "told");
  await asOwner();
  same((await db.query("select user_id = $1 as mine, told_keys from horsegpt.result_follows where src = 'barrel' and ref = 'sample' order by 1", [a])).rows.map((r) => [r.mine, r.told_keys]),
    [[false, []], [true, ["k1", "k2"]]], "what each has been told");
});

await check("a visitor without an account gets nothing", async () => {
  await asOwner();
  await as("anon", null);
  for (const [q, args] of [[GOAL, [2024, "rodeo", "runs", 1]], [CHEER, [RUN, true]], ["select * from horsegpt.result_cheer_counts($1)", [[RUN]]], ["select 1 from horsegpt.result_goals", []]]) await mustFail(q, args, /permission denied/);
});

await finish();
