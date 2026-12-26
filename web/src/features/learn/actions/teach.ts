"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { LIMITS, isLevel, isTopic, lessonHref, ownsPath, parseVideoUrl } from "@/lib/learn-core";
import { send, type Sent } from "../data/call";
import { problemText } from "../domain/problems";
import { field, idOf, orNull, rowsOf, ticked, whole, type Told } from "../domain/form";

const RELOAD: Told = { error: "Reload the page and try again." };
const MINUTES_MAX = 120;
function told(r: Sent<unknown>, ok: string, go?: string): Told {
  if (!r.ok) return { error: r.error };
  revalidatePath("/learn", "layout");
  return { ok, go };
}

/** Changes a course: id, title, summary, topic, level, barn_id. Its web address stays the same. */
export async function editCourse(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  const topic = field(f, "topic");
  const level = field(f, "level");
  if (!id) return RELOAD;
  if (!isTopic(topic) || !isLevel(level)) return { error: "Pick a topic and level from the lists." };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("learn_courses")
    .update({ title: field(f, "title").slice(0, LIMITS.title), summary: field(f, "summary").slice(0, LIMITS.summary), topic, level, barn_id: idOf(f, "barn_id") }).eq("id", id).select("id");
  if (error || !data?.length) return { error: error ? problemText(error.message) : "You can't change that." };
  return told({ ok: true, data: null }, "Course saved.");
}

/** Changes a lesson: id, course_slug, title, body, minutes, video_url, audio_path (new file), drop_audio. */
export async function editLesson(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  const title = field(f, "title").slice(0, LIMITS.lessonTitle);
  const body = field(f, "body").slice(0, LIMITS.lessonBody);
  const url = field(f, "video_url");
  const video = url ? parseVideoUrl(url) : null;
  const audio = orNull(field(f, "audio_path"));
  const me = await getMe();
  if (!id || !me) return RELOAD;
  if (title.length < 2 || !body) return { error: "A lesson needs a name and some text." };
  if (url && !video) return { error: "That video link isn't a YouTube or Vimeo link we can play. Copy the link from the video's Share button." };
  if (audio && !ownsPath(me.userId, audio)) return { error: "That audio file didn't upload properly. Pick it again." };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("learn_lessons").update({
    title, body, minutes: Math.min(MINUTES_MAX, Math.max(1, whole(f, "minutes") ?? 1)), video_provider: video?.provider ?? null, video_key: video?.key ?? null,
    ...(audio ? { audio_path: audio } : ticked(f, "drop_audio") ? { audio_path: null } : {}),
  }).eq("id", id).select("slug").single();
  if (error || !data) return { error: error ? problemText(error.message) : "You can't change that." };
  return told({ ok: true, data: null }, "Lesson saved.", lessonHref(field(f, "course_slug"), (data as { slug: string }).slug));
}
/** id, and up: 1 to move it earlier, 0 later. */
export async function moveLesson(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  return id ? told(await send("learn_lesson_move", { p_lesson: id, p_up: ticked(f, "up") }), "Moved.") : RELOAD;
}
/** Changes a video's words: id, title, about, topic. */
export async function editVideo(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  const topic = field(f, "topic");
  if (!id || !isTopic(topic)) return RELOAD;
  const sb = await supabaseServer();
  const { data, error } = await sb.from("learn_videos").update({ title: field(f, "title").slice(0, LIMITS.title), about: field(f, "about").slice(0, LIMITS.about), topic }).eq("id", id).select("id");
  if (error || !data?.length) return { error: error ? problemText(error.message) : "You can't change that." };
  return told({ ok: true, data: null }, "Video saved.");
}
/** Changes a quiz question: id, prompt, choice1 to choice5, answer (0 to 4), explanation. */
export async function editQuestion(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  const typed = Array.from({ length: LIMITS.choicesMax }, (_v, i) => ({ i, text: field(f, `choice${i + 1}`).slice(0, LIMITS.choice) })).filter((c) => c.text);
  const answer = typed.findIndex((c) => c.i === whole(f, "answer"));
  if (!id) return RELOAD;
  if (typed.length < LIMITS.choicesMin) return { error: "Write at least two answers." };
  if (answer < 0) return { error: "Pick which answer is right." };
  return told(await send("learn_question_edit", {
    p_question: id, p_prompt: field(f, "prompt").slice(0, LIMITS.prompt), p_choices: typed.map((c) => c.text), p_answer: answer, p_explanation: field(f, "explanation").slice(0, LIMITS.explanation),
  }), "Question saved.");
}

/** lesson_id, title, file_path (already uploaded to the member's own folder). */
export async function addHandout(_: Told, f: FormData): Promise<Told> {
  const lesson = idOf(f, "lesson_id");
  if (!lesson || !field(f, "file_path")) return { error: "Pick a file first." };
  return told(await send("learn_handout_add", { p_lesson: lesson, p_title: field(f, "title") || "Handout", p_path: field(f, "file_path") }), "File added.");
}
export async function removeHandout(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  return id ? told(await send("learn_handout_remove", { p_handout: id }), "File removed.") : RELOAD;
}

/** Saves a program: id to change one; course_id, kind (routine or conditioning), title, about, weeks, items as JSON (see ProgramItem). */
export async function saveProgram(_: Told, f: FormData): Promise<Told> {
  const course = idOf(f, "course_id");
  const items = rowsOf(f, "items");
  if (!course) return RELOAD;
  if (!field(f, "title")) return { error: "Give the program a name." };
  if (!items.length) return { error: "Add at least one line." };
  return told(await send("learn_program_save", {
    p_id: idOf(f, "id"), p_course: course, p_kind: field(f, "kind"), p_title: field(f, "title"), p_about: field(f, "about"), p_weeks: whole(f, "weeks") ?? 1, p_items: items,
  }), "Program saved.");
}
export async function removeProgram(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  return id ? told(await send("learn_program_remove", { p_id: id }), "Program removed.") : RELOAD;
}
/** Puts a program on the member's training plans: id, animal_id (or none), starts_on. */
export async function loadProgram(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  if (!id) return RELOAD;
  const r = await send<string>("learn_program_load", { p_id: id, p_animal: idOf(f, "animal_id"), p_starts: orNull(field(f, "starts_on")) });
  if (r.ok) revalidatePath("/ride", "layout");
  return told(r, "Added to your training plans.", r.ok ? `/ride/plans/${r.data}` : undefined);
}

// ---------- reviews: course_id, stars 1 to 5, body; review_id and reply for the teacher ----------
export async function saveReview(_: Told, f: FormData): Promise<Told> {
  const course = idOf(f, "course_id");
  const stars = whole(f, "stars");
  if (!course) return RELOAD;
  if (!stars) return { error: "Tap a star first." };
  return told(await send("learn_review_save", { p_course: course, p_stars: stars, p_body: field(f, "body") }), "Thanks. Your review is up.");
}
export async function removeReview(_: Told, f: FormData): Promise<Told> {
  const course = idOf(f, "course_id");
  return course ? told(await send("learn_review_remove", { p_course: course }), "Your review is gone.") : RELOAD;
}
export async function replyReview(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "review_id");
  return id ? told(await send("learn_review_reply", { p_review: id, p_reply: field(f, "reply") }), "Reply saved.") : RELOAD;
}
