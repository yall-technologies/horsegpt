import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Results and standings (StatBook): what this app owns and touches. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, lists, visibility defaults) are NOT here: they are rows in the database, changed on the
// admin panel and logged. Published results are read from the results database through key-gated read functions.
export const manifest = {
  id: "results-standings",
  name: "Results and standings",
  status: "rebuilt",
  owns: [
    "admin_decide_record_claim", "admin_decide_run", "admin_open_fan_pick", "admin_save_standings_board",
    "admin_score_fan_pick", "admin_set_correction", "admin_set_result_audience_default",
    "admin_set_results_list_item", "admin_set_results_source", "admin_sport_result_decide", "alert_targets",
    "answer_trivia", "app_runs", "app_runs_sync_audience", "appeal_run", "arena_events", "arena_records",
    "arena_regulars", "arenas", "award_badge", "challenge_members", "challenge_visible", "result_challenges",
    "claim_rider_record", "entry_fees", "fan_leaderboard", "fan_pick_entries", "fan_picks", "fan_vote_tally",
    "fan_votes", "follow_target", "give_result_consent", "join_challenge", "link_result_to_horse", "make_fan_pick",
    "result_badges", "my_run_fees", "pin_result_follow", "request_correction", "result_alert_log", "result_alert_opened",
    "result_alerts_sent", "result_audience_default", "result_audience_defaults", "result_briefs", "result_consents",
    "result_corrections", "admin_add_trivia", "results_source_seen", "results_sources_local_seen", "my_held_runs", "run_auto_reasons", "run_time_seconds", "app_runs_auto_check", "result_event_pages", "result_follows", "result_follows_count", "result_horse_links", "result_reviews",
    "result_open_days", "result_rider_prefs", "results", "results_alert_on_post", "results_class_alerts", "results_digest", "results_health_alerts", "results_health_card", "results_lists", "results_live_now", "results_opened", "results_owner_active", "results_parent_of", "results_public_view", "results_send_alert",
    "results_setting_int", "results_settings", "results_sources", "results_switch_on", "results_switches", "results_telemetry_roll",
    "review_run", "rider_record_claims", "run_media", "run_media_own_video", "run_media_remove", "run_public_ok", "run_review_apply", "run_review_state",
    "run_scores", "run_visibility_default", "save_arena", "score_challenge", "season_goals",
    "season_goals_money_default", "set_follow_lead", "set_result_event_page", "set_rider_name_choice", "snapshot_standings",
    "sport_result_appeal", "sport_result_counts", "sport_result_dispute", "sport_result_submit",
    "sport_result_upload_log", "sport_result_uploads", "standings", "standings_boards", "standings_snapshots", "start_challenge", "telemetry_daily", "telemetry_measures", "telemetry_track",
    "trivia_answers", "trivia_questions", "unfollow_target", "unlink_result_horse", "unreview_run"
  ],
  reads: ["admin_set_flag", "admin_set_setting", "class_divisions", "classes", "data_sources", "event_schedule", "event_streams", "event_updates", "events", "feature_flags", "my_entries", "profiles", "system_settings", "upload_link_record", "uploads"],
  routes: [
    "/add-results", "/add-results/sports", "/r/[slug]", "/results", "/results/arenas", "/results/brief", "/results/challenges", "/results/compare", "/results/coverage",
    "/results/disciplines", "/results/event/[src]/[ref]", "/results/find", "/results/following", "/results/games", "/results/leaders", "/results/live/[event]", "/results/live/[event]/arenas",
    "/results/horse/[src]/[ref]", "/results/judge/[ref]", "/results/me", "/results/plan", "/results/points", "/results/review", "/results/rider/[src]/[ref]", "/results/run/[id]/media", "/results/run/[id]/scorecard", "/results/studio", "/results/today",
    "/standings"
  ],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  store: STORE["results-standings"],
  capabilities: [
    { key: "results:read", label: "See results and standings", layer: "platform" },
    { key: "results:add_run", label: "Add a run", layer: "platform" },
    { key: "results:review", label: "Confirm or flag a rider-added run", layer: "platform" },
    { key: "results:appeal", label: "Appeal a review decision", layer: "platform" },
    { key: "results:link_horse", label: "Link a result to a horse", layer: "platform" },
    { key: "results:claim_rider", label: "Claim rider records", layer: "platform" },
    { key: "results:upload", label: "Upload event results", layer: "workspace" },
    { key: "results:publish_event", label: "Turn an event's public results page on or off", layer: "workspace" },
    { key: "results:admin_review", label: "Decide reviews, appeals and claims", layer: "platform" },
    { key: "results:sources", label: "Switch results sources on or off", layer: "platform" },
    { key: "results:follow", label: "Follow horses, riders and events", layer: "platform" },
    { key: "results:challenge", label: "Start and join challenges", layer: "platform" },
    { key: "results:pick", label: "Play fan picks, votes and trivia", layer: "platform" },
    { key: "results:goal", label: "Set season goals", layer: "platform" },
    { key: "results:correction", label: "Ask for a result correction", layer: "platform" },
    { key: "results:attach_media", label: "Attach video and splits to a run", layer: "platform" },
    { key: "results:admin_boards", label: "Edit standings boards", layer: "platform" },
    { key: "results:admin_games", label: "Run fan games and trivia", layer: "platform" },
  ],
  panels: [],
} as const satisfies AppManifest;
