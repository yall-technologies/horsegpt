import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Riding and training: GPS rides, the training log, goals, plans, rider fitness, safety check-ins and video coaching.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "riding-training",
  name: "Riding and training",
  status: "rebuilt",
  owns: ["training_logs", "rider_goals", "training_plans", "ride_lists", "ride_prefs", "plan_checkins", "plan_copy", "public_plan_list", "ride_badge_board", "ride_challenge_board", "ride_challenge_join", "ride_challenge_people", "ride_challenges", "ride_comments", "ride_devices", "ride_feed", "ride_heart", "ride_kudos", "ride_list_save", "ride_live_links", "ride_markers", "ride_open_card", "ride_places", "ride_route_board", "ride_routes", "ride_runs", "ride_tracks", "trail_reports", "video_shares", "coaching_list", "coaching_log", "coaching_comments", "coaching_share_handle", "training_summary", "safety_start", "safety_ping", "safety_alert_now", "safety_done", "safety_extend", "safety_watching", "live_link_start", "live_link_ping", "live_link_stop", "live_link_read", "live_links_watching"],
  reads: ["calendar_events", "follows", "goals", "member_card", "member_search", "my_connections", "safe_name", "settings_get", "video_comments", "video_logs_filmed"],
  routes: ["/admin/riding-lists", "/coaching", "/coaching/[logId]", "/live/[token]", "/ride", "/ride/[id]", "/ride/arena", "/ride/arena/[id]", "/ride/billing", "/ride/challenges", "/ride/challenges/[id]", "/ride/day", "/ride/day/[id]", "/ride/devices", "/ride/exercises", "/ride/feed", "/ride/fitness", "/ride/goals", "/ride/log", "/ride/more", "/ride/plans", "/ride/plans/[id]", "/ride/plans/new", "/ride/progress", "/ride/routes", "/ride/routes/[id]", "/ride/safety", "/ride/sessions", "/ride/settings", "/ride/summary", "/ride/track", "/ride/trails"],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["animal"],
  consumedNodeTypes: ["person"],
  emittedEvents: [],
  graphPathways: ["riding_train"],
  store: STORE["riding-training"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
