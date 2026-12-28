import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Video AI (RunClock): times a run from its own video, keeps the run, and looks at rides, hooves and saddles.
// Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "video-ai",
  name: "Video AI",
  status: "rebuilt",
  owns: [
    "ai_reviews", "video_comments", "video_runs", "video_run_marks", "video_mark_edits", "video_run_notes", "video_run_reports", "video_patterns", "video_models", "video_event_sources", "video_clips",
    "video_arenas", "video_board", "video_clip_claim", "video_clip_list", "video_comment_list", "video_logs_filmed", "video_mark_set", "video_me_ok", "video_model_ok", "video_note_save", "video_official_matches",
    "video_on_this_day", "video_recap", "video_run_audience", "video_run_cards", "video_run_edit", "video_run_get", "video_run_list", "video_run_official", "video_run_report", "video_run_save", "video_start_audience", "video_streak",
    "admin_video_claim_answer", "admin_video_claims", "admin_video_clips_cut", "admin_video_model_set", "admin_video_models", "admin_video_pattern_save", "admin_video_report_close", "admin_video_reports",
    "admin_video_patterns", "admin_video_run_unhide", "admin_video_runs_hidden", "admin_video_source_save", "admin_video_sources"
  ],
  reads: ["animal_find_by_number", "animal_identifier_add", "animals", "care_records", "coaching_share_handle", "horse_video_tie", "photos", "training_logs"],
  routes: [
    "/video", "/video/[logId]", "/video/[logId]/scorecard", "/video/arenas", "/video/arenas/[arena]", "/video/clips", "/video/compare", "/video/everyone", "/video/identify", "/video/library",
    "/video/record", "/video/reels", "/admin/video", "/video/new/[kind]", "/video/review/[id]", "/video/run-clock", "/api/vision/review", "/api/vision/run"
  ],
  aiTools: [],
  switches: [
    "app_video_ai", "video_ai_notes", "video_ask_frame", "video_boards", "video_compare", "video_event_clips", "video_official_match", "video_points_17", "video_recaps", "video_record", "video_reels",
    "video_runs_public", "video_scorecard", "video_streaks", "video_voice_notes", "video_voice_to_young"
  ],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["entry_run_result"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["video_run"],
  store: STORE["video-ai"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
