import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";

// Remote coaching on ride videos (migration 20261217040000; tables training_logs + video_comments from 20261216130000).
//   coaching_list() -> my shared rides (role 'rider') and rides shared with me (role 'coach')
//   coaching_log(log) -> one ride for its rider or an active coach (the rider's notes only for the rider; never GPS)
//   coaching_comments(log) -> comments at a time in the video, oldest first
//   coaching_share(log, coach member number, note); video_shares.revoked_at to take it back
// Videos: private bucket "care-files", path "user/<rider id>/coaching/<file>". Coaches read it through the extra
// storage rule; the page gets a short-lived signed link.

export const VIDEO_BUCKET = "care-files";
/** A run saved in the video app keeps its video with the member's own records; a ride shared here is in care-files. */
const bucketOf = (path: string) => (path.startsWith("user/") ? VIDEO_BUCKET : "records");
export const VIDEO_MAX_BYTES = 500 * 1024 * 1024;

export type CoachingRow = {
  log_id: string; role: "rider" | "coach"; on_date: string; what: string | null; horse_name: string | null; other_names: string | null;
  comments: number; last_comment_at: string | null; shared_at: string | null;
};
export type CoachingLog = {
  log_id: string; role: "rider" | "coach"; on_date: string; kind: string; what: string | null; minutes: number | null; notes: string | null;
  video_path: string; horse_name: string | null; rider_name: string | null; share_note: string | null;
  coaches: { share_id: string; name: string; shared_at: string }[] | null;
};
export type VideoComment = { id: string; at_ms: number; body: string; author_name: string | null; mine: boolean; from_rider: boolean; created_at: string };

export async function coachingList(): Promise<Loaded<CoachingRow>> {
  const sb = await supabaseServer();
  return loadRows<CoachingRow>(sb.rpc("coaching_list"));
}

export async function coachingLog(id: string): Promise<{ log: CoachingLog | null; videoUrl: string | null; state: Loaded<CoachingLog>["state"] }> {
  const sb = await supabaseServer();
  const r = await loadRows<CoachingLog>(sb.rpc("coaching_log", { p_log: id }));
  const log = r.rows[0] ?? null;
  let videoUrl: string | null = null;
  if (log?.video_path) {
    try {
      const { data } = await sb.storage.from(bucketOf(log.video_path)).createSignedUrl(log.video_path, 60 * 60);
      videoUrl = data?.signedUrl ?? null;
    } catch {
      videoUrl = null;
    }
  }
  return { log, videoUrl, state: r.state };
}

export async function coachingComments(id: string): Promise<Loaded<VideoComment>> {
  const sb = await supabaseServer();
  return loadRows<VideoComment>(sb.rpc("coaching_comments", { p_log: id }));
}
