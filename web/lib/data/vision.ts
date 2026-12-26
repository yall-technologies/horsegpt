import "server-only";
import { cache } from "react";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import { isReviewKind, type ReviewKind } from "@/lib/vision/kinds";
import type { StoredFrame, StoredResult } from "@/lib/vision/schemas";
import { stripLocation } from "@core/photos/strip-location";

// Video and photo AI data. Tables (horsegpt schema):
//   ai_reviews (wave 6): id, user_id, animal_id, training_log_id, kind, media_paths[], question, result jsonb, model, created_at
//     row security: the asker, plus anyone who can see that horse's training area. Insert and delete only (no update).
//   training_logs (barn care): rides; source 'video' and video_path for ride videos
//   video_comments (barn care): training_log_id, author_id, at_ms, body, drawing jsonb
// Files live in the private "records" bucket, in the member's own folder (same rule as smart uploads:
// first folder = the member's user id; the bucket's insert policy enforces it):
//   <user id>/video/<uuid>.<mp4|mov>        the original video (sent straight from the phone, with progress)
//   <user id>/vision/<review id>/<n>.jpg   the frames or photos the AI looked at

export const BUCKET = "records";

export type Review = {
  id: string; kind: ReviewKind; animalId: string | null; horseName: string | null; trainingLogId: string | null;
  question: string | null; result: StoredResult; model: string | null; createdAt: string; mine: boolean;
};

type ReviewRow = {
  id: string; user_id: string; kind: string; animal_id: string | null; training_log_id: string | null; question: string | null;
  result: StoredResult | null; model: string | null; created_at: string; animals: { name: string; barn_name: string | null } | null;
};
const REVIEW_COLS = "id,user_id,kind,animal_id,training_log_id,question,result,model,created_at,animals(name,barn_name)";

function toReview(r: ReviewRow, me: string | null): Review | null {
  if (!isReviewKind(r.kind)) return null;
  const res = r.result ?? ({} as StoredResult);
  return {
    id: r.id, kind: r.kind, animalId: r.animal_id, trainingLogId: r.training_log_id, question: r.question, model: r.model,
    createdAt: r.created_at, mine: r.user_id === me,
    horseName: r.animals ? (r.animals.barn_name?.trim() || r.animals.name) : null,
    result: { answer: res.answer ?? {}, frames: Array.isArray(res.frames) ? res.frames : [], video_path: res.video_path ?? null,
      discipline: res.discipline ?? null, focus: res.focus ?? [], matched: res.matched ?? [] },
  };
}

/** Past looks, newest first: mine plus those on horses shared with me. */
export async function listReviews(opts: { animalId?: string; limit?: number } = {}): Promise<Loaded<Review>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  let q = sb.from("ai_reviews").select(REVIEW_COLS);
  if (opts.animalId) q = q.eq("animal_id", opts.animalId);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(Math.min(opts.limit ?? 100, 500));
  const out = loaded((data ?? []) as unknown as ReviewRow[], error, "listReviews");
  return { rows: out.rows.map((r) => toReview(r, userId)).filter((r): r is Review => Boolean(r)), failed: out.failed };
}

export async function getReview(id: string): Promise<Review | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data } = await sb.from("ai_reviews").select(REVIEW_COLS).eq("id", id).maybeSingle();
  return data ? toReview(data as unknown as ReviewRow, userId) : null;
}

export async function reviewsForLog(logId: string): Promise<Review[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const { data } = await sb.from("ai_reviews").select(REVIEW_COLS).eq("training_log_id", logId).order("created_at", { ascending: false }).limit(5);
  return ((data ?? []) as unknown as ReviewRow[]).map((r) => toReview(r, userId)).filter((r): r is Review => Boolean(r));
}

export async function insertReview(r: {
  id: string; kind: ReviewKind; animalId: string | null; trainingLogId: string | null; mediaPaths: string[];
  question: string | null; result: StoredResult; model: string;
}): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { error } = await sb.from("ai_reviews").insert({
    id: r.id, user_id: userId, kind: r.kind, animal_id: r.animalId, training_log_id: r.trainingLogId,
    media_paths: r.mediaPaths.slice(0, 12), question: r.question, result: r.result, model: r.model,
  });
  if (error) return savedError(error, "insertReview");
  return { ok: true, id: r.id };
}

/** Puts the pictures the AI looked at in the member's private folder, so the review can show them later. */
export async function storeFrames(reviewId: string, images: { data: Uint8Array; atMs: number | null; label: string }[]): Promise<{ ok: true; frames: StoredFrame[] } | { ok: false; error: string }> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const frames: StoredFrame[] = [];
  const results = await Promise.all(images.map(async (img, i) => {
    const path = `${userId}/vision/${reviewId}/${i + 1}.jpg`;
    const { error } = await sb.storage.from(BUCKET).upload(path, stripLocation(img.data).bytes, { contentType: "image/jpeg", upsert: false });
    return { path, error, img };
  }));
  for (const r of results) {
    if (r.error) {
      console.error("[vision] storeFrames:", r.error.message);
      return { ok: false, error: /not found/i.test(r.error.message) ? "Photo storage isn't switched on yet, so nothing was saved." : "The pictures didn't save. Check your signal and try again." };
    }
    frames.push({ path: r.path, atMs: r.img.atMs, label: r.img.label });
  }
  return { ok: true, frames };
}

/** Signed links (1 hour) for files the signed-in person may read. Files they may not read are left out. */
export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  const list = paths.filter(Boolean);
  if (!list.length) return {};
  const { sb } = await db();
  const { data } = await sb.storage.from(BUCKET).createSignedUrls(list, 3600);
  const out: Record<string, string> = {};
  for (const d of Array.isArray(data) ? data : []) if (d.path && d.signedUrl && !d.error) out[d.path] = d.signedUrl;
  return out;
}

// ---- training logs with video ----------------------------------------------------------------

export type VideoLog = {
  id: string; animalId: string | null; horseName: string | null; kind: string; onDate: string; what: string | null;
  notes: string | null; videoPath: string | null; riderId: string; mine: boolean; createdAt: string;
};
type LogRow = { id: string; animal_id: string | null; kind: string; on_date: string; what: string | null; notes: string | null; video_path: string | null; rider_id: string; created_at: string; animals: { name: string; barn_name: string | null } | null };
const LOG_COLS = "id,animal_id,kind,on_date,what,notes,video_path,rider_id,created_at,animals(name,barn_name)";
const toLog = (r: LogRow, me: string | null): VideoLog => ({
  id: r.id, animalId: r.animal_id, kind: r.kind, onDate: r.on_date, what: r.what, notes: r.notes, videoPath: r.video_path,
  riderId: r.rider_id, mine: r.rider_id === me, createdAt: r.created_at,
  horseName: r.animals ? (r.animals.barn_name?.trim() || r.animals.name) : null,
});

export async function createVideoLog(l: { animalId: string | null; kind: "ride" | "run"; onDate: string; what: string; notes: string | null; videoPath: string }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("training_logs").insert({
    animal_id: l.animalId, rider_id: userId, kind: l.kind, on_date: l.onDate, what: l.what.slice(0, 500), notes: l.notes?.slice(0, 4000) ?? null,
    video_path: l.videoPath, source: "video",
  }).select("id").single();
  if (error || !data) return savedError(error, "createVideoLog");
  return { ok: true, id: (data as { id: string }).id };
}

export async function getVideoLog(id: string): Promise<VideoLog | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data } = await sb.from("training_logs").select(LOG_COLS).eq("id", id).maybeSingle();
  return data ? toLog(data as unknown as LogRow, userId) : null;
}

/** Ride videos I can see (mine and shared with me), newest first. */
export async function listVideoLogs(limit = 30): Promise<Loaded<VideoLog>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("training_logs").select(LOG_COLS).not("video_path", "is", null)
    .order("on_date", { ascending: false }).order("created_at", { ascending: false }).limit(limit);
  const out = loaded((data ?? []) as unknown as LogRow[], error, "listVideoLogs");
  return { rows: out.rows.map((r) => toLog(r, userId)), failed: out.failed };
}

// ---- coaching comments --------------------------------------------------------------------

export type Stroke = { t: "pen" | "arrow"; pts: [number, number][] };
export type Drawing = { strokes: Stroke[] };
export type Comment = { id: string; atMs: number; body: string; drawing: Drawing | null; authorName: string; mine: boolean; createdAt: string };

export const listComments = cache(async (logId: string): Promise<Loaded<Comment>> => {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("video_comments").select("id,author_id,at_ms,body,drawing,created_at")
    .eq("training_log_id", logId).order("at_ms").order("created_at").limit(500);
  const out = loaded((data ?? []) as { id: string; author_id: string; at_ms: number; body: string; drawing: Drawing | null; created_at: string }[], error, "listComments");
  const authors = [...new Set(out.rows.map((r) => r.author_id))];
  const names = new Map<string, string>();
  await Promise.all(authors.map(async (a) => {
    const { data: n } = await sb.rpc("display_name", { p_user: a });
    names.set(a, typeof n === "string" && n ? n : "A member");
  }));
  return {
    rows: out.rows.map((r) => ({ id: r.id, atMs: r.at_ms, body: r.body, drawing: r.drawing, createdAt: r.created_at, mine: r.author_id === userId,
      authorName: r.author_id === userId ? "You" : names.get(r.author_id) ?? "A member" })),
    failed: out.failed,
  };
});

export async function addComment(c: { logId: string; atMs: number; body: string; drawing: Drawing | null }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("video_comments").insert({ training_log_id: c.logId, author_id: userId, at_ms: c.atMs, body: c.body, drawing: c.drawing })
    .select("id").single();
  if (error || !data) return savedError(error, "addComment");
  return { ok: true, id: (data as { id: string }).id };
}

export async function deleteComment(id: string): Promise<boolean> {
  const { sb, userId } = await db();
  if (!userId) return false;
  const { error, count } = await sb.from("video_comments").delete({ count: "exact" }).eq("id", id);
  return !error && (count ?? 0) > 0;
}

// ---- identify a horse -------------------------------------------------------------------

export type ChipHit = { animalId: string; name: string; mine: boolean };

/** Looks a microchip (or tattoo / registration) number up among horses I can see. The number never comes back. */
export async function findByNumber(value: string): Promise<{ ok: true; hits: ChipHit[] } | { ok: false; error: string }> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to search." };
  const { data, error } = await sb.rpc("animal_find_by_number", { p_value: value });
  if (error) { console.error("[vision] findByNumber:", error.message); return { ok: false, error: "The search didn't run. Check your signal and try again." }; }
  const rows = (data ?? []) as { animal_id: string; name: string; kind: string }[];
  const ids = [...new Set(rows.map((r) => r.animal_id))];
  const own = new Set<string>();
  if (ids.length) {
    const { data: mine } = await sb.from("animals").select("id").in("id", ids).eq("owner_id", userId);
    for (const m of (mine ?? []) as { id: string }[]) own.add(m.id);
  }
  const seen = new Set<string>();
  const hits = rows.filter((r) => !seen.has(r.animal_id) && seen.add(r.animal_id)).map((r) => ({ animalId: r.animal_id, name: r.name, mine: own.has(r.animal_id) }));
  hits.sort((a, b) => Number(b.mine) - Number(a.mine));
  return { ok: true, hits };
}

/** Keeps a microchip number on one of my horses (kept in the lockbox; only the horse's editors can read it). */
export async function saveChip(animalId: string, value: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.rpc("animal_identifier_add", { p_animal: animalId, p_kind: "microchip", p_value: value });
  if (error) return savedError(error, "saveChip");
  return { ok: true, id: (data as string | null) ?? animalId };
}

export type MatchHorse = { id: string; name: string; callName: string; breed: string | null; sex: string | null; color: string | null; markings: string | null; foalYear: number | null; photoPath: string | null };

/** My own horses with what helps tell them apart (for the markings match). */
export async function horsesForMatching(): Promise<MatchHorse[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const { data } = await sb.from("animals").select("id,name,barn_name,breed,sex,color,markings,foal_year,photo_path")
    .eq("owner_id", userId).is("hidden_at", null).order("name").limit(40);
  return ((data ?? []) as { id: string; name: string; barn_name: string | null; breed: string | null; sex: string | null; color: string | null; markings: string | null; foal_year: number | null; photo_path: string | null }[])
    .map((h) => ({ id: h.id, name: h.name, callName: h.barn_name?.trim() || h.name, breed: h.breed, sex: h.sex, color: h.color, markings: h.markings, foalYear: h.foal_year, photoPath: h.photo_path }));
}

/** A horse's main photo (private "photos" bucket), for comparing markings. Null when there isn't one. */
export async function horsePhoto(path: string): Promise<Uint8Array | null> {
  const { sb } = await db();
  const { data, error } = await sb.storage.from("photos").download(path);
  if (error || !data || data.size > 5_000_000) return null;
  return new Uint8Array(await data.arrayBuffer());
}

/** Saves a look on the horse's care records. Writes the live care_records columns (area_code, occurred_on);
 *  note lib/data/care.ts addCareRecord still writes "area"/"date", which the live table doesn't have. */
export async function addLookToCare(r: { animalId: string; area: string; kind: string; title: string; date: string; details: Record<string, unknown> }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("care_records").insert({
    animal_id: r.animalId, area_code: r.area, kind: r.kind, title: r.title.slice(0, 200), occurred_on: r.date, details: r.details, created_by: userId,
  }).select("id").single();
  if (error || !data) return savedError(error, "addLookToCare");
  return { ok: true, id: (data as { id: string }).id };
}

/** Has this review already been saved to the horse's care records? */
export async function careRecordForReview(reviewId: string, kind: string): Promise<string | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data } = await sb.from("care_records").select("id").eq("kind", kind).contains("details", { reviewId }).limit(1);
  return ((data ?? []) as { id: string }[])[0]?.id ?? null;
}
