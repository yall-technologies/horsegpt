// AI speed and accuracy in Admin (change file 20261226169960): the numbers are right, times stay empty until they are
// logged, a run's counts must add up, and an ordinary member or a visitor can read none of it.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_ai_monitor.mjs
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, asOwner, expect, member } from "./harness/chat_support-helpers.mjs";

const rows = async (q, p = []) => (await db.query(q, p)).rows;
const one = async (q, p = []) => Object.values((await rows(q, p))[0] ?? {})[0];
const RUN = { kind: "chat", model: "sample-real", code_version: "abc1234", test_set: "Sample 100", real_ai: true, ran_at: "2026-12-01T10:00:00Z", right: 2, handed_on: 1, unproven: 1, wrong: 1 };
const SAVE = "select horsegpt.answer_test_save_run($1, 'saving a sample run', $2)";
const save = async (run = {}, items = []) => (await rows(SAVE, [JSON.stringify({ ...RUN, ...run }), JSON.stringify(items)]))[0].answer_test_save_run;
// The timing columns come from change file 20261226169950. This file has to work with and without it.
const TIMES = ["total_ms", "first_word_ms", "first_sign_ms", "before_ai_ms", "lookup_ms", "ai_steps", "lookups", "tries"];
const withTimes = () => db.query(`alter table horsegpt.ai_usage ${[...TIMES.map((c) => `add column if not exists ${c} integer`), "add column if not exists answered_from text"].join(", ")}`);
const attempt = async (o) => {
  const [id] = await rows("insert into horsegpt.ai_usage (job, model, conversation_id, outcome, ms, input_tokens, output_tokens, message_id, created_at) values ($1, $2, $3, $4, $5, $6, $7, $8, now() - make_interval(days => $9)) returning id",
    [o.job ?? "chat:tools", o.model === undefined ? "m1" : o.model, o.chat === undefined ? "00000000-0000-4000-8000-0000000000aa" : o.chat, o.outcome ?? "ok", o.ms ?? 1000, o.read ?? 1000, o.out ?? 100, o.answer ?? null, o.ago ?? 0]);
  for (const [k, v] of Object.entries(o.times ?? {})) await db.query(`update horsegpt.ai_usage set ${k} = $2 where id = $1`, [id.id, v]);
};
const speed = (days = 30, model = null) => rows("select *, day::text as day from horsegpt.admin_ai_speed($1, $2)", [days, model]);

await check("typical and slow end leave out failed and stopped tries, and the ad writer isn't chat", async () => {
  const boss = await admin();
  await asOwner();
  await db.query("delete from horsegpt.ai_usage");
  for (let i = 1; i <= 21; i += 1) await attempt({ ms: i * 1000 });
  await attempt({ ms: 90000, outcome: "failed" });
  await attempt({ ms: 90000, outcome: "stopped" });
  await attempt({ ms: 90000, chat: null });
  await attempt({ ms: 5000, job: "read:vision", chat: null, model: "eyes" });
  await attempt({ ms: 90000, job: "extract:fast" });
  await attempt({ ms: 3000, model: "m2", ago: 3 });
  await attempt({ ms: 90000, ago: 40 });
  await as("authenticated", boss);
  const got = await speed();
  const chat = got.find((r) => r.area === "chat" && !r.model && !r.day);
  expect(chat.tries === 24 && chat.failed === 1 && chat.stopped === 1, JSON.stringify(chat));
  const m1 = got.find((r) => r.model === "m1");
  expect(m1.try_typical_ms === 11000 && m1.try_slow_ms === 20000, JSON.stringify(m1));
  expect(got.find((r) => r.area === "paper" && !r.model && !r.day).try_typical_ms === 5000, "the paper reader is off");
  expect(got.filter((r) => r.area === "chat" && r.day).length === 2, "not one row a day");
  expect((await speed(30, "m2")).filter((r) => r.area === "chat" && r.day).length === 1, "the days don't follow the model");
  expect((await speed(90)).find((r) => r.area === "chat" && !r.model && !r.day).tries === 25, "90 days is off");
});

const ANSWER = [1, 2, 3].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
const all = async () => (await speed()).find((r) => r.area === "chat" && !r.model && !r.day);

await check("answers with no times on them leave those numbers empty, never 0", async () => {
  const boss = await admin();
  await asOwner();
  await db.query("delete from horsegpt.ai_usage");
  await attempt({ ms: 6000 });
  await as("authenticated", boss);
  const old = async () => {
    const r = await all();
    expect(r.tries === 1 && r.answers === 0 && [r.answer_typical_ms, r.answer_slow_ms, r.first_typical_ms, r.first_slow_ms].every((n) => n === null), JSON.stringify(r));
    expect((await rows("select * from horsegpt.admin_ai_answers(30)")).length === 0, "an answer from nowhere");
  };
  await old();
  await asOwner();
  await withTimes();
  await as("authenticated", boss);
  await old();
});

await check("an answer is counted once, with its tries, its tokens and where its time went", async () => {
  const boss = await admin();
  await asOwner();
  await withTimes();
  await db.query("delete from horsegpt.ai_usage");
  const times = (total, first, more = {}) => ({ total_ms: total, first_word_ms: first, first_sign_ms: 200, before_ai_ms: 500, lookup_ms: 0, ai_steps: 1, lookups: 0, tries: 1, answered_from: "ai", ...more });
  await attempt({ ms: 1500, outcome: "failed", read: 300, out: 0, answer: ANSWER[0] });
  await attempt({ ms: 7000, read: 5000, out: 400, answer: ANSWER[0], model: "m2", times: times(9000, 3000, { lookup_ms: 2000, ai_steps: 3, lookups: 2, tries: 2 }) });
  await attempt({ ms: 5000, read: 1000, out: 200, answer: ANSWER[1], times: times(6000, 1000) });
  await attempt({ ms: 100, job: "chat:saved", model: null, read: 0, out: 0, answer: ANSWER[2], times: times(100, 50, { before_ai_ms: null, first_sign_ms: 50, ai_steps: 0, tries: 0, answered_from: "saved_answer" }) });
  await attempt({ ms: 90000, outcome: "stopped", times: times(90000, 80000) });
  await attempt({ ms: 4000 }); // from before the times were kept
  await as("authenticated", boss);
  const [a, ...more] = await rows("select * from horsegpt.admin_ai_answers(30)");
  expect(more.length === 0 && a.answers === 3 && a.total_typical_ms === 6000 && a.first_typical_ms === 1000 && a.sign_typical_ms === 200 && a.before_typical_ms === 500 && a.lookup_slow_ms === 1800, JSON.stringify(a));
  expect(Number(a.ai_calls) === 1.3 && Number(a.tries) === 1 && Number(a.lookups) === 0.7 && a.tokens_read === 2100 && a.tokens_written === 200 && Number(a.tokens_per_second) === 40, JSON.stringify(a));
  expect(a.from_ai === 2 && a.from_small_ai === 0 && a.from_saved === 1, JSON.stringify(a));
  const s = await all();
  expect(s.tries === 5 && s.failed === 1 && s.stopped === 1 && s.answers === 3 && s.answer_typical_ms === 6000 && s.first_typical_ms === 1000 && s.try_typical_ms === 5000, JSON.stringify(s));
  expect((await speed()).every((r) => r.model !== "unknown"), "a saved answer shows up as an AI model");
  expect((await speed(30, "m2")).find((r) => r.day).answer_typical_ms === 9000, "the days don't follow the model");
});

await check("a run is saved once, with its counts, and is logged", async () => {
  const boss = await admin();
  await as("authenticated", boss);
  const id = await save();
  await mustFail(SAVE, [JSON.stringify(RUN), "[]"], /duplicate key/);
  const r = (await rows("select * from horsegpt.answer_test_runs where id = $1", [id]))[0];
  expect(r.passed === 2 && r.total === 5 && r.wrong === 1 && r.handed_on === 1 && r.unproven === 1 && r.finished_at && r.started_by === boss, JSON.stringify(r));
  await asOwner();
  expect((await one("select count(*)::int from horsegpt.audit_log where actor = $1 and action = 'answer_test.save_run'", [boss])) === 1, "not logged once");
});

await check("each question's result is kept only when it adds up to the counts", async () => {
  await as("authenticated", await admin());
  const ids = (await rows("select id from horsegpt.answer_test_questions order by id limit 5")).map((r) => Number(r.id));
  const items = ["right", "right", "handed_on", "unproven", "wrong"].map((verdict, i) => ({ question_id: ids[i], verdict, ms: 1000 }));
  const id = await save({}, items);
  expect((await one("select count(*)::int from horsegpt.answer_test_results where run_id = $1 and passed = (verdict = 'right')", [id])) === 5, "not five");
  await mustFail(SAVE, [JSON.stringify({ ...RUN, model: "other" }), JSON.stringify(items.slice(1))], /do not add up/);
  await mustFail(SAVE, [JSON.stringify({ ...RUN, model: "other" }), JSON.stringify([{ ...items[0], verdict: "maybe" }])], /check constraint/);
});

await check("a run with something missing or not real is refused", async () => {
  await as("authenticated", await admin());
  for (const [bad, why] of [[{ wrong: null }, /missing/], [{ right: 0, handed_on: 0, unproven: 0, wrong: 0 }, /missing/], [{ real_ai: null }, /missing/], [{ model: " " }, /missing/],
    [{ ran_at: "2099-01-01T00:00:00Z" }, /missing/], [{ wrong: -1 }, /check constraint/], [{ kind: "video" }, /check constraint/], [{ code_version: "main" }, /check constraint/]])
    await mustFail(SAVE, [JSON.stringify({ ...RUN, ...bad }), "[]"], why);
  await mustFail("select horsegpt.answer_test_save_run($1, '')", [JSON.stringify(RUN)], /HG_REASON/);
});

await check("an ordinary member and a visitor see no run, no result and no speed, and save nothing", async () => {
  await as("authenticated", await admin());
  await save();
  const uid = await member();
  await as("authenticated", uid);
  for (const t of ["answer_test_runs", "answer_test_results", "ai_usage"]) expect((await one(`select count(*)::int from horsegpt.${t}`)) === 0, `a member reads ${t}`);
  expect((await one("select count(*)::int from horsegpt.system_settings where key like 'ai\\_target\\_%'")) === 0, "a member reads the targets");
  await mustFail("insert into horsegpt.answer_test_runs (kind) values ('chat')", [], /permission denied/);
  await mustFail("update horsegpt.answer_test_runs set wrong = 0", [], /permission denied/);
  await mustFail("select horsegpt.admin_set_setting('ai_target_chat_wrong', '9'::jsonb, 'a member trying')", [], /./);
  for (const [role, id, why] of [["authenticated", uid, /Only an admin/], ["anon", null, /permission denied/]]) {
    await as(role, id);
    await mustFail("select * from horsegpt.admin_ai_speed()", [], why);
    await mustFail("select * from horsegpt.admin_ai_answers()", [], why);
    await mustFail(SAVE, [JSON.stringify(RUN), "[]"], why);
  }
});

await check("an admin changes a target within its range, and it is logged", async () => {
  const boss = await admin();
  await as("authenticated", boss);
  await db.query("select horsegpt.admin_set_setting('ai_target_answer_seconds', '6.5'::jsonb, 'a tighter target')");
  await mustFail("select horsegpt.admin_set_setting('ai_target_answer_seconds', '0'::jsonb, 'too low')", [], /HG_BAD_VALUE/);
  await asOwner();
  expect((await one("select count(*)::int from horsegpt.audit_log where actor = $1", [boss])) === 1, "not logged once");
});

await finish();
