// Dev-only Learn tables for scripts/mock-supabase.mjs (screenshots only; never used in production or CI).
// Our own reference content (courses, quizzes, sample patterns) comes from scripts/mock-learn-seed.json, a dump of
// what the migration seeds. Sample videos and feeds are labelled samples.
//   GET /__learn?mode=normal|empty|missing|fail&admin=0|1   switch the sample data / admin
//   GET /__feeds/<name>.xml                                  the test feeds in tests/fixtures/feeds
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { query } from "./mock-care.mjs";

const SEED = JSON.parse(readFileSync(new URL("./mock-learn-seed.json", import.meta.url), "utf8"));
const NAMES = ["learn_videos", "learn_video_saves", "learn_courses", "learn_lessons", "learn_lesson_progress", "learn_quizzes",
  "learn_quiz_questions", "learn_quiz_attempts", "learn_feeds", "learn_patterns"];
const OTHER = "00000000-0000-4000-8000-0000000000aa";
let t = {};
let mode = "normal";
let admin = false;
let base = "http://localhost:4011";
const ago = (d) => new Date(Date.now() - d * 86_400_000).toISOString();

function fill(userId) {
  t = Object.fromEntries(NAMES.map((n) => [n, []]));
  for (const k of ["learn_courses", "learn_lessons", "learn_quizzes", "learn_quiz_questions", "learn_patterns"]) t[k] = structuredClone(SEED[k]);
  if (mode === "empty") { t.learn_patterns = t.learn_patterns.filter((p) => p.owner_id === null); return; }
  const v = (provider, video_key, title, discipline, level, tags, notes, days, by = OTHER) =>
    t.learn_videos.push({ id: randomUUID(), provider, video_key, title, discipline, level, tags, notes, added_by: by, hidden_at: null, created_at: ago(days), updated_at: ago(days) });
  v("youtube", "aaaaaaaaaa1", "Sample: leading a young horse through a gate", "Groundwork", "beginner", ["young horse", "manners"], "Calm, clear steps. Good for first-time owners.", 1, userId);
  v("youtube", "aaaaaaaaaa2", "Sample: three-barrel pattern, slow-motion walkthrough", "Barrel racing", "beginner", ["pattern", "pockets"], null, 2);
  v("vimeo", "100000001", "Sample: free walk on a long rein", "Dressage", "intermediate", ["walk", "stretch"], null, 3);
  v("youtube", "aaaaaaaaaa3", "Sample: checking a hoof for heat and pulse", "Horse care", "all", ["hooves", "first aid"], "Shows where to feel the digital pulse.", 5);
  v("youtube", "aaaaaaaaaa4", "Sample: flying lead changes, step by step", "Reining", "advanced", ["lead changes"], null, 8);
  v("vimeo", "100000002", "Sample: ground poles for rhythm", "Hunter/jumper", "intermediate", ["poles", "rhythm"], null, 13);
  t.learn_video_saves.push({ user_id: userId, video_id: t.learn_videos[1].id, created_at: ago(1) });
  t.learn_video_saves.push({ user_id: userId, video_id: t.learn_videos[3].id, created_at: ago(1) });
  const safety = t.learn_courses.find((c) => c.slug === "barn-safety-basics");
  for (const l of t.learn_lessons.filter((x) => x.course_id === safety.id && x.position <= 2)) {
    t.learn_lesson_progress.push({ user_id: userId, lesson_id: l.id, course_id: safety.id, opened_at: ago(3 - l.position), done_at: ago(3 - l.position) });
  }
  const care = t.learn_quizzes.find((q) => q.slug === "horse-care-basics");
  t.learn_quiz_attempts.push({ id: randomUUID(), user_id: userId, quiz_id: care.id, answers: [], score: 7, total: 10, created_at: ago(4) });
  t.learn_feeds.push(
    { id: randomUUID(), title: "Sample Horse News", url: `${base}/__feeds/rss.xml`, kind: "news", discipline: "Horse care", active: true, last_checked_at: ago(0.1), last_status: "OK: 3 headlines", created_by: userId, created_at: ago(9) },
    { id: randomUUID(), title: "Sample Dressage Journal", url: `${base}/__feeds/atom.xml`, kind: "magazine", discipline: "Dressage", active: true, last_checked_at: ago(0.1), last_status: "OK: 2 headlines", created_by: userId, created_at: ago(9) },
    { id: randomUUID(), title: "Sample Barn Podcast", url: `${base}/__feeds/podcast.xml`, kind: "podcast", discipline: null, active: true, last_checked_at: ago(0.1), last_status: "OK: 2 headlines", created_by: userId, created_at: ago(9) },
  );
  t.learn_patterns.push({ id: randomUUID(), owner_id: userId, title: "My barrel warm-up", arena: "western", discipline: "Western", notes: null, shared: false, created_at: ago(2), updated_at: ago(2),
    steps: [{ at: "start", gait: "walk", movement: "Walk in on a loose rein" }, { at: "C1", gait: "jog", movement: "Jog a circle around cone 1" }, { at: "C2", gait: "lope", movement: "Lope a big circle right" }, { at: "C3", gait: "lope", movement: "Change leads, circle left" }, { at: "C4", gait: "stop", movement: "Stop and back" }] });
}

const one = (req) => String(req.headers.accept ?? "").includes("vnd.pgrst.object");
const QCOLS = ["id", "quiz_id", "position", "prompt", "choices"];

/** Handles /__learn, /__feeds and the learn_* tables. Returns true when it answered. */
export function learnRoute(req, res, url, body, send, userId) {
  base = `http://${req.headers.host ?? "localhost:4011"}`;
  if (!t.learn_videos) fill(userId);
  if (url.pathname === "/__learn") {
    mode = url.searchParams.get("mode") ?? mode;
    if (url.searchParams.has("admin")) admin = url.searchParams.get("admin") === "1";
    fill(userId);
    send(res, 200, { mode, admin });
    return true;
  }
  if (url.pathname.startsWith("/__feeds/")) {
    const name = url.pathname.slice("/__feeds/".length).replace(/[^a-z.]/g, "");
    try {
      const xml = readFileSync(new URL(`../tests/fixtures/feeds/${name}`, import.meta.url), "utf8");
      res.writeHead(200, { "Content-Type": "application/rss+xml" });
      res.end(xml);
    } catch { send(res, 404, { message: "no feed" }); }
    return true;
  }
  if (url.pathname === "/rest/v1/admins") {
    const row = admin ? { user_id: userId } : null;
    send(res, 200, one(req) ? row : row ? [row] : []);
    return true;
  }
  if (url.pathname === "/rest/v1/rpc/learn_quiz_submit") {
    if (mode === "missing") { send(res, 404, { code: "PGRST202", message: "Could not find the function horsegpt.learn_quiz_submit" }); return true; }
    const qs = t.learn_quiz_questions.filter((q) => q.quiz_id === body.p_quiz).sort((a, b) => a.position - b.position);
    const ans = body.p_answers ?? [];
    if (!qs.length || ans.length !== qs.length) { send(res, 400, { code: "22023", message: "HG_ANSWER_ALL" }); return true; }
    const score = qs.filter((q, i) => ans[i] === q.answer_index).length;
    const id = randomUUID();
    t.learn_quiz_attempts.push({ id, user_id: userId, quiz_id: body.p_quiz, answers: ans, score, total: qs.length, created_at: new Date().toISOString() });
    send(res, 200, qs.map((q, i) => ({ attempt_id: id, score, total: qs.length, question_id: q.id, picked: ans[i], answer_index: q.answer_index, explanation: q.explanation })));
    return true;
  }
  const table = url.pathname.slice("/rest/v1/".length);
  if (!url.pathname.startsWith("/rest/v1/") || !NAMES.includes(table)) return false;
  if (mode === "missing") { send(res, 404, { code: "PGRST205", message: `Could not find the table 'horsegpt.${table}' in the schema cache` }); return true; }
  if (mode === "fail") { send(res, 500, { code: "XX000", message: "sample failure" }); return true; }
  const rows = t[table];
  const visible = (r) => table === "learn_videos" ? (!r.hidden_at || r.added_by === userId || admin)
    : table === "learn_feeds" ? (r.active || admin)
    : table === "learn_patterns" ? (r.owner_id === null || r.shared || r.owner_id === userId)
    : ["learn_video_saves", "learn_lesson_progress", "learn_quiz_attempts"].includes(table) ? r.user_id === userId : true;
  const strip = (r) => table === "learn_quiz_questions" ? Object.fromEntries(QCOLS.map((k) => [k, r[k]])) : r;
  const mayChange = (r) => table === "learn_videos" ? (r.added_by === userId || admin) : table === "learn_patterns" ? (r.owner_id === userId || (r.owner_id === null && admin))
    : table === "learn_feeds" ? admin : ["learn_video_saves", "learn_lesson_progress"].includes(table) ? r.user_id === userId : false;
  if (req.method === "GET") {
    const out = query(rows.filter(visible), url.searchParams).map(strip);
    send(res, 200, one(req) ? out[0] ?? null : out);
    return true;
  }
  if (req.method === "POST") {
    if (table === "learn_feeds" && !admin) { send(res, 403, { code: "42501", message: "new row violates row-level security policy" }); return true; }
    const prefer = String(req.headers.prefer ?? "");
    const conflict = (url.searchParams.get("on_conflict") ?? "").split(",").filter(Boolean);
    const list = (Array.isArray(body) ? body : [body]).map((r) => ({ id: randomUUID(), created_at: new Date().toISOString(), ...r }));
    const out = [];
    for (const r of list) {
      if (table === "learn_videos" && rows.some((x) => x.provider === r.provider && x.video_key === r.video_key)) { send(res, 409, { code: "23505", message: "duplicate key" }); return true; }
      const hit = conflict.length ? rows.find((x) => conflict.every((k) => x[k] === r[k])) : null;
      if (hit) { if (!prefer.includes("ignore-duplicates")) Object.assign(hit, r, { id: hit.id }); out.push(hit); continue; }
      rows.push(r);
      out.push(r);
    }
    send(res, 201, one(req) ? out[0] : out);
    return true;
  }
  if (req.method === "PATCH") {
    const hit = query(rows.filter(visible), url.searchParams).filter(mayChange);
    for (const r of hit) Object.assign(r, body);
    send(res, 200, one(req) ? hit[0] ?? null : hit);
    return true;
  }
  if (req.method === "DELETE") {
    const hit = new Set(query(rows.filter(visible), url.searchParams).filter(mayChange));
    t[table] = rows.filter((r) => !hit.has(r));
    send(res, 200, [...hit]);
    return true;
  }
  return false;
}
