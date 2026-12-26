// What members add around published results (20261225120100): each member's own rows, counts without names, the Admin limits,
// and a question of the day nobody can look up. Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_result_members.mjs
import { randomUUID } from "node:crypto";
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { member } from "./harness/profiles_social-helpers.mjs";

const rows = async (sql, params) => (await db.query(sql, params)).rows;
const one = async (sql, params) => (await rows(sql, params))[0];
const same = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };
const RUN = "a".repeat(64);
const OTHER = "b".repeat(64);
const MARK = "select horsegpt.result_mark_save($1, 'Sample run', '2026-01-02', $2, $3, $4)";
const VOTE = "select horsegpt.result_vote_save($1, $2)";
const FAVORITE = "select horsegpt.result_favorite_save('barrel:sample', $1)";
const FOLLOW = "select horsegpt.result_follow_save('horse', 'barrel', $1, 'Sample Horse', $2)";
const MINE = ["result_marks", "result_votes", "result_favorites", "result_follows", "result_guesses"];
const SERVER_ONLY = ["result_questions", "standing_days"];
const setLimit = async (key, value) => { await asOwner(); await db.query("update horsegpt.system_settings set value = to_jsonb($2::int) where key = $1", [key, value]); };

/** A member with one row in each of their own tables. */
async function busy() {
  const uid = await member();
  await db.query("insert into horsegpt.result_guesses (user_id, asked_on, choice, was_right) values ($1, '2026-01-02', 1, true)", [uid]);
  await as("authenticated", uid);
  await db.query(MARK, [RUN, null, 6000, "Deep ground"]);
  await db.query(VOTE, [RUN, "right"]);
  await db.query(FAVORITE, [RUN]);
  await db.query(FOLLOW, ["sample horse", [RUN]]);
  await asOwner();
  return uid;
}

await check("a member reads their own rows and nobody else's", async () => {
  const [a, b] = [await busy(), await member()];
  await as("authenticated", b);
  for (const t of MINE) same(await rows(`select 1 from horsegpt.${t}`), [], `${t} as someone else`);
  await as("authenticated", a);
  for (const t of MINE) same((await rows(`select user_id from horsegpt.${t}`)).map((r) => r.user_id), [a], `${t} as the owner`);
});

await check("nobody writes a table straight, and signed-out people read nothing", async () => {
  const uid = await busy();
  await as("authenticated", uid);
  for (const t of [...MINE, ...SERVER_ONLY]) await mustFail(`delete from horsegpt.${t}`, [], /permission denied/);
  await mustFail("insert into horsegpt.result_guesses (asked_on, choice, was_right) values ('2026-01-03', 1, true)", [], /permission denied/);
  await as("anon", null);
  for (const t of [...MINE, ...SERVER_ONLY]) await mustFail(`select 1 from horsegpt.${t}`, [], /permission denied/);
  await mustFail(VOTE, [RUN, "right"], /permission denied/);
});

await check("the answer to the question of the day stays on the server, and the first answer counts", async () => {
  const uid = await member();
  await db.query("insert into horsegpt.result_questions (asked_on, question, answer) values ('2026-01-02', '{}', 2) on conflict (asked_on) do update set answer = 2");
  await as("authenticated", uid);
  for (const t of SERVER_ONLY) await mustFail(`select 1 from horsegpt.${t}`, [], /permission denied/);
  await mustFail("select horsegpt.svc_result_guess($1, '2026-01-02', 2)", [uid], /permission denied/);
  await as("service_role", null);
  same((await one("select horsegpt.svc_result_guess($1, '2026-01-02', 1) r", [uid])).r, false, "a wrong answer");
  same((await one("select horsegpt.svc_result_guess($1, '2026-01-02', 2) r", [uid])).r, false, "a second try");
  await mustFail("select horsegpt.svc_result_guess($1, '1999-01-01', 2)", [uid], /HG_NOT_FOUND/);
});

await check("counts say how many and never who, one vote each", async () => {
  const [a, b] = [await busy(), await member()];
  await as("authenticated", b);
  await db.query(VOTE, [RUN, "right"]);
  await db.query(VOTE, [RUN, "wrong"]);
  same(await rows("select * from horsegpt.result_vote_counts($1)", [[RUN, OTHER]]), [{ run_key: RUN, said_right: "1", said_wrong: "1", mine: "wrong" }], "votes");
  same(await rows("select * from horsegpt.result_favorite_counts('barrel:sample')"), [{ run_key: RUN, votes: "1", mine: false }], "favorites");
  await db.query(VOTE, [RUN, null]);
  await as("authenticated", a);
  same((await one("select said_wrong from horsegpt.result_vote_counts($1)", [[RUN]])).said_wrong, "0", "after taking it back");
});

await check("a run can't be tied to somebody else's horse", async () => {
  const [a, b] = [await member(), await member()];
  const horse = randomUUID();
  await db.query("insert into horsegpt.animals (id, owner_id, name) values ($1, $2, 'Sample Horse')", [horse, a]);
  await as("authenticated", b);
  await mustFail(MARK, [RUN, horse, null, null], /HG_NOT_YOURS/);
  await as("authenticated", a);
  await db.query(MARK, [RUN, horse, null, null]);
  await db.query(MARK, [RUN, null, null, " "]);
  same(await rows("select 1 from horsegpt.result_marks"), [], "an emptied note is gone");
});

await check("the Admin limits hold", async () => {
  const uid = await member();
  for (const k of ["result_votes_per_day", "result_marks_per_day", "result_follows_max"]) await setLimit(k, 1);
  await as("authenticated", uid);
  await db.query(VOTE, [RUN, "right"]);
  await mustFail(VOTE, [OTHER, "right"], /HG_RATE_LIMIT/);
  await db.query(MARK, [RUN, null, 100, null]);
  await db.query(MARK, [RUN, null, 200, null]);
  await mustFail(MARK, [OTHER, null, 100, null], /HG_RATE_LIMIT/);
  await db.query(FOLLOW, ["one", []]);
  await mustFail(FOLLOW, ["two", []], /HG_RATE_LIMIT/);
});

await check("a new run tells each follower once, and only those with alerts on", async () => {
  const [a, b] = [await busy(), await busy()];
  await as("authenticated", b);
  await db.query("select horsegpt.result_follow_update(id, null, false) from horsegpt.result_follows");
  await as("authenticated", a);
  await mustFail("select horsegpt.svc_result_follow_tell('horse', 'barrel', 'sample horse', $1, '/results')", [[RUN]], /permission denied/);
  await as("service_role", null);
  const tell = async (keys) => (await one("select horsegpt.svc_result_follow_tell('horse', 'barrel', 'sample horse', $1, '/results') n", [keys])).n;
  same(await tell([RUN]), 0, "nothing new");
  same(await tell([OTHER, RUN]), 1, "one new run");
  same(await tell([OTHER, RUN]), 0, "the same run again");
});
await finish();
