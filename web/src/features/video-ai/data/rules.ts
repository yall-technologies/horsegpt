import "server-only";
import { liveNumbers, liveText } from "@core/policy/live";
import { readLiveFlag, type SwitchKey } from "@core/policy/live-flag";
import { supabaseServer } from "@core/supabase/server";
import { audienceOf, points, songs, speeds, words } from "../domain/rules-text";
import type { VideoRules, VideoSwitches } from "../domain/run-types";

/** Where a new run starts for me: Admin sets it, apart for riders under 18. */
async function startAudience(): Promise<string> {
  const { data } = await (await supabaseServer()).rpc("video_start_audience");
  return typeof data === "string" ? data : "";
}

/** Admin's live settings for this app, ready for the screens. */
export async function videoRules(): Promise<VideoRules> {
  const [n, audience, speed, tags, ground, spots, seasonEnds, music] = await Promise.all([
    liveNumbers(["video_max_seconds", "video_max_mb", "video_min_fps", "video_tags_max", "video_voice_seconds", "video_upload_retry_hours", "video_reel_runs_max", "video_streak_weeks"]),
    startAudience(), liveText("video_slow_speeds"), liveText("video_tags"), liveText("video_ground"), liveText("video_points"),
    liveText("video_season_ends"), liveText("video_music"),
  ]);
  return {
    maxSeconds: n.video_max_seconds, maxMb: n.video_max_mb, minFps: n.video_min_fps, tagsMax: n.video_tags_max, voiceSeconds: n.video_voice_seconds,
    retryHours: n.video_upload_retry_hours, reelRunsMax: n.video_reel_runs_max, streakFrom: n.video_streak_weeks,
    speeds: speeds(speed), tags: words(tags), ground: words(ground), points: points(spots), audience: audienceOf(audience), seasonEnds, music: songs(music),
  };
}

const KEYS: Record<keyof VideoSwitches, SwitchKey> = {
  record: "video_record", points17: "video_points_17", scorecard: "video_scorecard", compare: "video_compare", voice: "video_voice_notes", reels: "video_reels",
  recaps: "video_recaps", streaks: "video_streaks", boards: "video_boards", match: "video_official_match", clips: "video_event_clips", aiNotes: "video_ai_notes",
  askFrame: "video_ask_frame", everyone: "video_runs_public",
};
export async function videoSwitches(): Promise<VideoSwitches> {
  const names = Object.keys(KEYS) as (keyof VideoSwitches)[];
  const on = await Promise.all(names.map((k) => readLiveFlag(KEYS[k])));
  return Object.fromEntries(names.map((k, i) => [k, on[i] ?? false])) as VideoSwitches;
}
