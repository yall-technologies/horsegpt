import "server-only";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import { isReviewKind, type ReviewKind } from "../domain/kinds";
import type { StoredFrame, StoredResult } from "../domain/schemas";
import { stripLocation } from "@core/photos/strip-location";

const RIDE_LOOKS_SHOWN = 5, PICTURES_KEPT = 12;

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
  const { data } = await sb.from("ai_reviews").select(REVIEW_COLS).eq("training_log_id", logId).order("created_at", { ascending: false }).limit(RIDE_LOOKS_SHOWN);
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
    media_paths: r.mediaPaths.slice(0, PICTURES_KEPT), question: r.question, result: r.result, model: r.model,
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
