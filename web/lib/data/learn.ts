import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { LEARN_BUCKET } from "@/lib/learn-core";
import { saleTakesCards } from "@features/plans-billing/server";

// Learn: courses, lessons, progress, quizzes, glossary, patterns, videos and voice notes.
// Backend: migration 20261217030000_horsegpt_wave5_learn.sql (schema horsegpt, private bucket learn-media).
// Every read returns Loaded<T> ({ rows, state }): "missing" = not switched on yet, "error" = the call failed.

export type CourseRow = {
  id: string; slug: string; title: string; summary: string; topic: string; level: string; status: string; mine: boolean;
  author_name: string; lesson_count: number; done_count: number; minutes: number; last_opened_at: string | null;
};
export type ContinueRow = {
  course_slug: string; course_title: string; lesson_slug: string; lesson_title: string; lesson_position: number;
  lesson_count: number; done_count: number; opened_at: string;
};
export type Course = {
  id: string; slug: string; title: string; summary: string; topic: string; level: string; status: string; mine: boolean;
  can_edit: boolean; author_name: string; barn_id: string | null; barn_name: string | null; hidden: boolean;
  quiz_id: string | null; quiz_questions: number; best_score: number | null; best_total: number | null; created_at: string;
};
export type LessonRow = { id: string; slug: string; position: number; title: string; minutes: number; has_audio: boolean; has_video: boolean; done: boolean; opened: boolean; locked: boolean; preview: boolean };
export type Lesson = {
  id: string; course_id: string; course_slug: string; course_title: string; slug: string; position: number; title: string;
  minutes: number; body: string; audio_path: string | null; video_provider: "youtube" | "vimeo" | null; video_key: string | null;
  done: boolean; lesson_number: number; lesson_count: number; prev_slug: string | null; prev_title: string | null;
  next_slug: string | null; next_title: string | null; can_edit: boolean; quiz_id: string | null;
};
export type QuizQuestion = { id: string; position: number; prompt: string; choices: string[] };
export type Quiz = {
  id: string; title: string; summary: string; kind: string; course_slug: string | null; course_title: string | null;
  questions: QuizQuestion[]; best_score: number | null; best_total: number | null; attempts: number;
};
export type AttemptResult = { position: number; prompt: string; choices: string[]; chosen: number; correct: number; explanation: string };
export type Attempt = { quiz_id: string; score: number; total: number; created_at: string; results: AttemptResult[] };
export type EditorQuestion = { id: string; position: number; prompt: string; choices: string[]; answer: number; explanation: string };
export type GlossaryTerm = { id: string; term: string; meaning: string; topic: string; source_url: string | null };
export type PatternRow = {
  id: string; title: string; discipline: string; organization: string | null; official_url: string | null; step_count: number;
  status: string; mine: boolean; author_name: string; has_file: boolean; created_at: string;
};
export type Pattern = {
  id: string; title: string; discipline: string; organization: string | null; official_url: string | null; steps: string[];
  notes: string; file_path: string | null; file_name: string | null; file_shared: boolean; status: string; mine: boolean;
  author_name: string; barn_id: string | null; barn_name: string | null; hidden: boolean; created_at: string;
};
export type VideoRow = {
  id: string; title: string; about: string; topic: string; provider: "youtube" | "vimeo" | "file"; video_key: string | null;
  status: string; mine: boolean; author_name: string; course_slug: string | null; course_title: string | null; created_at: string;
};
export type Video = VideoRow & { file_path: string | null; barn_id: string | null; barn_name: string | null; hidden: boolean };
export type VoiceNote = {
  id: string; direction: "in" | "out"; other_name: string; other_member_no: number | null; title: string; file_path: string;
  seconds: number; created_at: string; played_at: string | null;
};
export type ReviewItem = { kind: "course" | "pattern" | "video"; id: string; title: string; author_name: string; created_at: string; link: string };
export type Paywall = {
  access: "free" | "paid" | "members"; price_cents: number | null; creator_id: string | null; creator_name: string | null;
  membership_cents: number | null; unlocked: boolean; bought: boolean; is_creator: boolean;
  /** Can it be bought by card now? Only asked when there is something to buy. */ takes_cards?: boolean;
};
export type PriceTag = { item_kind: "course" | "video"; item_id: string; access: "paid" | "members"; price_cents: number | null };
export type EarningsSummary = {
  sales: number; gross_cents: number; fee_cents: number; net_cents: number; pending_cents: number; available_cents: number;
  paid_out_cents: number; members: number; fee_bps: number; hold_days: number; payout_route: "member" | "parent"; test_only: boolean;
};
export type AffiliateSummary = {
  sales: number; earned_cents: number; pending_cents: number; available_cents: number; paid_out_cents: number;
  pool_bps: number; tier_bps: number[]; payout_route: "member" | "parent"; test_only: boolean;
};
export type EarningRow = {
  id: string; entry_kind: "sale" | "refund" | "chargeback"; source_kind: string; item_title: string; gross_cents: number;
  platform_fee_cents: number; net_cents: number; available_on: string; status: "pending" | "available" | "paid_out"; test_mode: boolean; created_at: string;
};
export type MyPrice = { item_kind: "course" | "video"; item_id: string; title: string; access: string; price_cents: number | null; sales: number; link: string };
export type CreatorPlan = { monthly_cents: number; blurb: string; active: boolean };
export type Barn = { barn_id: string; name: string };

const first = <T>(r: Loaded<T>) => ({ row: r.rows[0] ?? null, state: r.state });

export async function listCourses(topic?: string | null) {
  const sb = await supabaseServer();
  return loadRows<CourseRow>(sb.rpc("learn_courses_list", { p_topic: topic ?? null }));
}
export async function continueLearning(limit = 3) {
  const sb = await supabaseServer();
  return loadRows<ContinueRow>(sb.rpc("learn_continue", { p_limit: limit }));
}
export async function getCourse(slug: string) {
  const sb = await supabaseServer();
  return first(await loadRows<Course>(sb.rpc("learn_course_get", { p_slug: slug })));
}
export async function listLessons(courseId: string) {
  const sb = await supabaseServer();
  return loadRows<LessonRow>(sb.rpc("learn_lessons_list", { p_course: courseId }));
}
export async function getLesson(course: string, lesson: string) {
  const sb = await supabaseServer();
  return first(await loadRows<Lesson>(sb.rpc("learn_lesson_get", { p_course_slug: course, p_lesson_slug: lesson })));
}
export async function getQuiz(id: string) {
  const sb = await supabaseServer();
  return first(await loadRows<Quiz>(sb.rpc("learn_quiz_get", { p_quiz: id })));
}
export async function getAttempt(id: string) {
  const sb = await supabaseServer();
  return first(await loadRows<Attempt>(sb.rpc("learn_attempt_get", { p_attempt: id })));
}
export async function editorQuestions(courseId: string) {
  const sb = await supabaseServer();
  return loadRows<EditorQuestion>(sb.rpc("learn_questions_for_editor", { p_course: courseId }));
}
export async function searchGlossary(q: string, letter: string | null, topic: string | null) {
  const sb = await supabaseServer();
  return loadRows<GlossaryTerm>(sb.rpc("glossary_search", { p_q: q || null, p_letter: letter, p_topic: topic, p_limit: 600 }));
}
export async function listPatterns(discipline?: string | null) {
  const sb = await supabaseServer();
  return loadRows<PatternRow>(sb.rpc("learn_patterns_list", { p_discipline: discipline ?? null }));
}
export async function getPattern(id: string) {
  const sb = await supabaseServer();
  return first(await loadRows<Pattern>(sb.rpc("learn_pattern_get", { p_id: id })));
}
export async function listVideos(topic?: string | null) {
  const sb = await supabaseServer();
  return loadRows<VideoRow>(sb.rpc("learn_videos_list", { p_topic: topic ?? null }));
}
export async function getVideo(id: string) {
  const sb = await supabaseServer();
  return first(await loadRows<Video>(sb.rpc("learn_video_get", { p_id: id })));
}
export async function listVoiceNotes() {
  const sb = await supabaseServer();
  return loadRows<VoiceNote>(sb.rpc("learn_voice_list"));
}
export async function reviewQueue(isAdmin: boolean): Promise<Loaded<ReviewItem>> {
  if (!isAdmin) return { rows: [], state: "ok" };
  const sb = await supabaseServer();
  return loadRows<ReviewItem>(sb.rpc("learn_review_queue"));
}
// Farms and teams the member can share an item with (barn owner or team member).
export async function myBarns(): Promise<Barn[]> {
  const sb = await supabaseServer();
  const r = await loadRows<Barn>(sb.rpc("my_barns"));
  const seen = new Set<string>();
  return r.rows.filter((b) => b.barn_id && !seen.has(b.barn_id) && seen.add(b.barn_id)).map((b) => ({ barn_id: b.barn_id, name: b.name }));
}
// The member's own courses (to pick one for a new video).
export async function myCourses(): Promise<{ id: string; title: string }[]> {
  const r = await listCourses(null);
  return r.rows.filter((c) => c.mine).map((c) => ({ id: c.id, title: c.title }));
}

// Short-lived links for private files the member may open (storage rules decide).
export async function fileLinks(paths: (string | null | undefined)[]): Promise<Record<string, string>> {
  const list = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (!list.length) return {};
  try {
    const sb = await supabaseServer();
    const { data } = await sb.storage.from(LEARN_BUCKET).createSignedUrls(list, 3600);
    return Object.fromEntries((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string]));
  } catch {
    return {};
  }
}

// ---------- paid content ----------
export async function paywall(kind: "course" | "video", id: string) {
  const sb = await supabaseServer();
  const got = first(await loadRows<Paywall>(sb.rpc("learn_paywall", { p_kind: kind, p_id: id })));
  if (got.row && got.row.access !== "free" && !got.row.unlocked) got.row.takes_cards = await saleTakesCards(kind, id);
  return got;
}
// Every price on the site, as "course:<id>" / "video:<id>" -> tag (prices are visible to members), for the price chips on lists.
export async function priceTags(): Promise<Map<string, PriceTag>> {
  const sb = await supabaseServer();
  const r = await loadRows<PriceTag>(sb.from("learn_prices").select("item_kind, item_id, access, price_cents").limit(2000));
  return new Map(r.rows.map((p) => [`${p.item_kind}:${p.item_id}`, p]));
}
export async function earningsSummary() {
  const sb = await supabaseServer();
  return first(await loadRows<EarningsSummary>(sb.rpc("learn_my_earnings_summary")));
}
// Learn sales by people the member invited (any of 4 tiers): their share of the platform fee.
export async function affiliateSummary() {
  const sb = await supabaseServer();
  return first(await loadRows<AffiliateSummary>(sb.rpc("learn_my_affiliate_summary")));
}
export async function myEarnings(limit = 100) {
  const sb = await supabaseServer();
  return loadRows<EarningRow>(sb.rpc("learn_my_earnings", { p_limit: limit }));
}
export async function myPrices() {
  const sb = await supabaseServer();
  return loadRows<MyPrice>(sb.rpc("learn_my_prices"));
}
export async function myCreatorPlan(creatorId: string): Promise<CreatorPlan | null> {
  const sb = await supabaseServer();
  const r = await loadRows<CreatorPlan>(sb.from("learn_creator_plans").select("monthly_cents, blurb, active").eq("creator_id", creatorId).limit(1));
  return r.rows[0] ?? null;
}
