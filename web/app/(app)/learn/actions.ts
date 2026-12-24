"use server";
import { refusalCode } from "@core/data/said-words";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import {
  LIMITS, answersFromForm, courseHref, isDiscipline, isLevel, isTopic, isUuid, lessonHref, ownsPath, parseSteps, parseVideoUrl,
} from "@/lib/learn-core";
import { parseCents } from "@/lib/invoices";
import { withParam } from "@features/plans-billing";

export type FormState = { error?: string; ok?: string };

// Plain words for database refusals.
function friendly(message: string | undefined, fallback = "That didn't save. Check your signal and try again."): string {
  const m = message ?? "";
  if (/HG_RATE_LIMIT/.test(m)) return "You've added a lot today. You can add more tomorrow.";
  if (/HG_PUBLISH/.test(m)) return "Only a HorseGPT editor can share this with everyone. Ask for a check instead.";
  if (/HG_TEAM/.test(m)) return "You can only share with a farm or team you are on.";
  if (/HG_FILE/.test(m)) return "That file didn't upload properly. Pick it again and retry.";
  if (/HG_YOUTH_RULE/.test(m)) return "Riders under 18 only get voice notes from their own parent, or from friends under 18. A parent can't listen to voice notes yet, so send a message instead.";
  if (/HG_NO_MEMBER/.test(m)) return "No member has that number. Check it on their member card.";
  if (/HG_SELF/.test(m)) return "You can't send a voice note to yourself.";
  if (/HG_UNAVAILABLE/.test(m)) return "That member can't get voice notes right now.";
  if (/HG_LESSON_LIMIT/.test(m)) return "A course can have up to 60 lessons.";
  if (/HG_QUESTION_LIMIT/.test(m)) return "A quiz can have up to 20 questions.";
  if (/HG_EMPTY_QUIZ/.test(m)) return "This quiz has no questions yet.";
  if (/HG_NEEDS_LINK/.test(m)) return "Add the official link before publishing.";
  if (/HG_NOT_YOURS|row-level security|permission denied/i.test(m)) return "You can't change that.";
  if (/HG_NOT_FOUND/.test(m)) return "That isn't available any more.";
  if (/check constraint|violates/i.test(m)) return "Something in the form is too long or not allowed. Check it and try again.";
  return fallback;
}
const str = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);
const safeBack = (v: FormDataEntryValue | null, fallback = "/learn") => {
  const s = String(v ?? "");
  return s.startsWith("/learn") && !s.startsWith("//") && !s.includes("\\") ? s : fallback;
};

// ---------- progress ----------
export async function markOpened(lessonId: string) {
  if (!isUuid(lessonId)) return;
  const sb = await supabaseServer();
  await sb.rpc("learn_progress_set", { p_lesson: lessonId, p_done: null });
}

export async function setLessonDone(form: FormData) {
  const id = String(form.get("lesson_id") ?? "");
  const done = form.get("done") === "1";
  const back = safeBack(form.get("back"));
  if (isUuid(id)) {
    const sb = await supabaseServer();
    await sb.rpc("learn_progress_set", { p_lesson: id, p_done: done });
  }
  revalidatePath("/learn", "layout");
  redirect(String(form.get("next") ?? "") && done ? safeBack(form.get("next"), back) : back);
}

// ---------- quizzes ----------
export async function submitQuiz(_: FormState, form: FormData): Promise<FormState> {
  const quiz = String(form.get("quiz_id") ?? "");
  const n = Math.min(30, Math.max(0, Number(form.get("count") ?? 0) || 0));
  if (!isUuid(quiz) || n === 0) return { error: "Reload the page and try again." };
  const answers = answersFromForm((k) => form.get(k), n);
  if (answers.every((a) => a < 0)) return { error: "Pick an answer for at least one question." };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("learn_quiz_submit", { p_quiz: quiz, p_answers: answers });
  if (error || !isUuid(data)) return { error: friendly(error?.message, "Your answers didn't send. Try again.") };
  revalidatePath("/learn", "layout");
  redirect(`/learn/quiz/${quiz}?attempt=${data}`);
}

export async function addQuestion(_: FormState, form: FormData): Promise<FormState> {
  const course = String(form.get("course_id") ?? "");
  const prompt = str(form.get("prompt"), LIMITS.prompt);
  const raw = [1, 2, 3, 4, 5].map((i) => ({ i: i - 1, text: str(form.get(`choice${i}`), LIMITS.choice) }));
  const choices = raw.filter((c) => c.text);
  const right = Number(form.get("answer") ?? -1);
  const answer = choices.findIndex((c) => c.i === right);
  if (!isUuid(course)) return { error: "Reload the page and try again." };
  if (prompt.length < 3) return { error: "Write the question." };
  if (choices.length < 2) return { error: "Write at least two answers." };
  if (answer < 0) return { error: "Pick which answer is right." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("learn_question_add", {
    p_course: course, p_prompt: prompt, p_choices: choices.map((c) => c.text), p_answer: answer,
    p_explanation: str(form.get("explanation"), LIMITS.explanation),
  });
  if (error) return { error: friendly(error.message) };
  revalidatePath("/learn", "layout");
  return { ok: "Question added." };
}

export async function deleteQuestion(form: FormData) {
  const id = String(form.get("question_id") ?? "");
  if (isUuid(id)) {
    const sb = await supabaseServer();
    await sb.rpc("learn_question_delete", { p_question: id });
  }
  revalidatePath("/learn", "layout");
  redirect(safeBack(form.get("back")));
}

// ---------- courses and lessons ----------
export async function createCourse(_: FormState, form: FormData): Promise<FormState> {
  const title = str(form.get("title"), LIMITS.title);
  const summary = str(form.get("summary"), LIMITS.summary);
  const topic = String(form.get("topic") ?? "general");
  const level = String(form.get("level") ?? "beginner");
  const barn = String(form.get("barn_id") ?? "");
  const lessonTitle = str(form.get("lesson_title"), LIMITS.lessonTitle);
  const lessonBody = String(form.get("lesson_body") ?? "").trim().slice(0, LIMITS.lessonBody);
  if (title.length < 3) return { error: "Give the course a name (3 letters or more)." };
  if (!isTopic(topic) || !isLevel(level)) return { error: "Pick a topic and level from the lists." };
  if (Boolean(lessonTitle) !== Boolean(lessonBody)) return { error: "Give the first lesson both a name and some text, or leave both empty." };
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("learn_courses")
    .insert({ title, summary, topic, level, author_id: me.userId, barn_id: isUuid(barn) ? barn : null })
    .select("id, slug").single();
  if (error || !data) return { error: friendly(error?.message, "The course didn't save. Try again.") };
  if (lessonTitle && lessonBody) {
    const { error: le } = await sb.from("learn_lessons").insert({ course_id: data.id, title: lessonTitle, body: lessonBody });
    if (le) return { error: `The course was made, but the first lesson didn't save. ${friendly(le.message)}` };
  }
  revalidatePath("/learn", "layout");
  redirect(courseHref(data.slug));
}

export type LessonInput = {
  courseId: string; courseSlug: string; title: string; body: string; minutes: number; videoUrl: string; audioPath: string | null;
};
export async function addLesson(input: LessonInput): Promise<FormState & { href?: string }> {
  const title = input.title.trim().slice(0, LIMITS.lessonTitle);
  const body = input.body.trim().slice(0, LIMITS.lessonBody);
  if (!isUuid(input.courseId)) return { error: "Reload the page and try again." };
  if (title.length < 2) return { error: "Give the lesson a name." };
  if (!body) return { error: "Write the lesson text." };
  const video = input.videoUrl.trim() ? parseVideoUrl(input.videoUrl) : null;
  if (input.videoUrl.trim() && !video) return { error: "That video link isn't a YouTube or Vimeo link we can play. Copy the link from the video's Share button (it starts with https://)." };
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  if (input.audioPath && !ownsPath(me.userId, input.audioPath)) return { error: "That audio file didn't upload properly. Pick it again." };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("learn_lessons").insert({
    course_id: input.courseId, title, body, minutes: Math.min(120, Math.max(1, Math.round(input.minutes) || 5)),
    audio_path: input.audioPath, video_provider: video?.provider ?? null, video_key: video?.key ?? null,
  }).select("slug").single();
  if (error || !data) return { error: friendly(error?.message, "The lesson didn't save. Try again.") };
  revalidatePath("/learn", "layout");
  return { href: lessonHref(input.courseSlug, data.slug) };
}

export async function deleteLesson(form: FormData) {
  const id = String(form.get("lesson_id") ?? "");
  if (isUuid(id)) {
    const sb = await supabaseServer();
    await sb.from("learn_lessons").delete().eq("id", id);
  }
  revalidatePath("/learn", "layout");
  redirect(safeBack(form.get("back")));
}

// ---------- share / review / delete for courses, patterns and videos ----------
const TABLE = { course: "learn_courses", pattern: "learn_patterns", video: "learn_videos" } as const;
type Kind = keyof typeof TABLE;
const isKind = (v: unknown): v is Kind => v === "course" || v === "pattern" || v === "video";

export async function askToShare(form: FormData) {
  const kind = form.get("kind");
  const id = String(form.get("id") ?? "");
  const status = form.get("withdraw") === "1" ? "draft" : "submitted";
  if (isKind(kind) && isUuid(id)) {
    const sb = await supabaseServer();
    await sb.from(TABLE[kind]).update({ status }).eq("id", id);
  }
  revalidatePath("/learn", "layout");
  redirect(safeBack(form.get("back")));
}

export async function deleteItem(form: FormData) {
  const kind = form.get("kind");
  const id = String(form.get("id") ?? "");
  const after = { course: "/learn", pattern: "/learn/patterns", video: "/learn/videos" };
  if (isKind(kind) && isUuid(id)) {
    const sb = await supabaseServer();
    await sb.from(TABLE[kind]).delete().eq("id", id);
    revalidatePath("/learn", "layout");
    redirect(after[kind]);
  }
  redirect("/learn");
}

export async function adminSet(form: FormData) {
  const kind = form.get("kind");
  const id = String(form.get("id") ?? "");
  const action = String(form.get("action") ?? "");
  if (isKind(kind) && isUuid(id) && ["publish", "unpublish", "hide", "show"].includes(action)) {
    const sb = await supabaseServer();
    await sb.rpc("learn_admin_set", { p_kind: kind, p_id: id, p_action: action });
  }
  revalidatePath("/learn", "layout");
  redirect(safeBack(form.get("back")));
}

// ---------- patterns ----------
export type PatternInput = {
  id?: string; title: string; discipline: string; organization: string; officialUrl: string; steps: string; notes: string;
  filePath: string | null; fileName: string | null; fileShared: boolean; barnId: string;
};
export async function savePattern(input: PatternInput): Promise<FormState & { href?: string }> {
  const title = input.title.trim().slice(0, LIMITS.title);
  const { steps, error: stepError } = parseSteps(input.steps);
  const url = input.officialUrl.trim();
  if (title.length < 3) return { error: "Give the pattern a name (3 letters or more)." };
  if (!isDiscipline(input.discipline)) return { error: "Pick a discipline from the list." };
  if (stepError) return { error: stepError };
  if (url && (!/^https:\/\/[^\s]+$/.test(url) || url.length > 500)) return { error: "The official link must start with https://" };
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  if (input.filePath && !ownsPath(me.userId, input.filePath)) return { error: "That file didn't upload properly. Pick it again." };
  const row = {
    title, discipline: input.discipline, organization: input.organization.trim().slice(0, 40) || null, official_url: url || null,
    steps, notes: input.notes.trim().slice(0, LIMITS.notes), file_path: input.filePath, file_name: input.fileName?.slice(0, 120) ?? null,
    file_shared: Boolean(input.filePath) && input.fileShared, barn_id: isUuid(input.barnId) ? input.barnId : null,
  };
  const sb = await supabaseServer();
  const res = input.id && isUuid(input.id)
    ? await sb.from("learn_patterns").update(row).eq("id", input.id).select("id").single()
    : await sb.from("learn_patterns").insert({ ...row, author_id: me.userId }).select("id").single();
  if (res.error || !res.data) return { error: friendly(res.error?.message, "The pattern didn't save. Try again.") };
  revalidatePath("/learn", "layout");
  return { href: `/learn/patterns/${res.data.id}` };
}

// ---------- videos ----------
export type VideoInput = { title: string; about: string; topic: string; link: string; filePath: string | null; courseId: string; barnId: string };
export async function saveVideo(input: VideoInput): Promise<FormState & { href?: string }> {
  const title = input.title.trim().slice(0, LIMITS.title);
  if (title.length < 3) return { error: "Give the video a title (3 letters or more)." };
  if (!isTopic(input.topic)) return { error: "Pick a topic from the list." };
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  let source: { provider: string; video_key: string | null; file_path: string | null };
  if (input.filePath) {
    if (!ownsPath(me.userId, input.filePath)) return { error: "That video didn't upload properly. Pick it again." };
    source = { provider: "file", video_key: null, file_path: input.filePath };
  } else {
    const v = parseVideoUrl(input.link);
    if (!v) return { error: "Paste a YouTube or Vimeo link (it starts with https://), or upload a video file." };
    source = { provider: v.provider, video_key: v.key, file_path: null };
  }
  const sb = await supabaseServer();
  const { data, error } = await sb.from("learn_videos").insert({
    title, about: input.about.trim().slice(0, LIMITS.about), topic: input.topic, ...source, author_id: me.userId,
    course_id: isUuid(input.courseId) ? input.courseId : null, barn_id: isUuid(input.barnId) ? input.barnId : null,
  }).select("id").single();
  if (error || !data) return { error: friendly(error?.message, "The video didn't save. Try again.") };
  revalidatePath("/learn", "layout");
  return { href: `/learn/videos/${data.id}` };
}

// ---------- voice notes ----------
export async function sendVoiceNote(input: { handle: string; title: string; path: string; seconds: number }): Promise<FormState> {
  const handle = input.handle.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 40);
  if (!handle) return { error: "Search for the rider by name and tap them." };
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  if (!ownsPath(me.userId, input.path)) return { error: "Record the note again." };
  const sb = await supabaseServer();
  const { data: no } = await sb.rpc("member_no_by_handle", { p_handle: handle });
  if (no == null) return { error: "We couldn't find that rider. Search for them by name again." };
  const { error } = await sb.rpc("learn_voice_send", {
    p_rider_no: no, p_title: input.title.trim().slice(0, LIMITS.voiceTitle) || "Voice note", p_path: input.path,
    p_seconds: Math.min(LIMITS.voiceSeconds, Math.max(1, Math.round(input.seconds) || 1)),
  });
  if (error) return { error: friendly(error.message, "The note didn't send. Try again.") };
  revalidatePath("/learn/voice");
  return { ok: "Sent." };
}

export async function voicePlayed(id: string) {
  if (!isUuid(id)) return;
  const sb = await supabaseServer();
  await sb.rpc("learn_voice_played", { p_id: id });
}

export async function deleteVoiceNote(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (isUuid(id)) {
    const sb = await supabaseServer();
    await sb.from("learn_voice_notes").delete().eq("id", id);
  }
  revalidatePath("/learn/voice");
  redirect("/learn/voice");
}

// ---------- paid content ----------
// A creator's price on one of their courses or videos. Answers by coming back with ?price=saved or ?price_problem=<message>.
export async function setPrice(form: FormData) {
  const kind = String(form.get("kind") ?? "");
  const id = String(form.get("id") ?? "");
  const access = String(form.get("access") ?? "free");
  const back = safeBack(form.get("back"));
  const fail = (m: string) => redirect(withParam(back, "price_problem", m));
  if ((kind !== "course" && kind !== "video") || !isUuid(id) || !["free", "paid", "members"].includes(access)) return fail("Reload the page and try again.");
  const cents = access === "paid" ? parseCents(String(form.get("price") ?? "")) : null;
  if (access === "paid" && cents === null) return fail("HG_PRICE");
  const sb = await supabaseServer();
  const { error } = await sb.rpc("learn_price_set", { p_kind: kind, p_id: id, p_access: access, p_price_cents: cents });
  if (error) return fail(refusalCode(error));
  revalidatePath("/learn", "layout");
  redirect(withParam(back, "price", "saved"));
}

export async function setCreatorPlan(form: FormData) {
  const back = "/learn/earnings";
  const cents = parseCents(String(form.get("monthly") ?? ""));
  if (cents === null) redirect(withParam(back, "plan_problem", "HG_PRICE"));
  const sb = await supabaseServer();
  const { error } = await sb.rpc("learn_creator_plan_set", { p_monthly_cents: cents, p_blurb: str(form.get("blurb"), 300), p_active: form.get("active") === "1" });
  if (error) redirect(withParam(back, "plan_problem", refusalCode(error)));
  revalidatePath("/learn", "layout");
  redirect(withParam(back, "plan", "saved"));
}
