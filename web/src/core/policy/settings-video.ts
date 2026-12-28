// horsegpt.system_settings keys of the Video app (change file 20261226235000). Bounds match each row's min/max; the row wins live.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;

export const VIDEO_SETTINGS = {
  vision_daily_limit: { table: S, kind: "integer", owner: "video-ai", min: 1, max: 500 },
  vision_match_photos: { table: S, kind: "integer", owner: "video-ai", min: 1, max: 12 },
  video_shares_per_day: { table: S, kind: "integer", owner: "video-ai", min: 1, max: 1000 },
  video_max_seconds: { table: S, kind: "integer", owner: "video-ai", min: 0, max: 3600 },
  video_max_mb: { table: S, kind: "integer", owner: "video-ai", min: 0, max: 500 },
  video_min_fps: { table: S, kind: "integer", owner: "video-ai", min: 10, max: 240 },
  video_browse_shown: { table: S, kind: "integer", owner: "video-ai", min: 6, max: 100 },
  video_board_shown: { table: S, kind: "integer", owner: "video-ai", min: 3, max: 200 },
  video_tags_max: { table: S, kind: "integer", owner: "video-ai", min: 0, max: 50 },
  video_voice_seconds: { table: S, kind: "integer", owner: "video-ai", min: 5, max: 600 },
  video_match_days: { table: S, kind: "integer", owner: "video-ai", min: 0, max: 14 },
  video_streak_weeks: { table: S, kind: "integer", owner: "video-ai", min: 1, max: 52 },
  video_recap_runs_min: { table: S, kind: "integer", owner: "video-ai", min: 1, max: 100 },
  video_upload_retry_hours: { table: S, kind: "integer", owner: "video-ai", min: 1, max: 720 },
  video_reel_runs_max: { table: S, kind: "integer", owner: "video-ai", min: 1, max: 50 },
  video_ad_fee_percent: { table: S, kind: "integer", owner: "video-ai", min: 6, max: 10 },
  video_ad_member_percent: { table: S, kind: "integer", owner: "video-ai", min: 0, max: 100 },
  video_clip_fee_cents: { table: S, kind: "integer", owner: "video-ai", min: 0, max: 10_000 },
  video_clip_seconds: { table: S, kind: "integer", owner: "video-ai", min: 10, max: 600 },
  video_ai_frames: { table: S, kind: "integer", owner: "video-ai", min: 1, max: 12 },
  video_default_audience: { table: S, kind: "text", owner: "video-ai", maxLength: 20 },
  video_default_audience_young: { table: S, kind: "text", owner: "video-ai", maxLength: 20 },
  video_slow_speeds: { table: S, kind: "text", owner: "video-ai", maxLength: 80 },
  video_tags: { table: S, kind: "text", owner: "video-ai", maxLength: 1000 },
  video_ground: { table: S, kind: "text", owner: "video-ai", maxLength: 400 },
  video_points: { table: S, kind: "text", owner: "video-ai", maxLength: 1000 },
  video_season_ends: { table: S, kind: "text", owner: "video-ai", maxLength: 5 },
  video_gait_words: { table: S, kind: "text", owner: "video-ai", maxLength: 600 },
  video_music: { table: S, kind: "text", owner: "video-ai", maxLength: 4000 },
} as const satisfies Record<string, PolicySpec>;
