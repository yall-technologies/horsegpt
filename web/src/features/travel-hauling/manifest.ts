import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Travel and hauling: trips with their horses, people, stops and papers, the haul sheet, packing lists, each state's rules, the hauling
// board, places to stop, trucks and trailers, and the roadside card. Checked by scripts/manifest_check.py in the gate (code must match it).
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "travel-hauling",
  name: "Travel and hauling",
  status: "legacy",
  owns: [
    "haul_posts", "haul_request_answer", "haul_request_quote", "haul_request_send", "haul_request_to_trip", "haul_requests_mine", "haul_review_drop", "haul_review_save", "haul_review_stats",
    "haul_reviews_of", "haul_spaces_left", "hauler_records", "horse_entry_rule_save", "horse_entry_rules", "horse_outbreak_order_save", "horse_outbreak_orders", "packing_lists", "review_report_decide", "review_report_send", "review_reports", "review_reports_open", "rig_checks", "rig_facts", "roadside_cards",
    "stop_fix_decide", "stop_fix_send", "stop_fixes", "stop_review_drop", "stop_review_save", "stop_review_stats", "stop_reviews_list", "stop_saves", "trip_horse_mark",
    "travel_name", "trip_horses", "trip_horses_list", "trip_own_horse_mark", "trip_people_list", "trip_person_add", "trip_person_answer", "trip_person_drop", "trip_shared", "trip_stop_reached", "trip_stops", "trip_update_add",
    "trip_updates_list", "trips", "trips_shared_with_me"
  ],
  reads: ["calendar_events", "equipment", "events", "system_settings"],
  routes: [
    "/travel", "/travel/entry-rules", "/travel/haul", "/travel/haul/hauler/[id]", "/travel/haul/requests", "/travel/packing", "/travel/rigs", "/travel/rigs/[id]",
    "/travel/roadside", "/travel/stops", "/travel/stops/[id]", "/travel/stops/new", "/travel/stops/review", "/travel/trips/[id]", "/travel/trips/[id]/edit",
    "/travel/trips/[id]/sheet", "/travel/trips/new"
  ],
  aiTools: [],
  switches: ["app_travel_hauling", "haul_requests", "haul_reviews", "stop_reviews", "trip_sharing", "weather_official_alerts"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["task_schedule_trip"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["travel_trip"],
  store: STORE["travel-hauling"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
