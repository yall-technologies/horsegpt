import "server-only";
import { cache } from "react";
import { cleanSteps, isArena, type ArenaKind, type Step } from "@/lib/learn/arena";
import { courseProgress, type CourseProgress } from "@/lib/learn/course";
import { isLevel, matchesSearch, type Level, type VideoProvider } from "@/lib/learn/video";
import { db } from "./db";
import { isMissing, type Loaded } from "./safe";

// Learn: training videos, courses, quizzes, news feeds and arena patterns. Tables (horsegpt schema), from
// supabase/migrations/20261216310000_horsegpt_learning.sql:
//   learn_videos (id, provider, video_key, title, discipline, level, tags, notes, added_by, hidden_at, created_at)
//   learn_video_saves (user_id, video_id)
//   learn_courses (id, slug, title, summary, discipline, level, sort, published) + learn_lessons (id, course_id, position, title, body, video_url, minutes)
//   learn_lesson_progress (user_id, lesson_id, course_id, opened_at, done_at)
//   learn_quizzes (id, slug, title, summary, discipline, sort, published) + learn_quiz_questions (id, quiz_id, position, prompt, choices)
//   learn_quiz_attempts (id, user_id, quiz_id, answers, score, total, created_at); function learn_quiz_submit(p_quiz, p_answers)
//   learn_feeds (id, title, url, kind, discipline, active, last_checked_at, last_status)
//   learn_patterns (id, owner_id, title, arena, discipline, notes, steps, shared, updated_at)
// Reads return { rows, state }: "missing" (table not there yet: screens say "not switched on yet"), "error", or "ok".

export type Done = { ok: true; id: string } | { ok: false; error: string };
const SIGN_IN = "Sign in again to save.";
const NOT_ON = "This part of Learn isn't switched on yet. Nothing was lost: try again later.";
const FAILED = "That didn't save. Check your signal and try again.";
function failed(e: { code?: string; message?: string } | null, where: string): { ok: false; error: string } {
  if (!isMissing(e)) console.error(`[learn data] ${where}:`, e?.message ?? e);
  return { ok: false, error: isMissing(e) ? NOT_ON : FAILED };
}
function state(e: { code?: string; message?: string } | null, where: string): Loaded<never>["state"] {
  if (!e) return "ok";
  if (isMissing(e)) return "missing";
  console.error(`[learn data] ${where}:`, e.message ?? e);
  return "error";
}
const uuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

// ---------------------------------------------------------------- videos
export type Video = {
  id: string; provider: VideoProvider; key: string; title: string; discipline: string | null; level: Level; tags: string[];
  notes: string | null; mine: boolean; saved: boolean; hidden: boolean; createdAt: string;
};
type VideoRow = { id: string; provider: VideoProvider; video_key: string; title: string; discipline: string | null; level: string; tags: string[] | null;
  notes: string | null; added_by: string; hidden_at: string | null; created_at: string };
const VIDEO_COLS = "id,provider,video_key,title,discipline,level,tags,notes,added_by,hidden_at,created_at";

const mySaves = cache(async (): Promise<Set<string>> => {
  const { sb, userId } = await db();
  if (!userId) return new Set();
  const { data } = await sb.from("learn_video_saves").select("video_id").eq("user_id", userId).limit(2000);
  return new Set(((data ?? []) as { video_id: string }[]).map((r) => r.video_id));
});

function toVideo(r: VideoRow, me: string | null, saves: Set<string>): Video {
  return { id: r.id, provider: r.provider, key: r.video_key, title: r.title, discipline: r.discipline, level: isLevel(r.level) ? r.level : "all",
    tags: r.tags ?? [], notes: r.notes, mine: r.added_by === me, saved: saves.has(r.id), hidden: Boolean(r.hidden_at), createdAt: r.created_at };
}

export type VideoFilter = { q?: string; discipline?: string; level?: string; saved?: boolean; mine?: boolean };

/** Newest first. Search runs over title, discipline, tags and notes. */
export async function listVideos(f: VideoFilter = {}): Promise<Loaded<Video> & { total: number }> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok", total: 0 };
  let q = sb.from("learn_videos").select(VIDEO_COLS);
  if (f.discipline) q = q.eq("discipline", f.discipline);
  if (f.level && isLevel(f.level)) q = q.eq("level", f.level);
  if (f.mine) q = q.eq("added_by", userId);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(500);
  const st = state(error, "listVideos");
  if (st !== "ok") return { rows: [], state: st, total: 0 };
  const saves = await mySaves();
  let rows = ((data ?? []) as VideoRow[]).map((r) => toVideo(r, userId, saves)).filter((v) => !v.hidden || v.mine);
  const total = rows.length;
  if (f.saved) rows = rows.filter((v) => v.saved);
  if (f.q) rows = rows.filter((v) => matchesSearch(v, f.q!));
  return { rows, state: "ok", total };
}

export async function getVideo(id: string): Promise<{ video: Video | null; state: Loaded<never>["state"] }> {
  if (!uuid(id)) return { video: null, state: "ok" };
  const { sb, userId } = await db();
  if (!userId) return { video: null, state: "ok" };
  const { data, error } = await sb.from("learn_videos").select(VIDEO_COLS).eq("id", id).maybeSingle();
  const st = state(error, "getVideo");
  if (st !== "ok" || !data) return { video: null, state: st };
  return { video: toVideo(data as VideoRow, userId, await mySaves()), state: "ok" };
}

export type VideoInput = { provider: VideoProvider; key: string; title: string; discipline: string | null; level: Level; tags: string[]; notes: string | null };

export async function addVideo(v: VideoInput): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: SIGN_IN };
  const { data: had } = await sb.from("learn_videos").select("id").eq("provider", v.provider).eq("video_key", v.key).maybeSingle();
  if (had) return { ok: false, error: "That video is already in the library." };
  const { data, error } = await sb.from("learn_videos").insert({
    provider: v.provider, video_key: v.key, title: v.title, discipline: v.discipline, level: v.level, tags: v.tags, notes: v.notes, added_by: userId,
  }).select("id").single();
  if (error?.code === "23505") return { ok: false, error: "That video is already in the library." };
  if (error || !data) return failed(error, "addVideo");
  return { ok: true, id: (data as { id: string }).id };
}

export async function updateVideo(id: string, v: Omit<VideoInput, "provider" | "key">): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: SIGN_IN };
  const { data, error } = await sb.from("learn_videos").update({ title: v.title, discipline: v.discipline, level: v.level, tags: v.tags, notes: v.notes, updated_at: new Date().toISOString() })
    .eq("id", id).select("id");
  if (error) return failed(error, "updateVideo");
  if (!data?.length) return { ok: false, error: "Only the person who added a video can change it." };
  return { ok: true, id };
}

export async function deleteVideo(id: string): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: SIGN_IN };
  const { data, error } = await sb.from("learn_videos").delete().eq("id", id).select("id");
  if (error) return failed(error, "deleteVideo");
  if (!data?.length) return { ok: false, error: "Only the person who added a video can remove it." };
  return { ok: true, id };
}

export async function hideVideo(id: string): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: SIGN_IN };
  const { data, error } = await sb.from("learn_videos").update({ hidden_at: new Date().toISOString() }).eq("id", id).select("id");
  if (error) return failed(error, "hideVideo");
  if (!data?.length) return { ok: false, error: "Only an admin can hide this video." };
  return { ok: true, id };
}

export async function setVideoSaved(id: string, on: boolean): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: SIGN_IN };
  const { error } = on
    ? await sb.from("learn_video_saves").upsert({ user_id: userId, video_id: id }, { onConflict: "user_id,video_id", ignoreDuplicates: true })
    : await sb.from("learn_video_saves").delete().eq("user_id", userId).eq("video_id", id);
  if (error) return failed(error, "setVideoSaved");
  return { ok: true, id };
}

// ---------------------------------------------------------------- courses
export type Lesson = { id: string; courseId: string; position: number; title: string; body: string; videoUrl: string | null; minutes: number; done: boolean };
export type Course = { id: string; slug: string; title: string; summary: string; discipline: string | null; level: string; lessons: Lesson[]; progress: CourseProgress };
type CourseRow = { id: string; slug: string; title: string; summary: string; discipline: string | null; level: string };
type LessonRow = { id: string; course_id: string; position: number; title: string; body?: string; video_url: string | null; minutes: number };
type ProgRow = { lesson_id: string; course_id: string; opened_at: string; done_at: string | null };

async function loadCourses(slug?: string, withBody = false): Promise<Loaded<Course>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  let cq = sb.from("learn_courses").select("id,slug,title,summary,discipline,level").eq("published", true);
  if (slug) cq = cq.eq("slug", slug);
  const { data: cs, error } = await cq.order("sort").order("title").limit(200);
  const st = state(error, "loadCourses");
  if (st !== "ok") return { rows: [], state: st };
  const courses = (cs ?? []) as CourseRow[];
  if (!courses.length) return { rows: [], state: "ok" };
  const ids = courses.map((c) => c.id);
  const [{ data: ls, error: le }, { data: ps, error: pe }] = await Promise.all([
    sb.from("learn_lessons").select(`id,course_id,position,title,video_url,minutes${withBody ? ",body" : ""}`).in("course_id", ids).order("position").limit(2000),
    sb.from("learn_lesson_progress").select("lesson_id,course_id,opened_at,done_at").eq("user_id", userId).in("course_id", ids).limit(2000),
  ]);
  const st2 = state(le ?? pe, "loadCourses lessons");
  if (st2 !== "ok") return { rows: [], state: st2 };
  const lessons = (ls ?? []) as unknown as LessonRow[];
  const prog = (ps ?? []) as ProgRow[];
  const done = new Set(prog.filter((p) => p.done_at).map((p) => p.lesson_id));
  const rows = courses.map((c) => {
    const mine = lessons.filter((l) => l.course_id === c.id).sort((a, b) => a.position - b.position)
      .map((l) => ({ id: l.id, courseId: l.course_id, position: l.position, title: l.title, body: l.body ?? "", videoUrl: l.video_url, minutes: l.minutes, done: done.has(l.id) }));
    const progress = courseProgress(mine, prog.filter((p) => p.course_id === c.id).map((p) => ({ lessonId: p.lesson_id, openedAt: p.opened_at, doneAt: p.done_at })));
    return { ...c, lessons: mine, progress };
  });
  return { rows, state: "ok" };
}

export const listCourses = cache(async () => loadCourses());
export const getCourse = cache(async (slug: string, withBody = false) => {
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) return { course: null, state: "ok" as const };
  const r = await loadCourses(slug, withBody);
  return { course: r.rows[0] ?? null, state: r.state };
});

/** Records that the member opened a lesson (for "pick up where you left off"). Keeps any done mark. */
export async function markLessonOpened(lessonId: string, courseId: string): Promise<void> {
  const { sb, userId } = await db();
  if (!userId) return;
  const { data } = await sb.from("learn_lesson_progress").select("lesson_id").eq("user_id", userId).eq("lesson_id", lessonId).maybeSingle();
  const now = new Date().toISOString();
  const { error } = data
    ? await sb.from("learn_lesson_progress").update({ opened_at: now }).eq("user_id", userId).eq("lesson_id", lessonId)
    : await sb.from("learn_lesson_progress").insert({ user_id: userId, lesson_id: lessonId, course_id: courseId, opened_at: now });
  if (error && !isMissing(error)) console.error("[learn data] markLessonOpened:", error.message);
}

export async function setLessonDone(lessonId: string, courseId: string, done: boolean): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: SIGN_IN };
  const now = new Date().toISOString();
  const { error } = await sb.from("learn_lesson_progress").upsert(
    { user_id: userId, lesson_id: lessonId, course_id: courseId, opened_at: now, done_at: done ? now : null }, { onConflict: "user_id,lesson_id" });
  if (error) return failed(error, "setLessonDone");
  return { ok: true, id: lessonId };
}

export async function resetCourse(courseId: string): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: SIGN_IN };
  const { error } = await sb.from("learn_lesson_progress").delete().eq("user_id", userId).eq("course_id", courseId);
  if (error) return failed(error, "resetCourse");
  return { ok: true, id: courseId };
}

// ---------------------------------------------------------------- quizzes
export type Attempt = { id: string; score: number; total: number; createdAt: string };
export type Quiz = { id: string; slug: string; title: string; summary: string; discipline: string | null; count: number; attempts: Attempt[] };
export type Question = { id: string; position: number; prompt: string; choices: string[] };

export const listQuizzes = cache(async (): Promise<Loaded<Quiz>> => {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const { data, error } = await sb.from("learn_quizzes").select("id,slug,title,summary,discipline").eq("published", true).order("sort").order("title").limit(200);
  const st = state(error, "listQuizzes");
  if (st !== "ok") return { rows: [], state: st };
  const qs = (data ?? []) as { id: string; slug: string; title: string; summary: string; discipline: string | null }[];
  if (!qs.length) return { rows: [], state: "ok" };
  const ids = qs.map((q) => q.id);
  const [{ data: qq }, { data: at, error: ae }] = await Promise.all([
    sb.from("learn_quiz_questions").select("quiz_id").in("quiz_id", ids).limit(5000),
    sb.from("learn_quiz_attempts").select("id,quiz_id,score,total,created_at").eq("user_id", userId).in("quiz_id", ids).order("created_at", { ascending: false }).limit(1000),
  ]);
  if (ae && !isMissing(ae)) return { rows: [], state: "error" };
  const counts = new Map<string, number>();
  for (const r of (qq ?? []) as { quiz_id: string }[]) counts.set(r.quiz_id, (counts.get(r.quiz_id) ?? 0) + 1);
  const atts = (at ?? []) as { id: string; quiz_id: string; score: number; total: number; created_at: string }[];
  return {
    rows: qs.map((q) => ({ ...q, count: counts.get(q.id) ?? 0,
      attempts: atts.filter((a) => a.quiz_id === q.id).map((a) => ({ id: a.id, score: a.score, total: a.total, createdAt: a.created_at })) })),
    state: "ok",
  };
});

export async function getQuiz(slug: string): Promise<{ quiz: Quiz | null; questions: Question[]; state: Loaded<never>["state"] }> {
  const all = await listQuizzes();
  const quiz = all.rows.find((q) => q.slug === slug) ?? null;
  if (!quiz) return { quiz: null, questions: [], state: all.state };
  const { sb } = await db();
  const { data, error } = await sb.from("learn_quiz_questions").select("id,position,prompt,choices").eq("quiz_id", quiz.id).order("position").limit(100);
  const st = state(error, "getQuiz");
  return { quiz, questions: st === "ok" ? ((data ?? []) as Question[]) : [], state: st };
}

export type Marked = { score: number; total: number; items: { questionId: string; picked: number; answer: number; explanation: string }[] };

export async function submitQuiz(quizId: string, answers: number[]): Promise<{ ok: true; result: Marked } | { ok: false; error: string }> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: SIGN_IN };
  const { data, error } = await sb.rpc("learn_quiz_submit", { p_quiz: quizId, p_answers: answers });
  if (error) {
    if (/HG_ANSWER_ALL/.test(error.message ?? "")) return { ok: false, error: "Answer every question first." };
    return failed(error, "submitQuiz");
  }
  const rows = (data ?? []) as { score: number; total: number; question_id: string; picked: number | null; answer_index: number; explanation: string }[];
  if (!rows.length) return { ok: false, error: FAILED };
  return { ok: true, result: { score: rows[0].score, total: rows[0].total,
    items: rows.map((r) => ({ questionId: r.question_id, picked: r.picked ?? -1, answer: r.answer_index, explanation: r.explanation })) } };
}

// ---------------------------------------------------------------- feeds
export type FeedKind = "news" | "magazine" | "podcast";
export type Feed = { id: string; title: string; url: string; kind: FeedKind; discipline: string | null; active: boolean; lastCheckedAt: string | null; lastStatus: string | null };
type FeedRow = { id: string; title: string; url: string; kind: FeedKind; discipline: string | null; active: boolean; last_checked_at: string | null; last_status: string | null };
const toFeed = (r: FeedRow): Feed => ({ id: r.id, title: r.title, url: r.url, kind: r.kind, discipline: r.discipline, active: r.active, lastCheckedAt: r.last_checked_at, lastStatus: r.last_status });

/** Active feeds for members; every feed for admins (all=true; row security still decides). */
export async function listFeeds(all = false): Promise<Loaded<Feed>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  let q = sb.from("learn_feeds").select("id,title,url,kind,discipline,active,last_checked_at,last_status");
  if (!all) q = q.eq("active", true);
  const { data, error } = await q.order("title").limit(200);
  const st = state(error, "listFeeds");
  return { rows: st === "ok" ? ((data ?? []) as FeedRow[]).map(toFeed) : [], state: st };
}

export type FeedInput = { title: string; url: string; kind: FeedKind; discipline: string | null; active: boolean };
export async function addFeed(f: FeedInput): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: SIGN_IN };
  const { data, error } = await sb.from("learn_feeds").insert({ ...f, created_by: userId }).select("id").single();
  if (error?.code === "23505") return { ok: false, error: "That feed is already on the list." };
  if (error?.code === "42501" || /row-level security/.test(error?.message ?? "")) return { ok: false, error: "Only admins can add feeds." };
  if (error || !data) return failed(error, "addFeed");
  return { ok: true, id: (data as { id: string }).id };
}
export async function updateFeed(id: string, patch: Partial<FeedInput> & { last_checked_at?: string; last_status?: string }): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: SIGN_IN };
  const { data, error } = await sb.from("learn_feeds").update(patch).eq("id", id).select("id");
  if (error) return failed(error, "updateFeed");
  if (!data?.length) return { ok: false, error: "Only admins can change feeds." };
  return { ok: true, id };
}
export async function deleteFeed(id: string): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: SIGN_IN };
  const { data, error } = await sb.from("learn_feeds").delete().eq("id", id).select("id");
  if (error) return failed(error, "deleteFeed");
  if (!data?.length) return { ok: false, error: "Only admins can remove feeds." };
  return { ok: true, id };
}

// ---------------------------------------------------------------- patterns
export type Pattern = { id: string; title: string; arena: ArenaKind; discipline: string | null; notes: string | null; steps: Step[]; shared: boolean; sample: boolean; mine: boolean; updatedAt: string };
type PatternRow = { id: string; owner_id: string | null; title: string; arena: string; discipline: string | null; notes: string | null; steps: unknown; shared: boolean; updated_at: string };
function toPattern(r: PatternRow, me: string | null): Pattern {
  const arena: ArenaKind = isArena(r.arena) ? r.arena : "dressage-20x40";
  return { id: r.id, title: r.title, arena, discipline: r.discipline, notes: r.notes, steps: cleanSteps(r.steps, arena), shared: r.shared,
    sample: r.owner_id === null, mine: r.owner_id === me, updatedAt: r.updated_at };
}
const PATTERN_COLS = "id,owner_id,title,arena,discipline,notes,steps,shared,updated_at";

export async function listPatterns(): Promise<Loaded<Pattern>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const { data, error } = await sb.from("learn_patterns").select(PATTERN_COLS).order("updated_at", { ascending: false }).limit(300);
  const st = state(error, "listPatterns");
  return { rows: st === "ok" ? ((data ?? []) as PatternRow[]).map((r) => toPattern(r, userId)) : [], state: st };
}
export async function getPattern(id: string): Promise<{ pattern: Pattern | null; state: Loaded<never>["state"] }> {
  if (!uuid(id)) return { pattern: null, state: "ok" };
  const { sb, userId } = await db();
  if (!userId) return { pattern: null, state: "ok" };
  const { data, error } = await sb.from("learn_patterns").select(PATTERN_COLS).eq("id", id).maybeSingle();
  const st = state(error, "getPattern");
  return { pattern: st === "ok" && data ? toPattern(data as PatternRow, userId) : null, state: st };
}
export type PatternInput = { title: string; arena: ArenaKind; discipline: string | null; notes: string | null; steps: Step[]; shared: boolean };
export async function savePattern(id: string | null, p: PatternInput): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: SIGN_IN };
  const row = { title: p.title, arena: p.arena, discipline: p.discipline, notes: p.notes, steps: p.steps, shared: p.shared, updated_at: new Date().toISOString() };
  if (!id) {
    const { data, error } = await sb.from("learn_patterns").insert({ ...row, owner_id: userId }).select("id").single();
    if (error || !data) return failed(error, "savePattern add");
    return { ok: true, id: (data as { id: string }).id };
  }
  const { data, error } = await sb.from("learn_patterns").update(row).eq("id", id).select("id");
  if (error) return failed(error, "savePattern");
  if (!data?.length) return { ok: false, error: "You can only change your own patterns. Make a copy instead." };
  return { ok: true, id };
}
export async function deletePattern(id: string): Promise<Done> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: SIGN_IN };
  const { data, error } = await sb.from("learn_patterns").delete().eq("id", id).select("id");
  if (error) return failed(error, "deletePattern");
  if (!data?.length) return { ok: false, error: "You can only remove your own patterns." };
  return { ok: true, id };
}
