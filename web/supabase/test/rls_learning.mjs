// Learn (videos, courses, quizzes, feeds, patterns): row-level security and function tests, run AS the
// signed-in role ("authenticated" with a JWT subject), never as the service key. Each check is rolled back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_learning.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
async function check(name, fn) {
  await db.query("begin");
  try {
    await fn();
    passed++;
    console.log("ok   -", name);
  } catch (e) {
    failures.push(name);
    console.log("FAIL -", name, "\n      ", e.message);
  } finally {
    await db.query("rollback");
  }
}
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
const asOwner = () => db.query("reset role");
async function mustFail(sql, params, pattern) {
  await db.query("savepoint s");
  try {
    await db.query(sql, params);
  } catch (e) {
    await db.query("rollback to savepoint s");
    if (pattern && !pattern.test(e.message)) throw new Error(`failed for the wrong reason: ${e.message}`);
    return;
  }
  throw new Error(`expected failure but it worked: ${sql}`);
}
async function member() {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const code = (await db.query(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email])).rows[0].code;
  const id = randomUUID();
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Sample", last_name: "Rider", residence_state: "TX", is_18_plus: true }]);
  return id;
}
const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const cnt = async (sql, p = []) => Number((await db.query(sql, p)).rows[0].n);
function eq(got, want, msg) {
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${msg}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
}
function ok(cond, msg) { if (!cond) throw new Error(msg); }

const TABLES = ["learn_videos", "learn_video_saves", "learn_courses", "learn_lessons", "learn_lesson_progress", "learn_quizzes",
  "learn_quiz_questions", "learn_quiz_attempts", "learn_feeds", "learn_patterns"];

await check("every Learn table has row security on and forced", async () => {
  const r = await rows(`select relname, relrowsecurity, relforcerowsecurity from pg_class where relnamespace = 'horsegpt'::regnamespace and relname = any($1)`, [TABLES]);
  eq(r.length, TABLES.length, "tables found");
  for (const t of r) ok(t.relrowsecurity && t.relforcerowsecurity, `${t.relname} not forced`);
});

await check("signed-out visitors read nothing and can't mark a quiz", async () => {
  await as("anon", null);
  for (const t of TABLES) await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  await mustFail(`select * from horsegpt.learn_quiz_submit($1, $2)`, [randomUUID(), [0]], /permission denied/);
});

await check("our content is there: 2 courses with lessons, 2 quizzes of 10, 3 sample patterns", async () => {
  const A = await member();
  await as("authenticated", A);
  eq(await cnt(`select count(*) n from horsegpt.learn_courses`), 2, "courses");
  eq(await cnt(`select count(*) n from horsegpt.learn_lessons`), 9, "lessons");
  eq((await rows(`select count(*)::int n from horsegpt.learn_quiz_questions group by quiz_id`)).map((r) => r.n), [10, 10], "questions");
  eq(await cnt(`select count(*) n from horsegpt.learn_patterns where owner_id is null`), 3, "sample patterns");
});

await check("videos: a member adds one, every member sees it, only the adder (or an admin) changes or deletes it", async () => {
  const [A, B, AD] = [await member(), await member(), await member()];
  await asOwner();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [AD]);
  await as("authenticated", A);
  const v = await one(`insert into horsegpt.learn_videos (provider, video_key, title, discipline, level, tags) values ('youtube', 'dQw4w9WgXcQ', 'Sample groundwork video', 'Groundwork', 'beginner', '{groundwork}') returning id`);
  await mustFail(`insert into horsegpt.learn_videos (provider, video_key, title, added_by) values ('vimeo', '76979871', 'Pretend', $1)`, [B], /row-level security/);
  await mustFail(`insert into horsegpt.learn_videos (provider, video_key, title) values ('dailymotion', 'x7abcd', 'Other site')`, [], /check constraint/);
  await as("authenticated", B);
  eq(await cnt(`select count(*) n from horsegpt.learn_videos where id = $1`, [v.id]), 1, "B sees A's video");
  eq((await db.query(`update horsegpt.learn_videos set title = 'Hacked' where id = $1`, [v.id])).rowCount, 0, "B changed A's video");
  eq((await db.query(`delete from horsegpt.learn_videos where id = $1`, [v.id])).rowCount, 0, "B deleted A's video");
  await db.query(`insert into horsegpt.learn_video_saves (video_id) values ($1)`, [v.id]);
  await mustFail(`insert into horsegpt.learn_video_saves (user_id, video_id) values ($1, $2)`, [A, v.id], /row-level security/);
  await as("authenticated", A);
  eq(await cnt(`select count(*) n from horsegpt.learn_video_saves`), 0, "A sees B's saved list");
  eq((await db.query(`update horsegpt.learn_videos set title = 'Groundwork, part 1' where id = $1`, [v.id])).rowCount, 1, "A edits own");
  await as("authenticated", AD);
  eq((await db.query(`update horsegpt.learn_videos set hidden_at = now() where id = $1`, [v.id])).rowCount, 1, "admin hides");
  await as("authenticated", B);
  eq(await cnt(`select count(*) n from horsegpt.learn_videos where id = $1`, [v.id]), 0, "hidden video still shown to B");
  await as("authenticated", A);
  eq(await cnt(`select count(*) n from horsegpt.learn_videos where id = $1`, [v.id]), 1, "adder still sees the hidden one");
  eq((await db.query(`delete from horsegpt.learn_videos where id = $1`, [v.id])).rowCount, 1, "A deletes own");
});

await check("courses: members read, only admins write; progress is private and must match the course", async () => {
  const [A, B, AD] = [await member(), await member(), await member()];
  await asOwner();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [AD]);
  await as("authenticated", A);
  const c = await one(`select id from horsegpt.learn_courses where slug = 'barn-safety-basics'`);
  const other = await one(`select id from horsegpt.learn_courses where slug = 'reading-a-pedigree'`);
  const l1 = await one(`select id from horsegpt.learn_lessons where course_id = $1 and position = 1`, [c.id]);
  await mustFail(`insert into horsegpt.learn_courses (slug, title, published) values ('fake', 'Fake', true)`, [], /row-level security/);
  eq((await db.query(`update horsegpt.learn_lessons set body = 'hacked'`)).rowCount, 0, "member changed lessons");
  await db.query(`insert into horsegpt.learn_lesson_progress (lesson_id, course_id, done_at) values ($1, $2, now())`, [l1.id, c.id]);
  await mustFail(`insert into horsegpt.learn_lesson_progress (lesson_id, course_id) values ($1, $2)`, [(await one(`select id from horsegpt.learn_lessons where course_id = $1 and position = 2`, [c.id])).id, other.id], /HG_LESSON_COURSE/);
  await mustFail(`insert into horsegpt.learn_lesson_progress (user_id, lesson_id, course_id) values ($1, $2, $3)`, [B, l1.id, c.id], /row-level security/);
  await as("authenticated", B);
  eq(await cnt(`select count(*) n from horsegpt.learn_lesson_progress`), 0, "B sees A's progress");
  eq((await db.query(`update horsegpt.learn_lesson_progress set done_at = null`)).rowCount, 0, "B changed A's progress");
  await as("authenticated", AD);
  await db.query(`insert into horsegpt.learn_courses (slug, title) values ('draft-course', 'Draft course')`);
  await as("authenticated", A);
  eq(await cnt(`select count(*) n from horsegpt.learn_courses where slug = 'draft-course'`), 0, "member sees an unpublished course");
});

await check("quizzes: the answer key stays hidden; submit marks, saves, and returns explanations; attempts are private", async () => {
  const [A, B] = [await member(), await member()];
  await as("authenticated", A);
  const q = await one(`select id from horsegpt.learn_quizzes where slug = 'horse-care-basics'`);
  await mustFail(`select answer_index from horsegpt.learn_quiz_questions limit 1`, [], /permission denied/);
  await mustFail(`select explanation from horsegpt.learn_quiz_questions limit 1`, [], /permission denied/);
  eq((await rows(`select id, prompt, choices from horsegpt.learn_quiz_questions where quiz_id = $1 order by position`, [q.id])).length, 10, "questions");
  await mustFail(`select * from horsegpt.learn_quiz_submit($1, $2)`, [q.id, [1, 1]], /HG_ANSWER_ALL/);
  const all1 = Array(10).fill(1);
  const r = await rows(`select * from horsegpt.learn_quiz_submit($1, $2)`, [q.id, all1]);
  eq(r.length, 10, "one row per question");
  eq(r[0].total, 10, "total");
  eq(r[0].score, r.filter((x) => x.picked === x.answer_index).length, "score matches the rows");
  eq(r[0].score, 9, "score for all-second-choice");
  ok(r.every((x) => x.explanation.length > 10), "explanations returned");
  await mustFail(`insert into horsegpt.learn_quiz_attempts (quiz_id, answers, score, total) values ($1, '{1}', 10, 10)`, [q.id], /permission denied/);
  eq(await cnt(`select count(*) n from horsegpt.learn_quiz_attempts`), 1, "A sees own attempt");
  await as("authenticated", B);
  eq(await cnt(`select count(*) n from horsegpt.learn_quiz_attempts`), 0, "B sees A's attempt");
  eq((await db.query(`delete from horsegpt.learn_quiz_attempts`)).rowCount, 0, "B deleted A's attempt");
});

await check("feeds: members read active feeds; only admins add, change or remove them", async () => {
  const [A, AD] = [await member(), await member()];
  await asOwner();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [AD]);
  await as("authenticated", A);
  await mustFail(`insert into horsegpt.learn_feeds (title, url) values ('Sample news', 'https://news.example.test/feed')`, [], /row-level security/);
  await as("authenticated", AD);
  const f = await one(`insert into horsegpt.learn_feeds (title, url, kind) values ('Sample news', 'https://news.example.test/feed', 'news') returning id`);
  await db.query(`insert into horsegpt.learn_feeds (title, url, kind, active) values ('Paused', 'https://paused.example.test/feed', 'podcast', false)`);
  await mustFail(`insert into horsegpt.learn_feeds (title, url) values ('Bad', 'javascript:alert(1)')`, [], /check constraint/);
  await as("authenticated", A);
  eq((await rows(`select title from horsegpt.learn_feeds`)).map((r) => r.title), ["Sample news"], "member sees active feeds only");
  eq((await db.query(`update horsegpt.learn_feeds set url = 'https://evil.example.test/' where id = $1`, [f.id])).rowCount, 0, "member changed a feed");
  eq((await db.query(`delete from horsegpt.learn_feeds where id = $1`, [f.id])).rowCount, 0, "member deleted a feed");
});

await check("patterns: samples for all, own patterns private unless shared, nobody changes someone else's", async () => {
  const [A, B, AD] = [await member(), await member(), await member()];
  await asOwner();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [AD]);
  await as("authenticated", A);
  const p = await one(`insert into horsegpt.learn_patterns (title, arena, steps) values ('My practice', 'western', '[{"at":"C1","gait":"jog","movement":"Jog"}]') returning id`);
  await mustFail(`insert into horsegpt.learn_patterns (owner_id, title, arena) values (null, 'Fake sample', 'western')`, [], /row-level security/);
  eq((await db.query(`update horsegpt.learn_patterns set title = 'x' where owner_id is null`)).rowCount, 0, "member changed a sample");
  await as("authenticated", B);
  eq(await cnt(`select count(*) n from horsegpt.learn_patterns where id = $1`, [p.id]), 0, "B sees A's private pattern");
  await as("authenticated", A);
  await db.query(`update horsegpt.learn_patterns set shared = true where id = $1`, [p.id]);
  await as("authenticated", B);
  eq(await cnt(`select count(*) n from horsegpt.learn_patterns where id = $1`, [p.id]), 1, "B sees the shared one");
  eq((await db.query(`update horsegpt.learn_patterns set title = 'x' where id = $1`, [p.id])).rowCount, 0, "B changed A's pattern");
  eq((await db.query(`delete from horsegpt.learn_patterns where id = $1`, [p.id])).rowCount, 0, "B deleted A's pattern");
  await as("authenticated", AD);
  eq((await db.query(`update horsegpt.learn_patterns set notes = 'Checked.' where owner_id is null`)).rowCount, 3, "admin edits samples");
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
