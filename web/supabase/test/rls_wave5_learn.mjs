// Row-level security tests for Learn (migration 20261217030000_horsegpt_wave5_learn.sql): courses, lessons, progress,
// quizzes, glossary, patterns, videos, voice notes and the learn-media bucket. Run AS the signed-in role, never as the owner.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_wave5_learn.mjs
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
    failures.push(name); if (process.env.DEBUG) console.log(e.stack);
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
async function asOwner() {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', '', true)`);
}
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
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function one(sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}
async function count(sql, params = []) {
  return Number((await db.query(sql, params)).rows[0].n);
}
async function makeInvite(email) {
  const r = await db.query(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  return r.rows[0].code;
}
async function member(extra = {}) {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const id = randomUUID();
  const meta = { invite_code: await makeInvite(email), first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
function birthDate(yearsAgo) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - yearsAgo);
  d.setDate(d.getDate() - 2);
  return d.toISOString().slice(0, 10);
}
async function memberNo(uid) {
  await asOwner();
  return (await one(`select member_no from horsegpt.accounts where user_id = $1`, [uid])).member_no;
}
async function course(author, title = "My test course", extra = {}) {
  await as("authenticated", author);
  const cols = ["title", ...Object.keys(extra)];
  const vals = [title, ...Object.values(extra)];
  return one(`insert into horsegpt.learn_courses (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")}) returning id, slug, status`, vals);
}
async function putFile(uid, name) {
  await as("authenticated", uid);
  await db.query(`insert into storage.objects (bucket_id, name, owner) values ('learn-media', $1, $2)`, [name, uid]);
}
const SEED_COURSE = "a1e40000-0000-4000-8000-000000000001";
const SEED_QUIZ = "a1e40000-0000-4000-8100-000000000001";
const SEED_LESSON = "a1e40000-0000-4000-8200-000000000011";

await check("members see the starter courses, lessons, quizzes and 150+ glossary words", async () => {
  const m = await member();
  await as("authenticated", m);
  assert(await count(`select count(*) n from horsegpt.learn_courses where author_id is null and status = 'published'`) >= 6, "fewer than 6 courses");
  const list = (await db.query(`select * from horsegpt.learn_courses_list(null)`)).rows;
  assert(list.length >= 6 && list.every((c) => c.lesson_count >= 4 && c.lesson_count <= 6), "course list wrong");
  assert(list.find((c) => c.slug === "barrel-racing-basics").author_name === "HorseGPT", "author label");
  assert(await count(`select count(*) n from horsegpt.learn_quiz_questions where quiz_id = $1`, [SEED_QUIZ]) === 5, "quiz questions");
  assert(await count(`select count(*) n from horsegpt.glossary_search(null, null, null, 600)`) >= 150, "glossary under 150");
  const hit = (await db.query(`select * from horsegpt.glossary_search('furlong', null, null, 10)`)).rows;
  assert(hit[0]?.term === "Furlong" && hit[0].topic === "racing", "glossary search");
  assert(await count(`select count(*) n from horsegpt.glossary_search(null, 'B', 'colors', 50)`) >= 3, "letter + topic filter");
  const l = await one(`select * from horsegpt.learn_lesson_get('barrel-racing-basics', 'rating-and-the-pocket')`);
  assert(l && l.prev_slug === "your-position-in-the-saddle" && l.next_slug === "slow-work-builds-fast-runs" && l.lesson_number === 3, "lesson nav");
  const q = await one(`select * from horsegpt.learn_quiz_get($1)`, [SEED_QUIZ]);
  assert(q.questions.length === 5 && !("answer" in q.questions[0]), "quiz leaks answers");
});

await check("quiz answers can't be read; scoring is saved for that member only", async () => {
  const m = await member();
  const other = await member();
  await as("authenticated", m);
  await mustFail(`select answer from horsegpt.learn_quiz_questions limit 1`, [], /permission denied/);
  await mustFail(`select explanation from horsegpt.learn_quiz_questions limit 1`, [], /permission denied/);
  await mustFail(`insert into horsegpt.learn_quiz_attempts (user_id, quiz_id, score, total, answers) values ($1, $2, 5, 5, '{}')`, [m, SEED_QUIZ], /permission denied/);
  const att = (await one(`select horsegpt.learn_quiz_submit($1, array[1,2,1,1,1]) id`, [SEED_QUIZ])).id;
  const res = await one(`select * from horsegpt.learn_attempt_get($1)`, [att]);
  assert(res.score === 5 && res.total === 5 && res.results.length === 5 && res.results[0].correct === 1, `score ${res.score}`);
  const att2 = (await one(`select horsegpt.learn_quiz_submit($1, array[0,0]) id`, [SEED_QUIZ])).id;
  assert((await one(`select * from horsegpt.learn_attempt_get($1)`, [att2])).score === 0, "partial score");
  const best = await one(`select * from horsegpt.learn_course_get('barrel-racing-basics')`);
  assert(best.best_score === 5 && best.best_total === 5 && best.quiz_id === SEED_QUIZ, "best score");
  await as("authenticated", other);
  assert(await count(`select count(*) n from horsegpt.learn_quiz_attempts`) === 0, "other member sees attempts");
  assert(await count(`select count(*) n from horsegpt.learn_attempt_get($1)`, [att]) === 0, "other member reads my attempt");
});

await check("progress: open, mark done, continue where you left off; private to the member", async () => {
  const m = await member();
  const other = await member();
  await as("authenticated", m);
  await db.query(`select horsegpt.learn_progress_set($1, null)`, [SEED_LESSON]);
  let cont = (await db.query(`select * from horsegpt.learn_continue(3)`)).rows;
  assert(cont.length === 1 && cont[0].lesson_slug === "the-cloverleaf-pattern" && cont[0].done_count === 0, "continue after open");
  await db.query(`select horsegpt.learn_progress_set($1, true)`, [SEED_LESSON]);
  cont = (await db.query(`select * from horsegpt.learn_continue(3)`)).rows;
  assert(cont[0].lesson_slug === "your-position-in-the-saddle" && cont[0].done_count === 1, "continue moves on");
  const lessons = (await db.query(`select * from horsegpt.learn_lessons_list($1)`, [SEED_COURSE])).rows;
  assert(lessons[0].done && !lessons[1].done, "lesson done flags");
  await db.query(`select horsegpt.learn_progress_set($1, false)`, [SEED_LESSON]);
  assert(!(await one(`select * from horsegpt.learn_lessons_list($1)`, [SEED_COURSE])).done, "undo done");
  await mustFail(`insert into horsegpt.learn_progress (user_id, lesson_id, course_id) values ($1, $2, $3)`, [m, SEED_LESSON, SEED_COURSE], /permission denied/);
  await as("authenticated", other);
  assert(await count(`select count(*) n from horsegpt.learn_progress`) === 0, "other member sees progress");
});

await check("member courses start private; only admins publish; edits send them back for a check", async () => {
  const a = await member();
  const b = await member();
  const ad = await admin();
  const c = await course(a, "Roping 101: a first loop!");
  assert(c.slug === "roping-101-a-first-loop" && c.status === "draft", JSON.stringify(c));
  await db.query(`insert into horsegpt.learn_lessons (course_id, title, body) values ($1, 'Holding the rope', 'Hold it like this.')`, [c.id]);
  await db.query(`select horsegpt.learn_question_add($1, 'Which hand swings?', array['Right', 'Left'], 0, 'Usually the right.')`, [c.id]);
  assert((await db.query(`select * from horsegpt.learn_questions_for_editor($1)`, [c.id])).rows[0].answer === 0, "editor sees answer");
  await mustFail(`update horsegpt.learn_courses set status = 'published' where id = $1`, [c.id], /only a HorseGPT editor/);
  await mustFail(`insert into horsegpt.learn_courses (title, status) values ('Sneaky course', 'published')`, [], /only a HorseGPT editor/);
  await mustFail(`insert into horsegpt.learn_courses (title, author_id) values ('Not mine', $1)`, [b], /row-level security|HG_AUTHOR/);
  await mustFail(`insert into horsegpt.learn_courses (title, author_id) values ('Looks official', null)`, [], /row-level security|HG_AUTHOR/);
  await as("authenticated", b);
  assert(await count(`select count(*) n from horsegpt.learn_courses where id = $1`, [c.id]) === 0, "draft visible to others");
  assert(await count(`select count(*) n from horsegpt.learn_lessons where course_id = $1`, [c.id]) === 0, "draft lessons visible");
  await mustFail(`insert into horsegpt.learn_lessons (course_id, title, body) values ($1, 'Hijack', 'x')`, [c.id], /row-level security/);
  await mustFail(`select horsegpt.learn_question_add($1, 'Hijack?', array['a', 'b'], 0, '')`, [c.id], /HG_NOT_YOURS/);
  await mustFail(`select horsegpt.learn_review_queue()`, [], /Only an admin/);
  await mustFail(`select horsegpt.learn_admin_set('course', $1, 'publish')`, [c.id], /Only an admin/);
  await as("authenticated", a);
  await db.query(`update horsegpt.learn_courses set status = 'submitted' where id = $1`, [c.id]);
  await as("authenticated", ad);
  assert((await db.query(`select * from horsegpt.learn_review_queue()`)).rows.some((r) => r.id === c.id), "not in review queue");
  await db.query(`select horsegpt.learn_admin_set('course', $1, 'publish')`, [c.id]);
  await as("authenticated", b);
  assert(await count(`select count(*) n from horsegpt.learn_lessons where course_id = $1`, [c.id]) === 1, "published course hidden");
  await as("authenticated", a);
  await db.query(`update horsegpt.learn_lessons set body = 'Changed after publishing.' where course_id = $1`, [c.id]);
  assert((await one(`select status from horsegpt.learn_courses where id = $1`, [c.id])).status === "submitted", "lesson edit kept it published");
  await as("authenticated", b);
  assert(await count(`select count(*) n from horsegpt.learn_courses where id = $1`, [c.id]) === 0, "changed course still public");
  await as("authenticated", ad);
  await db.query(`select horsegpt.learn_admin_set('course', $1, 'publish')`, [c.id]);
  await db.query(`select horsegpt.learn_admin_set('course', $1, 'hide')`, [c.id]);
  assert(await count(`select count(*) n from horsegpt.learn_courses where id = $1`, [c.id]) === 1, "admin can't see hidden");
  await as("authenticated", b);
  assert(await count(`select count(*) n from horsegpt.learn_courses where id = $1`, [c.id]) === 0, "hidden course visible");
  await as("authenticated", a);
  await mustFail(`update horsegpt.learn_courses set hidden_at = null where id = $1`, [c.id], /permission denied/);
  assert(await count(`select count(*) n from horsegpt.learn_courses where id = $1`, [c.id]) === 1, "author can't see own hidden course");
});

await check("farm team can see a shared draft; outsiders can't; blocks and frozen authors hide items", async () => {
  const owner = await member();
  const mate = await member();
  const outsider = await member();
  const mateNo = await memberNo(mate);
  await as("authenticated", owner);
  const farm = (await one(`insert into horsegpt.profiles (kind, slug, name) values ('farm', $1, 'Sample Farm') returning id`, [`f-${randomUUID().slice(0, 8)}`])).id;
  await db.query(`select horsegpt.team_add_member($1, $2, 'staff')`, [farm, mateNo]);
  await as("authenticated", mate);
  await db.query(`select horsegpt.team_accept($1)`, [farm]);
  const c = await course(owner, "Barn rules", { barn_id: farm });
  await as("authenticated", mate);
  assert(await count(`select count(*) n from horsegpt.learn_courses where id = $1`, [c.id]) === 1, "team can't see shared draft");
  await db.query(`update horsegpt.learn_courses set title = 'Taken over' where id = $1`, [c.id]);
  assert((await one(`select title from horsegpt.learn_courses where id = $1`, [c.id])).title === "Barn rules", "team member edited");
  await as("authenticated", outsider);
  assert(await count(`select count(*) n from horsegpt.learn_courses where id = $1`, [c.id]) === 0, "outsider sees team draft");
  await mustFail(`insert into horsegpt.learn_courses (title, barn_id) values ('Not my team', $1)`, [farm], /HG_TEAM/);
  // published by an admin; then blocks hide it both ways
  const ad = await admin();
  await as("authenticated", ad);
  await db.query(`select horsegpt.learn_admin_set('course', $1, 'publish')`, [c.id]);
  await as("authenticated", outsider);
  assert(await count(`select count(*) n from horsegpt.learn_courses where id = $1`, [c.id]) === 1, "published not visible");
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [owner]);
  assert(await count(`select count(*) n from horsegpt.learn_courses where id = $1`, [c.id]) === 0, "blocked author's course visible");
  await db.query(`delete from horsegpt.blocks where blocked = $1`, [owner]);
  await as("authenticated", owner);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [outsider]);
  await as("authenticated", outsider);
  assert(await count(`select count(*) n from horsegpt.learn_courses where id = $1`, [c.id]) === 0, "author who blocked me still visible");
  await as("authenticated", mate);
  assert(await count(`select count(*) n from horsegpt.learn_courses where id = $1`, [c.id]) === 1, "mate lost access");
  await asOwner();
  await db.query(`select set_config('horsegpt.allow_status_change', 'on', true)`);
  await db.query(`update horsegpt.accounts set status = 'frozen' where user_id = $1`, [owner]);
  await as("authenticated", mate);
  assert(await count(`select count(*) n from horsegpt.learn_courses where id = $1`, [c.id]) === 0, "frozen author's course visible");
});

await check("young authors' names are never shown; daily limit on new items", async () => {
  const teen = await member({ is_18_plus: false, birth_date: birthDate(15) });
  const adult = await member();
  const ad = await admin();
  const c = await course(teen, "My pony club notes");
  await as("authenticated", ad);
  await db.query(`select horsegpt.learn_admin_set('course', $1, 'publish')`, [c.id]);
  await as("authenticated", adult);
  const row = (await db.query(`select * from horsegpt.learn_courses_list(null)`)).rows.find((r) => r.id === c.id);
  assert(row && row.author_name === "A HorseGPT member", `name shown: ${row?.author_name}`);
  await as("authenticated", adult);
  for (let i = 0; i < 20; i++) await db.query(`insert into horsegpt.learn_patterns (title) values ($1)`, [`Pattern ${i}`]);
  await mustFail(`insert into horsegpt.learn_patterns (title) values ('One too many')`, [], /HG_RATE_LIMIT/);
});

await check("patterns: an uploaded official sheet stays private; only own-folder files; shared own diagram is readable", async () => {
  const a = await member();
  const b = await member();
  const ad = await admin();
  const sheet = `${a}/pattern/x1-my-test-sheet.pdf`;
  await putFile(a, sheet);
  await as("authenticated", a);
  const p = await one(`insert into horsegpt.learn_patterns (title, discipline, organization, official_url, steps, file_path, file_name)
    values ('Training level test 1 (my notes)', 'dressage', 'USDF', 'https://www.usdf.org/', array['Enter at A', 'Halt at X'], $1, 'sheet.pdf') returning id`, [sheet]);
  await mustFail(`insert into horsegpt.learn_patterns (title, steps) values ('Bad steps', array[''])`, [], /check constraint/);
  await mustFail(`insert into horsegpt.learn_patterns (title, official_url) values ('Bad link', 'http://example.com')`, [], /check constraint/);
  await mustFail(`insert into storage.objects (bucket_id, name, owner) values ('learn-media', $1, $2)`, [`${b}/pattern/evil.pdf`, a], /row-level security/);
  await db.query(`update horsegpt.learn_patterns set status = 'submitted' where id = $1`, [p.id]);
  await as("authenticated", ad);
  await db.query(`select horsegpt.learn_admin_set('pattern', $1, 'publish')`, [p.id]);
  await as("authenticated", b);
  const got = await one(`select * from horsegpt.learn_pattern_get($1)`, [p.id]);
  assert(got && got.steps.length === 2 && got.file_path === null, "file path leaked to another member");
  assert(await count(`select count(*) n from storage.objects where bucket_id = 'learn-media' and name = $1`, [sheet]) === 0, "private sheet readable");
  // pointing a row at someone else's file is refused
  await mustFail(`insert into horsegpt.learn_patterns (title, file_path, file_shared) values ('Steal', $1, true)`, [sheet], /HG_FILE/);
  await mustFail(`insert into horsegpt.learn_videos (title, provider, file_path) values ('Steal', 'file', $1)`, [sheet], /HG_FILE/);
  // a diagram the author drew, shared on a published pattern, is readable
  const diagram = `${a}/pattern/x2-my-drawing.png`;
  await putFile(a, diagram);
  await as("authenticated", a);
  const p2 = await one(`insert into horsegpt.learn_patterns (title, steps, file_path, file_name, file_shared) values ('My drawn warm-up', array['Walk'], $1, 'd.png', true) returning id`, [diagram]);
  await as("authenticated", b);
  assert(await count(`select count(*) n from storage.objects where bucket_id = 'learn-media' and name = $1`, [diagram]) === 0, "draft diagram readable");
  await as("authenticated", ad);
  await db.query(`select horsegpt.learn_admin_set('pattern', $1, 'publish')`, [p2.id]);
  await as("authenticated", b);
  assert(await count(`select count(*) n from storage.objects where bucket_id = 'learn-media' and name = $1`, [diagram]) === 1, "shared diagram not readable");
  await db.query(`delete from horsegpt.learn_patterns where id = $1`, [p2.id]);
  assert(await count(`select count(*) n from horsegpt.learn_patterns where id = $1`, [p2.id]) === 1, "other member deleted pattern");
});

await check("videos: only YouTube/Vimeo ids or own uploads; drafts private", async () => {
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  const v = await one(`insert into horsegpt.learn_videos (title, provider, video_key, topic) values ('Barrel drill', 'youtube', 'dQw4w9WgXcQ', 'barrel') returning id`);
  await mustFail(`insert into horsegpt.learn_videos (title, provider, video_key) values ('Bad id', 'youtube', 'abc')`, [], /check constraint/);
  await mustFail(`insert into horsegpt.learn_videos (title, provider, video_key) values ('Bad vimeo', 'vimeo', 'dQw4w9WgXcQ')`, [], /check constraint/);
  await mustFail(`insert into horsegpt.learn_videos (title, provider) values ('Nothing', 'file')`, [], /check constraint/);
  const file = `${a}/video/v1-run.mp4`;
  await putFile(a, file);
  await as("authenticated", a);
  await db.query(`insert into horsegpt.learn_videos (title, provider, file_path) values ('My run', 'file', $1)`, [file]);
  assert((await db.query(`select * from horsegpt.learn_videos_list(null)`)).rows.length === 2, "own videos");
  await as("authenticated", b);
  assert(await count(`select count(*) n from horsegpt.learn_videos_list(null)`) === 0, "draft videos visible");
  assert(await count(`select count(*) n from horsegpt.learn_video_get($1)`, [v.id]) === 0, "draft video readable");
  assert(await count(`select count(*) n from storage.objects where bucket_id = 'learn-media' and name = $1`, [file]) === 0, "draft upload readable");
});

await check("voice notes: coach to rider; youth rule; blocks; files only for the rider", async () => {
  const coach = await member();
  const rider = await member();
  const teen = await member({ is_18_plus: false, birth_date: birthDate(15) });
  const nosy = await member();
  const riderNo = String(await memberNo(rider));
  const teenNo = String(await memberNo(teen));
  const f1 = `${coach}/voice/n1-note.webm`;
  await putFile(coach, f1);
  await as("authenticated", coach);
  await mustFail(`select horsegpt.learn_voice_send($1, 'Hi', $2, 12)`, [teenNo, f1], /HG_YOUTH_RULE/);
  await as("authenticated", coach);
  await mustFail(`select horsegpt.learn_voice_send($1, 'Bad path', $2, 12)`, [riderNo, `${rider}/voice/x.webm`], /HG_FILE/);
  await as("authenticated", coach);
  await mustFail(`select horsegpt.learn_voice_send($1, 'Missing file', $2, 12)`, [riderNo, `${coach}/voice/none.webm`], /HG_FILE/);
  await as("authenticated", coach);
  const id = (await one(`select horsegpt.learn_voice_send($1, 'Sit deep at the first barrel', $2, 12) id`, [riderNo, f1])).id;
  await mustFail(`insert into horsegpt.learn_voice_notes (rider_id, title, file_path, seconds) values ($1, 'x', $2, 3)`, [rider, f1], /permission denied/);
  await as("authenticated", rider);
  const mine = (await db.query(`select * from horsegpt.learn_voice_list()`)).rows;
  assert(mine.length === 1 && mine[0].direction === "in" && mine[0].title === "Sit deep at the first barrel", "rider list");
  assert(await count(`select count(*) n from storage.objects where bucket_id = 'learn-media' and name = $1`, [f1]) === 1, "rider can't open file");
  await db.query(`select horsegpt.learn_voice_played($1)`, [id]);
  assert((await one(`select played_at from horsegpt.learn_voice_notes where id = $1`, [id])).played_at, "played not saved");
  await as("authenticated", nosy);
  assert(await count(`select count(*) n from horsegpt.learn_voice_notes`) === 0, "outsider sees notes");
  assert(await count(`select count(*) n from storage.objects where bucket_id = 'learn-media' and name = $1`, [f1]) === 0, "outsider opens file");
  await db.query(`select horsegpt.learn_voice_played($1)`, [id]);
  await asOwner();
  await db.query(`update horsegpt.learn_voice_notes set played_at = null where id = $1`, [id]);
  await as("authenticated", nosy);
  await db.query(`select horsegpt.learn_voice_played($1)`, [id]);
  await asOwner();
  assert(!(await one(`select played_at from horsegpt.learn_voice_notes where id = $1`, [id])).played_at, "outsider marked played");
  // teen follows the coach: now allowed
  await as("authenticated", teen);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [coach]);
  const f2 = `${coach}/voice/n2-note.webm`;
  await putFile(coach, f2);
  await as("authenticated", coach);
  await db.query(`select horsegpt.learn_voice_send($1, 'Nice ride', $2, 8)`, [teenNo, f2]);
  // rider blocks coach: note and file disappear
  await as("authenticated", rider);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [coach]);
  assert(await count(`select count(*) n from horsegpt.learn_voice_notes`) === 0, "blocked coach's note visible");
  assert(await count(`select count(*) n from storage.objects where bucket_id = 'learn-media' and name = $1`, [f1]) === 0, "blocked coach's file readable");
  await as("authenticated", coach);
  await mustFail(`select horsegpt.learn_voice_send($1, 'Again', $2, 5)`, [riderNo, f1], /HG_UNAVAILABLE/);
});

await check("admins see everything in Learn, including other members' private uploads for review", async () => {
  const a = await member();
  const ad = await admin();
  const file = `${a}/video/v9-review.mp4`;
  await putFile(a, file);
  await as("authenticated", a);
  const v = await one(`insert into horsegpt.learn_videos (title, provider, file_path, status) values ('Please check', 'file', $1, 'submitted') returning id`, [file]);
  await as("authenticated", ad);
  assert(await count(`select count(*) n from horsegpt.learn_video_get($1)`, [v.id]) === 1, "admin can't see submitted video");
  assert(await count(`select count(*) n from storage.objects where bucket_id = 'learn-media' and name = $1`, [file]) === 1, "admin can't open upload");
  await db.query(`select horsegpt.learn_admin_set('video', $1, 'publish')`, [v.id]);
  await asOwner();
  assert((await one(`select status, published_by from horsegpt.learn_videos where id = $1`, [v.id])).published_by === ad, "published_by");
  assert(await count(`select count(*) n from horsegpt.audit_log where action = 'learn_publish' and target_id = $1`, [v.id]) === 1, "no audit row");
});

await check("signed-out visitors get nothing from Learn", async () => {
  await as("anon", null);
  for (const t of ["learn_courses", "learn_lessons", "learn_progress", "learn_quizzes", "learn_quiz_questions", "learn_quiz_attempts",
    "learn_patterns", "learn_videos", "learn_voice_notes", "glossary_terms"]) {
    await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  }
  for (const f of ["horsegpt.learn_courses_list(null)", "horsegpt.glossary_search('a')", "horsegpt.learn_continue(3)",
    "horsegpt.learn_voice_list()", "horsegpt.learn_review_queue()", `horsegpt.learn_quiz_get('${SEED_QUIZ}')`,
    `horsegpt.learn_quiz_submit('${SEED_QUIZ}', array[1])`, "horsegpt.learn_file_ok('x')"]) {
    await mustFail(`select * from ${f}`, [], /permission denied/);
  }
  await db.query("savepoint s");
  try {
    assert(await count(`select count(*) n from storage.objects where bucket_id = 'learn-media'`) === 0, "anon sees learn files");
  } catch (e) {
    await db.query("rollback to savepoint s");
    if (!/permission denied/.test(e.message)) throw e;
  }
  await asOwner();
  assert((await db.query(`select 1 from storage.buckets where id = 'learn-media' and not public`)).rowCount === 1, "bucket is public");
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
