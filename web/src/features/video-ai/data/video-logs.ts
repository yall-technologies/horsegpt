import "server-only";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";

// Rides and runs that have a video (training_logs with a video_path).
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
