"use server";
import { revalidatePath } from "next/cache";
import { isArena, cleanSteps } from "@/lib/learn/arena";
import { fetchFeed } from "@/lib/learn/fetch-feed";
import { feedUrlProblem } from "@/lib/learn/feed";
import { allowLocalFeeds } from "@/lib/learn/fetch-feed";
import { isLevel, parseTags, parseVideoUrl } from "@/lib/learn/video";
import {
  addFeed, addVideo, deleteFeed, deletePattern, deleteVideo, getCourse, getPattern, hideVideo, listFeeds, resetCourse, savePattern,
  setLessonDone, setVideoSaved, submitQuiz, updateFeed, updateVideo, type FeedKind, type Marked,
} from "@/lib/data/learn";
import { getMe } from "@/lib/supabase/server";

// Every write from the Learn screens. Each returns plain words the form shows (and reads out).
export type LearnResult = { ok: boolean; message: string; id?: string } | null;

const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().replace(/\s+/g, " ").slice(0, max);
const text = (f: FormData, k: string, max = 2000) => String(f.get(k) ?? "").trim().slice(0, max);
const NO_SIGNAL = "No signal, or the server didn't answer. Nothing was saved: try again when you're back online.";

function refreshVideos(id?: string) {
  revalidatePath("/learn");
  revalidatePath("/learn/videos");
  if (id) revalidatePath(`/learn/videos/${id}`);
}

export async function addVideoAction(_: LearnResult, f: FormData): Promise<LearnResult> {
  const ref = parseVideoUrl(str(f, "url", 500));
  if (!ref) return { ok: false, message: "Paste a YouTube or Vimeo link, for example https://www.youtube.com/watch?v=..." };
  const title = str(f, "title", 140);
  if (title.length < 2) return { ok: false, message: "Give the video a short title." };
  const level = str(f, "level", 20);
  const r = await addVideo({ provider: ref.provider, key: ref.key, title, discipline: str(f, "discipline", 40) || null,
    level: isLevel(level) ? level : "all", tags: parseTags(str(f, "tags", 400)), notes: text(f, "notes", 1000) || null });
  if (!r.ok) return { ok: false, message: r.error };
  refreshVideos();
  return { ok: true, message: `Added: ${title}.`, id: r.id };
}

export async function editVideoAction(_: LearnResult, f: FormData): Promise<LearnResult> {
  const id = str(f, "id", 40);
  const title = str(f, "title", 140);
  if (title.length < 2) return { ok: false, message: "Give the video a short title." };
  const level = str(f, "level", 20);
  const r = await updateVideo(id, { title, discipline: str(f, "discipline", 40) || null, level: isLevel(level) ? level : "all",
    tags: parseTags(str(f, "tags", 400)), notes: text(f, "notes", 1000) || null });
  if (!r.ok) return { ok: false, message: r.error };
  refreshVideos(id);
  return { ok: true, message: `Saved: ${title}.`, id };
}

export async function deleteVideoAction(id: string): Promise<LearnResult> {
  const r = await deleteVideo(id);
  if (!r.ok) return { ok: false, message: r.error };
  refreshVideos();
  return { ok: true, message: "Removed from the library." };
}

export async function hideVideoAction(id: string): Promise<LearnResult> {
  const r = await hideVideo(id);
  if (!r.ok) return { ok: false, message: r.error };
  refreshVideos(id);
  return { ok: true, message: "Hidden from members." };
}

export async function saveVideoAction(id: string, on: boolean): Promise<LearnResult> {
  try {
    const r = await setVideoSaved(id, on);
    if (!r.ok) return { ok: false, message: r.error };
  } catch { return { ok: false, message: NO_SIGNAL }; }
  revalidatePath("/learn/videos");
  return { ok: true, message: on ? "Saved to your list." : "Taken off your list." };
}

export async function lessonDoneAction(slug: string, lessonId: string, done: boolean): Promise<LearnResult> {
  const { course } = await getCourse(slug);
  const lesson = course?.lessons.find((l) => l.id === lessonId);
  if (!course || !lesson) return { ok: false, message: "That lesson isn't available any more." };
  const r = await setLessonDone(lessonId, course.id, done);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/learn");
  revalidatePath(`/learn/courses/${slug}`, "layout");
  return { ok: true, message: done ? `Lesson ${lesson.position} done.` : `Lesson ${lesson.position} marked not done.` };
}

export async function resetCourseAction(slug: string): Promise<LearnResult> {
  const { course } = await getCourse(slug);
  if (!course) return { ok: false, message: "That course isn't available any more." };
  const r = await resetCourse(course.id);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/learn");
  revalidatePath(`/learn/courses/${slug}`, "layout");
  return { ok: true, message: "Progress cleared. Start again any time." };
}

export async function submitQuizAction(quizId: string, answers: number[]): Promise<{ ok: true; result: Marked } | { ok: false; error: string }> {
  if (!Array.isArray(answers) || answers.length > 100 || answers.some((a) => !Number.isInteger(a) || a < 0 || a > 5)) return { ok: false, error: "Answer every question first." };
  try {
    const r = await submitQuiz(quizId, answers);
    if (r.ok) { revalidatePath("/learn/quizzes"); revalidatePath("/learn"); }
    return r;
  } catch { return { ok: false, error: NO_SIGNAL }; }
}

// ---------------------------------------------------------------- feeds (admins)
const KINDS: FeedKind[] = ["news", "magazine", "podcast"];
async function adminOnly(): Promise<string | null> {
  const me = await getMe();
  return me?.isAdmin ? null : "Only admins can change the news list.";
}
function refreshFeeds() { revalidatePath("/learn/news", "layout"); }

export async function addFeedAction(_: LearnResult, f: FormData): Promise<LearnResult> {
  const no = await adminOnly();
  if (no) return { ok: false, message: no };
  const url = str(f, "url", 500);
  const bad = feedUrlProblem(url, allowLocalFeeds());
  if (bad) return { ok: false, message: bad };
  const kindIn = str(f, "kind", 20) as FeedKind;
  const kind = KINDS.includes(kindIn) ? kindIn : "news";
  const check = await fetchFeed(url, { fresh: true, max: 5 });
  if (check.error) return { ok: false, message: check.error };
  const title = str(f, "title", 120) || check.title?.slice(0, 120) || new URL(url).hostname;
  const r = await addFeed({ title, url, kind, discipline: str(f, "discipline", 40) || null, active: true });
  if (!r.ok) return { ok: false, message: r.error };
  await updateFeed(r.id, { last_checked_at: new Date().toISOString(), last_status: `OK: ${check.items.length} headlines` });
  refreshFeeds();
  return { ok: true, message: `Added: ${title}. Its headlines are on the News page.`, id: r.id };
}

export async function toggleFeedAction(id: string, active: boolean): Promise<LearnResult> {
  const no = await adminOnly();
  if (no) return { ok: false, message: no };
  const r = await updateFeed(id, { active });
  if (!r.ok) return { ok: false, message: r.error };
  refreshFeeds();
  return { ok: true, message: active ? "Feed turned on." : "Feed paused." };
}

export async function checkFeedAction(id: string): Promise<LearnResult> {
  const no = await adminOnly();
  if (no) return { ok: false, message: no };
  const feed = (await listFeeds(true)).rows.find((x) => x.id === id);
  if (!feed) return { ok: false, message: "That feed isn't on the list any more." };
  const r = await fetchFeed(feed.url, { fresh: true, max: 30 });
  const status = r.error ?? `OK: ${r.items.length} headlines`;
  await updateFeed(id, { last_checked_at: new Date().toISOString(), last_status: status.slice(0, 300) });
  refreshFeeds();
  return { ok: !r.error, message: r.error ? `Checked: ${r.error}` : `Checked: ${r.items.length} headlines.` };
}

export async function deleteFeedAction(id: string): Promise<LearnResult> {
  const no = await adminOnly();
  if (no) return { ok: false, message: no };
  const r = await deleteFeed(id);
  if (!r.ok) return { ok: false, message: r.error };
  refreshFeeds();
  return { ok: true, message: "Feed removed." };
}

// ---------------------------------------------------------------- patterns
export async function savePatternAction(_: LearnResult, f: FormData): Promise<LearnResult> {
  const id = str(f, "id", 40) || null;
  const title = str(f, "title", 120);
  const arena = str(f, "arena", 20);
  if (title.length < 2) return { ok: false, message: "Give the pattern a name." };
  if (!isArena(arena)) return { ok: false, message: "Pick an arena." };
  let raw: unknown = [];
  try { raw = JSON.parse(String(f.get("steps") ?? "[]").slice(0, 40000)); } catch { raw = []; }
  const steps = cleanSteps(raw, arena);
  if (!steps.length) return { ok: false, message: "Add at least one step: where, the gait and what to do." };
  if (id) {
    const { pattern } = await getPattern(id);
    if (!pattern?.mine) return { ok: false, message: "You can only change your own patterns. Make a copy instead." };
  }
  const r = await savePattern(id, { title, arena, discipline: str(f, "discipline", 40) || null, notes: text(f, "notes", 2000) || null, steps, shared: f.get("shared") === "on" });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/learn/patterns", "layout");
  return { ok: true, message: `Saved: ${title}, ${steps.length} ${steps.length === 1 ? "step" : "steps"}.`, id: r.id };
}

export async function deletePatternAction(id: string): Promise<LearnResult> {
  const r = await deletePattern(id);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/learn/patterns", "layout");
  return { ok: true, message: "Pattern removed." };
}
