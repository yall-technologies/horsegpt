import "server-only";
import { db, savedError, type Saved } from "@core/data/db";

/** Puts a video on the training log. Shared by My Horses and Video AI. */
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
