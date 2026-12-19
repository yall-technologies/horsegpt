// Row-level security tests for Learn (migration 20261217030000_horsegpt_wave5_learn.sql): courses, lessons, progress,
// quizzes, glossary, patterns, videos, voice notes and the learn-media bucket. Run AS the signed-in role, never as the owner.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_wave5_learn_2.mjs
// Part 2 of 2.
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, count, SEED_QUIZ } from "./harness/wave5_learn-helpers.mjs";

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

await finish();
