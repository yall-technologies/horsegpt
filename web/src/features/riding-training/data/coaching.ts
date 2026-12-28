import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { SEC_PER_HOUR } from "../domain/measures";
import { BYTES_PER_MIB } from "@core/config/units";

const VIDEO_MAX_MIB = 500;
const LINK_SECONDS = SEC_PER_HOUR;

// Remote coaching on ride videos (migration 20261217040000; tables training_logs + video_comments from 20261216130000).
//   coaching_list() -> my shared rides (role 'rider') and rides shared with me (role 'coach')
//   coaching_log(log) -> one ride for its rider or an active coach (the rider's notes only for the rider; never GPS)
//   coaching_comments(log) -> comments at a time in the video, oldest first
//   coaching_share(log, coach member number, note); video_shares.revoked_at to take it back
// Videos: private bucket "care-files", path "user/<rider id>/coaching/<file>". Coaches read it through the extra
// storage rule; the page gets a short-lived signed link.

export const VIDEO_BUCKET = "care-files";
export const VIDEO_MAX_BYTES = VIDEO_MAX_MIB * BYTES_PER_MIB;
/** A run saved in the video app keeps its video with the member's own records; a ride shared here is in care-files. */
const bucketOf = (path: string) => (path.startsWith("user/") ? VIDEO_BUCKET : "records");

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
      const { data } = await sb.storage.from(bucketOf(log.video_path)).createSignedUrl(log.video_path, LINK_SECONDS);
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

export type OwnVideo = { id: string; on_date: string; what: string | null };
const OWN_MOST = 100;

/** My coaching videos, newest first. coaching_list() leaves out the ones never shared (saved for the AI coach, or a share that failed). */
export async function ownVideos(): Promise<Loaded<OwnVideo>> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return { rows: [], state: "ok" };
  return loadRows<OwnVideo>(sb.from("training_logs").select("id,on_date,what").eq("rider_id", auth.user.id)
    .like("video_path", `user/${auth.user.id}/coaching/%`).order("on_date", { ascending: false }).limit(OWN_MOST));
}
