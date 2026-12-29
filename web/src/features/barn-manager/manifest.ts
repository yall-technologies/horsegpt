import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Barn manager: the screens added since the first barn pages live here. The first pages (feed, chores, team, stock) still sit in
// components/barn and lib/data and are joined in through this app's two doors, so the status stays "legacy" until they move.
// Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "barn-manager",
  name: "Barn manager",
  status: "legacy",
  owns: ["barn_sites", "barn_member_cards", "barn_rules", "barn_pins", "barn_files", "barn_horse_cards", "barn_horse_jobs", "barn_job_ticks", "barn_keep_apart", "turnout_ticks", "chore_details", "chore_reports", "shift_templates", "shift_swaps", "stock_moves", "stock_orders", "stock_order_lines", "barn_repairs", "field_jobs", "boarder_requests", "barn_charges", "area_bookings", "barn_links", "barn_screens", "barn_pin_codes", "barn_code_looks", "barn_staff_pins", "barn_kiosk_misses", "barn_announcement_reads", "pinned_farms", "area_book", "barn_bookable", "barn_bookings_on", "barn_charges_bill", "barn_clock_in", "barn_clock_late", "barn_late_sends", "barn_code_set", "barn_code_show", "barn_find", "barn_horses_move", "barn_kid_scores", "barn_kiosk_clock", "barn_link_answer", "barn_link_ask", "barn_linked", "barn_member_add", "barn_pin_have", "barn_prices", "barn_take", "barn_pin_save", "barn_repair_done", "barn_screen_pair", "barn_screen_read", "barn_screen_start", "barn_split_do", "barn_split_look", "boarder_answer", "boarder_ask", "chore_reopen", "chore_report", "field_job_done", "shift_swap_answer", "shift_swap_ask", "stock_change", "stock_order_receive"],
  reads: ["animals", "barn_announcements", "barn_cameras", "barn_horses", "barn_places", "calendar_events", "can_see_horse", "checklist_ticks", "feature_flags", "feed_items", "inventory_items", "member_search", "page_search", "system_settings", "time_entries"],
  routes: ["/api/barn/files", "/api/barn/report", "/barn-announcements", "/barn/bookings", "/barn/charges", "/barn/checklists", "/barn/emergency", "/barn/feed", "/barn/fields", "/barn/find", "/barn/horses", "/barn/horses/[id]", "/barn/kids", "/barn/locations", "/barn/machines", "/barn/orders", "/barn/places", "/barn/places/[id]", "/barn/repairs", "/barn/reports", "/barn/requests", "/barn/settings", "/barn/stock", "/barn/tablet", "/barn/team", "/barn/tools", "/barn/turnout", "/barn/walk", "/barn/whiteboard", "/print/barn-feed", "/print/barn-labels", "/tv"],
  aiTools: [],
  switches: ["barn_team_search", "barn_kiosk", "barn_tv_pairing", "barn_codes", "barn_sub_ranches", "barn_split", "barn_kid_chores", "barn_requests", "barn_bookings", "barn_field_work"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["place_venue", "land_parcel_paddock", "equipment_vehicle", "team_role"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["barn_boarded_at", "team_role", "place_parcel", "equipment"],
  store: STORE["barn-manager"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
