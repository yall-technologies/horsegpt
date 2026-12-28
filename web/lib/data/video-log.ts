import "server-only";
import { db, savedError, type Saved } from "@core/data/db";

/** Ids sent in one ask, so the address stays short enough. */
const IDS_AT_ONCE = 100;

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

/** Which of these training logs are filmed runs. A filmed run is changed and shared on its own page (/video/<id>), not as a ride. */
export async function filmedRuns(ids: string[]): Promise<Set<string>> {
  const { sb, userId } = await db();
  const found = new Set<string>();
  if (!userId) return found;
  for (let from = 0; from < ids.length; from += IDS_AT_ONCE) {
    const { data, error } = await sb.from("video_runs").select("log_id").in("log_id", ids.slice(from, from + IDS_AT_ONCE));
    if (error) console.error("filmedRuns", error.message);
    for (const r of (data ?? []) as { log_id: string }[]) found.add(r.log_id);
  }
  return found;
}
