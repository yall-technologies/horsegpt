// Dev-only sample data for Wave 5 (learn screens), used by scripts/mock-supabase.mjs through mock-w5/index.mjs.
// Return true when this handler answered the request. Made-up people ("... Sample") only.
// The courses, lessons, quiz questions and glossary words are read from the starting files (parts 3 and 6), so the
// screenshots show the real starter content.
//   GET /__w5learn?mode=normal|empty|missing|fail  switches every Learn function at once (for the state screenshots).
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

const ME = "00000000-0000-4000-8000-000000000001";
const ago = (h) => new Date(Date.now() - h * 3600_000).toISOString();
const fromStartingFile = (name) => readFileSync(new URL(`../../supabase/migrations/${name}`, import.meta.url), "utf8");
const sql = fromStartingFile("20261218000006_horsegpt_baseline_learn_starter.sql");
const lists = fromStartingFile("20261218000003_horsegpt_baseline_setup_lists.sql");

// ---- starter content parsed from the migration ----
const COURSES = [...sql.matchAll(/\('(a1e40000-0000-4000-8000-00000000000\d)', '([a-z0-9-]+)', '([^']+)',\s*\n\s*'((?:[^']|'')*)', '(\w+)', '(\w+)', 'published'/g)]
  .map(([, id, slug, title, summary, topic, level], i) => ({ id, slug, title, summary: summary.replace(/''/g, "'"), topic, level, sort: i }));
const LESSONS = [...sql.matchAll(/\('(a1e40000-0000-4000-8200-0000000000\d\d)', '(a1e40000-0000-4000-8000-00000000000\d)', (\d+), '([a-z0-9-]+)', '((?:[^']|'')*)', (\d+), \$b\$([\s\S]*?)\$b\$\)/g)]
  .map(([, id, course_id, position, slug, title, minutes, body]) => ({ id, course_id, position: Number(position), slug, title: title.replace(/''/g, "'"), minutes: Number(minutes), body, audio_path: null, video_provider: null, video_key: null }));
const QUIZZES = [...sql.matchAll(/\('(a1e40000-0000-4000-8100-00000000000\d)', (?:'(a1e40000-0000-4000-8000-00000000000\d)'|null), '(\w+)', '([^']+)', '((?:[^']|'')*)'\)/g)]
  .map(([, id, course_id, kind, title, summary]) => ({ id, course_id: course_id ?? null, kind, title, summary: summary.replace(/''/g, "'") }));
const QUESTIONS = [...sql.matchAll(/\('(a1e40000-0000-4000-8100-00000000000\d)', (\d+), \$q\$([\s\S]*?)\$q\$, array\[([\s\S]*?)\], (\d), \$q\$([\s\S]*?)\$q\$\)/g)]
  .map(([, quiz_id, position, prompt, choices, answer, explanation]) => ({
    id: randomUUID(), quiz_id, position: Number(position), prompt, answer: Number(answer), explanation,
    choices: [...choices.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1].replace(/''/g, "'")),
  }));
// Rows are SQL strings, plain ('...') or with backslash escapes (E'...').
const sqlText = (e, body) => (e ? body.replace(/\\(.)/g, "$1") : body).replace(/''/g, "'");
const GLOSSARY = [...lists.matchAll(/json_populate_record\(null::horsegpt\.glossary_terms, (E?)'((?:[^'\\]|''|\\.)*)'\)/g)]
  .map(([, e, body]) => JSON.parse(sqlText(e, body)))
  .map(({ term, meaning, topic, source_url }, i) => ({ id: `g${i}`, term, meaning, topic, source_url: source_url ?? null }));
const PATTERNS = [
  { id: "a1e40000-0000-4000-8300-000000000001", title: "Cloverleaf barrel pattern (right barrel first)", discipline: "barrel", organization: "NBHA", official_url: "https://www.nbha.com/",
    steps: ["Walk in and line up straight for the first barrel, the one on your right.", "Cross the timer line and ride toward a spot a little to the left of the right barrel, leaving room for the pocket.",
      "Sit down and ask your horse to rate as you reach the barrel.", "Turn right around the first barrel in one smooth circle.", "Look across to the second barrel and ride straight to it.",
      "Turn left around the second barrel.", "Look up the arena and ride to the third barrel at the far end.", "Turn left around the third barrel.", "Ride straight home down the middle and back across the timer line."],
    notes: "The left-first pattern is the mirror image: left, then right, then right. Barrel placement and rules are set by each association; check its rulebook.",
    file_path: null, file_name: null, file_shared: false, status: "published", mine: false, author_name: "HorseGPT", barn_id: null, barn_name: null, hidden: false, created_at: ago(200) },
  { id: "a1e40000-0000-4000-8300-000000000002", title: "Figure-eight warm-up", discipline: "other", organization: null, official_url: null,
    steps: ["Pick two cones or markers about 20 to 30 strides apart.", "Walk a circle to the left around the first marker.", "Straighten for a few strides as you cross the middle.", "Change bend and walk a circle to the right around the second marker."],
    notes: "A HorseGPT warm-up exercise to help your horse bend both ways. Not an official pattern.",
    file_path: null, file_name: null, file_shared: false, status: "published", mine: false, author_name: "HorseGPT", barn_id: null, barn_name: null, hidden: false, created_at: ago(200) },
  { id: "70000000-0000-4000-8000-000000000003", title: "Training Level Test 1 (my notes)", discipline: "dressage", organization: "USDF", official_url: "https://www.usdf.org/",
    steps: ["Enter at a working trot and halt on the centerline. Salute.", "Proceed at a working trot and track left.", "Working trot circle at the far end, about 20 meters.", "Change rein across the diagonal.", "Free walk on a long rein across the diagonal.", "Medium walk, then working trot.", "Working canter circle on the left lead.", "Back to trot, then up the centerline to halt and salute."],
    notes: "My own memory aid. Always check the current official test sheet before a show.",
    file_path: `${ME}/pattern/ab12cd34-training-1-sheet.pdf`, file_name: "training-1-sheet.pdf", file_shared: false, status: "draft", mine: true, author_name: "Sample Rider", barn_id: null, barn_name: null, hidden: false, created_at: ago(30) },
];
const MY_COURSE = { id: "70000000-0000-4000-8000-000000000001", slug: "barn-rules-at-cedar-draw", title: "Barn rules at Cedar Draw", summary: "What every new boarder and young rider needs to know: gates, feeding times, the wash rack and the arena schedule.",
  topic: "safety", level: "beginner", sort: 100 };
const MY_LESSONS = [
  { id: "70000000-0000-4000-8200-000000000001", course_id: MY_COURSE.id, position: 1, slug: "gates-and-turnout", title: "Gates and turnout", minutes: 3, body: "Close every gate behind you, even if you are coming right back.\n\n- Chain the turnout gates twice.\n- Never lead two horses through a gate at once.", audio_path: `${ME}/audio/aa11-gates.m4a`, video_provider: null, video_key: null },
  { id: "70000000-0000-4000-8200-000000000002", course_id: MY_COURSE.id, position: 2, slug: "arena-schedule", title: "Arena schedule", minutes: 2, body: "Lessons have the arena on weekday evenings. Open riding is mornings and weekends.", audio_path: null, video_provider: "youtube", video_key: "dQw4w9WgXcQ" },
];
const VIDEOS = [
  { id: "71000000-0000-4000-8000-000000000001", title: "Slow work on the barrel pattern", about: "Walking and trotting the pattern to teach the shape of each turn. Shared by a member trainer.", topic: "barrel", provider: "youtube", video_key: "dQw4w9WgXcQ", file_path: null, status: "published", mine: false, author_name: "Jordan Sample", course_slug: "barrel-racing-basics", course_title: "Barrel racing basics", barn_id: null, barn_name: null, hidden: false, created_at: ago(50) },
  { id: "71000000-0000-4000-8000-000000000002", title: "Checking the digital pulse", about: "Where to feel the pulse at the back of the fetlock. Ask your vet to show you on your own horse too.", topic: "health", provider: "vimeo", video_key: "76979871", file_path: null, status: "published", mine: false, author_name: "Sample Equine Vet Clinic", course_slug: null, course_title: null, barn_id: null, barn_name: null, hidden: false, created_at: ago(90) },
  { id: "71000000-0000-4000-8000-000000000003", title: "Rio loading in the slant trailer", about: "Our practice session from Sunday.", topic: "safety", provider: "file", video_key: null, file_path: `${ME}/video/bb22-rio-loading.mp4`, status: "submitted", mine: true, author_name: "Sample Rider", course_slug: null, course_title: null, barn_id: null, barn_name: null, hidden: false, created_at: ago(6) },
];
const VOICE = [
  { id: "72000000-0000-4000-8000-000000000001", direction: "in", other_name: "Jordan Sample", other_member_no: 2103, title: "Sit deep before the first barrel", file_path: "80000000-0000-4000-8000-000000000903/voice/cc33-first-barrel.webm", seconds: 42, created_at: ago(3), played_at: null },
  { id: "72000000-0000-4000-8000-000000000002", direction: "in", other_name: "Jordan Sample", other_member_no: 2103, title: "Warm-up plan for Saturday", file_path: "80000000-0000-4000-8000-000000000903/voice/dd44-warmup.webm", seconds: 95, created_at: ago(40), played_at: ago(30) },
  { id: "72000000-0000-4000-8000-000000000003", direction: "out", other_name: "Casey Sample", other_member_no: 2102, title: "Nice run tonight, keep your eyes up", file_path: `${ME}/voice/ee55-nice-run.webm`, seconds: 18, created_at: ago(20), played_at: ago(18) },
];

// ---- per-member state (progress and quiz tries) ----
const progress = new Map([["a1e40000-0000-4000-8200-000000000011", { done: true, opened: ago(26) }], ["a1e40000-0000-4000-8200-000000000012", { done: true, opened: ago(25) }],
  ["a1e40000-0000-4000-8200-000000000013", { done: false, opened: ago(24) }], ["a1e40000-0000-4000-8200-000000000031", { done: true, opened: ago(70) }]]);
const attempts = [{ id: "73000000-0000-4000-8000-000000000001", quiz_id: "a1e40000-0000-4000-8100-000000000003", answers: [0, 1, 1, 0, 1], created_at: ago(60) }];

let mode = "normal";
const MISSING = Symbol("missing");
const FAIL = Symbol("fail");
const NAMES = new Set(["learn_courses_list", "learn_continue", "learn_course_get", "learn_lessons_list", "learn_lesson_get", "learn_progress_set",
  "learn_quiz_get", "learn_quiz_submit", "learn_attempt_get", "learn_questions_for_editor", "learn_question_add", "learn_question_delete",
  "glossary_search", "learn_patterns_list", "learn_pattern_get", "learn_videos_list", "learn_video_get", "learn_voice_list", "learn_voice_send",
  "learn_voice_played", "learn_review_queue", "learn_admin_set"]);

const allCourses = () => [...COURSES.map((c) => ({ ...c, status: "published", mine: false, author_name: "HorseGPT", barn_id: null, barn_name: null })),
  { ...MY_COURSE, status: "draft", mine: true, author_name: "Sample Rider", barn_id: "10000000-0000-4000-8000-000000000001", barn_name: "Cedar Draw Performance Horses" }];
const allLessons = () => [...LESSONS, ...MY_LESSONS];
const lessonsOf = (courseId) => allLessons().filter((l) => l.course_id === courseId).sort((a, b) => a.position - b.position);
const quizOf = (courseId) => QUIZZES.find((q) => q.course_id === courseId) ?? null;
const scoreOf = (a) => {
  const qs = QUESTIONS.filter((q) => q.quiz_id === a.quiz_id).sort((x, y) => x.position - y.position);
  return { score: qs.filter((q, i) => a.answers[i] === q.answer).length, total: qs.length, qs };
};
const best = (quizId) => attempts.filter((a) => a.quiz_id === quizId).map(scoreOf).sort((x, y) => y.score - x.score)[0] ?? null;

function rpc(name, b) {
  if (!NAMES.has(name)) return undefined;
  if (mode === "missing") return MISSING;
  if (mode === "fail" && !["learn_progress_set", "learn_voice_played", "learn_review_queue"].includes(name)) return FAIL;
  const empty = mode === "empty";
  switch (name) {
    case "learn_courses_list": {
      if (empty) return [];
      return allCourses().filter((c) => !b.p_topic || c.topic === b.p_topic).map((c) => {
        const ls = lessonsOf(c.id);
        const opened = ls.map((l) => progress.get(l.id)?.opened).filter(Boolean).sort().at(-1) ?? null;
        return { id: c.id, slug: c.slug, title: c.title, summary: c.summary, topic: c.topic, level: c.level, status: c.status, mine: c.mine, author_name: c.author_name,
          lesson_count: ls.length, done_count: ls.filter((l) => progress.get(l.id)?.done).length, minutes: ls.reduce((s, l) => s + l.minutes, 0), last_opened_at: opened };
      }).sort((x, y) => Number(y.mine) - Number(x.mine));
    }
    case "learn_continue": {
      if (empty) return [];
      return allCourses().map((c) => {
        const ls = lessonsOf(c.id);
        const opened = ls.map((l) => progress.get(l.id)?.opened).filter(Boolean).sort().at(-1);
        const next = ls.find((l) => !progress.get(l.id)?.done);
        const done = ls.filter((l) => progress.get(l.id)?.done).length;
        return opened && next ? { course_slug: c.slug, course_title: c.title, lesson_slug: next.slug, lesson_title: next.title, lesson_position: next.position, lesson_count: ls.length, done_count: done, opened_at: opened } : null;
      }).filter(Boolean).sort((x, y) => y.opened_at.localeCompare(x.opened_at)).slice(0, b.p_limit ?? 3);
    }
    case "learn_course_get": {
      const c = allCourses().find((x) => x.slug === b.p_slug);
      if (!c) return [];
      const q = quizOf(c.id);
      const bs = q ? best(q.id) : null;
      return [{ ...c, can_edit: c.mine, hidden: false, quiz_id: q?.id ?? null, quiz_questions: q ? QUESTIONS.filter((x) => x.quiz_id === q.id).length : 0,
        best_score: bs?.score ?? null, best_total: bs?.total ?? null, created_at: ago(300) }];
    }
    case "learn_lessons_list":
      return lessonsOf(b.p_course).map((l) => ({ id: l.id, slug: l.slug, position: l.position, title: l.title, minutes: l.minutes, has_audio: Boolean(l.audio_path),
        has_video: Boolean(l.video_key), done: Boolean(progress.get(l.id)?.done), opened: progress.has(l.id) }));
    case "learn_lesson_get": {
      const c = allCourses().find((x) => x.slug === b.p_course_slug);
      if (!c) return [];
      const ls = lessonsOf(c.id);
      const i = ls.findIndex((l) => l.slug === b.p_lesson_slug);
      if (i < 0) return [];
      const l = ls[i];
      return [{ ...l, course_slug: c.slug, course_title: c.title, done: Boolean(progress.get(l.id)?.done), lesson_number: i + 1, lesson_count: ls.length,
        prev_slug: ls[i - 1]?.slug ?? null, prev_title: ls[i - 1]?.title ?? null, next_slug: ls[i + 1]?.slug ?? null, next_title: ls[i + 1]?.title ?? null,
        can_edit: c.mine, quiz_id: quizOf(c.id)?.id ?? null }];
    }
    case "learn_progress_set": {
      const cur = progress.get(b.p_lesson) ?? { done: false };
      progress.set(b.p_lesson, { opened: new Date().toISOString(), done: b.p_done === null || b.p_done === undefined ? cur.done : Boolean(b.p_done) });
      return null;
    }
    case "learn_quiz_get": {
      const q = QUIZZES.find((x) => x.id === b.p_quiz);
      if (!q) return [];
      const c = COURSES.find((x) => x.id === q.course_id);
      const bs = best(q.id);
      return [{ ...q, course_slug: c?.slug ?? null, course_title: c?.title ?? null,
        questions: QUESTIONS.filter((x) => x.quiz_id === q.id).sort((x, y) => x.position - y.position).map(({ id, position, prompt, choices }) => ({ id, position, prompt, choices })),
        best_score: bs?.score ?? null, best_total: bs?.total ?? null, attempts: attempts.filter((a) => a.quiz_id === q.id).length }];
    }
    case "learn_quiz_submit": {
      const a = { id: randomUUID(), quiz_id: b.p_quiz, answers: b.p_answers ?? [], created_at: new Date().toISOString() };
      attempts.push(a);
      return a.id;
    }
    case "learn_attempt_get": {
      const a = attempts.find((x) => x.id === b.p_attempt);
      if (!a) return [];
      const s = scoreOf(a);
      return [{ quiz_id: a.quiz_id, score: s.score, total: s.total, created_at: a.created_at,
        results: s.qs.map((q, i) => ({ position: i + 1, prompt: q.prompt, choices: q.choices, chosen: a.answers[i] ?? -1, correct: q.answer, explanation: q.explanation })) }];
    }
    case "learn_questions_for_editor": return b.p_course === MY_COURSE.id ? [{ id: "74000000-0000-4000-8000-000000000001", position: 1, prompt: "Who closes a gate you opened?", choices: ["You do, every time", "The next person"], answer: 0, explanation: "" }] : [];
    case "learn_question_add": return randomUUID();
    case "learn_question_delete": case "learn_admin_set": case "learn_voice_played": return null;
    case "glossary_search": {
      if (empty) return [];
      const q = String(b.p_q ?? "").toLowerCase();
      return GLOSSARY.filter((t) => (!b.p_topic || t.topic === b.p_topic) && (!b.p_letter || t.term[0].toUpperCase() === b.p_letter)
        && (!q || t.term.toLowerCase().includes(q) || t.meaning.toLowerCase().includes(q))).sort((x, y) => x.term.localeCompare(y.term));
    }
    case "learn_patterns_list":
      return empty ? [] : PATTERNS.filter((p) => !b.p_discipline || p.discipline === b.p_discipline).map((p) => ({ id: p.id, title: p.title, discipline: p.discipline,
        organization: p.organization, official_url: p.official_url, step_count: p.steps.length, status: p.status, mine: p.mine, author_name: p.author_name, has_file: Boolean(p.file_path), created_at: p.created_at }))
        .sort((x, y) => Number(y.mine) - Number(x.mine));
    case "learn_pattern_get": return PATTERNS.filter((p) => p.id === b.p_id);
    case "learn_videos_list":
      return empty ? [] : VIDEOS.filter((v) => !b.p_topic || v.topic === b.p_topic).map(({ file_path, barn_id, barn_name, hidden, ...v }) => v).sort((x, y) => Number(y.mine) - Number(x.mine));
    case "learn_video_get": return VIDEOS.filter((v) => v.id === b.p_id);
    case "learn_voice_list": return empty ? [] : VOICE;
    case "learn_voice_send": return randomUUID();
    case "learn_review_queue": return [];
    default: return undefined;
  }
}

// A short, quiet WAV tone so the audio players have something to load.
function sampleWav(seconds = 3) {
  const rate = 8000, n = rate * seconds, buf = Buffer.alloc(44 + n);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n, 4); buf.write("WAVE", 8); buf.write("fmt ", 12); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate, 28); buf.writeUInt16LE(1, 32);
  buf.writeUInt16LE(8, 34); buf.write("data", 36); buf.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) buf[44 + i] = 128 + Math.round(6 * Math.sin((2 * Math.PI * 220 * i) / rate));
  return buf;
}

export function route(req, res, url, body, send) {
  if (url.pathname === "/__w5learn") { mode = url.searchParams.get("mode") ?? "normal"; send(res, 200, { mode }); return true; }
  if (url.pathname === "/storage/v1/object/sign/learn-media") {
    send(res, 200, (body.paths ?? []).map((p) => ({ path: p, signedURL: `/learn-sample/${encodeURIComponent(p.split("/").pop())}`, error: null })));
    return true;
  }
  if (url.pathname.startsWith("/storage/v1/learn-sample/")) {
    const name = decodeURIComponent(url.pathname.split("/").pop());
    if (/\.(webm|m4a|mp3|wav|ogg)$/i.test(name)) { res.writeHead(200, { "Content-Type": "audio/wav", "Access-Control-Allow-Origin": "*" }); res.end(sampleWav()); return true; }
    res.writeHead(404, { "Access-Control-Allow-Origin": "*" }); res.end(); return true;
  }
  if (url.pathname.startsWith("/storage/v1/object/learn-media/")) { send(res, 200, { Key: url.pathname }); return true; }
  if (/^\/rest\/v1\/learn_(courses|lessons|patterns|videos|voice_notes)$/.test(url.pathname)) {
    if (mode === "fail") { send(res, 500, { code: "XX000", message: "sample failure" }); return true; }
    const row = { id: randomUUID(), slug: "sample-new-course", ...(Array.isArray(body) ? body[0] : body) };
    send(res, req.method === "DELETE" ? 204 : 201, req.method === "DELETE" ? undefined : (req.headers.accept ?? "").includes("vnd.pgrst.object") ? row : [row]);
    return true;
  }
  if (url.pathname.startsWith("/rest/v1/rpc/")) {
    const out = rpc(url.pathname.slice("/rest/v1/rpc/".length), body);
    if (out === undefined) return false;
    if (out === MISSING) send(res, 404, { code: "PGRST202", message: "Could not find the function (sample: not built yet)" });
    else if (out === FAIL) send(res, 500, { code: "XX000", message: "sample failure" });
    else send(res, 200, out);
    return true;
  }
  return false;
}
