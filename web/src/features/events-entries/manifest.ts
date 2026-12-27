import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "events-entries",
  name: "ShowDay",
  status: "rebuilt",
  owns: ["lane2_shows", "lane2_entries", "lane2_cart_papers", "lane2_packets", "lane2_outbox", "lane2_rules", "lane2_coggins_ready", "lane2_rule_int", "lane2_claim_invite", "lane2_claim_invites",
    "entry_requests", "event_credits", "event_office_payments", "event_finds", "event_find_turns", "event_timers", "timer_reads", "video_partners", "video_partner_sales", "run_clips", "event_follows", "event_season_budgets", "admin_event_find_decide", "admin_video_partner_save", "admin_video_sales_save", "calendar_feed_shows", "class_splits", "entry_request", "entry_request_answer", "entry_requests_list", "event_credit_left", "event_credit_use", "event_find_searched", "event_find_searches_next", "event_finds_save", "event_follow_notices_run", "event_follow_set", "event_owed_by", "event_owed_list", "event_stall_friends", "my_event_follow", "office_take_payment", "run_clip_drop", "run_clip_opened", "run_clips_add", "run_clips_list", "timer_pair", "timer_set", "timer_take", "video_partners_on",
    "event_edit_votes", "event_edits", "event_invites", "event_not_same", "event_notices", "event_partners", "event_payments", "event_questions", "event_sources", "event_venue_reviews", "event_venues", "event_waitlist", "outside_entries", "admin_event_copies", "admin_event_same", "admin_event_source_set", "entries_send", "event_edit_agree", "event_edit_decide", "event_edit_send", "event_edits_open", "event_friends", "event_going_count", "event_has_office", "event_invite", "event_moved_to", "event_names_recheck", "event_notices_run", "event_people", "event_place_found", "event_places_wanted", "event_question_answer", "event_question_ask", "event_question_drop", "event_questions_list", "event_search_save", "event_source_done", "event_source_due", "event_spots", "event_venue_entries", "event_venue_review_drop", "event_venue_review_save", "event_venue_reviews_list", "events_find", "events_take_in", "guardian_teen_events", "my_event_owed", "outside_entry_drop", "outside_entry_save", "partner_answer", "partner_ask", "partner_asks", "record_event_payment", "refund_event_payment", "waitlist_join", "waitlist_leave"],
  reads: ["system_settings", "field_definitions", "field_values", "field_value_save", "graph_edges", "things", "idempotency_keys", "setting_int", "my_children", "guardian_my_teens", "animals", "classes", "entries", "event_rsvps", "event_saves", "event_extras", "office_ledger", "results", "event_ticket_types", "events", "haul_posts", "saved_alerts", "volunteer_shifts"],
  routes: ["/showday", "/showday/packet", "/events", "/events/[slug]/ics", "/events/[slug]/packet", "/events/alerts", "/events/mine", "/events/mine/csv", "/events/venues", "/events/venues/[venue]", "/admin/events", "/api/cron/events", "/api/timers"],
  aiTools: [{ name: "graph_read", risk: "read" }, { name: "graph_navigate", risk: "navigate" }],
  switches: ["app_events_entries", "graph_layer_on", "event_alerts", "event_card_pay", "event_going_names", "event_member_edits", "event_questions", "event_reviews", "event_waitlist", "events_outside_pull", "event_finds_chat", "event_finds_job", "event_timers", "event_timer_saves", "event_requests", "event_clips"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["event_show", "entry_run_result", "contract_legal_waiver"],
  consumedNodeTypes: ["animal", "person", "health_compliance_cert"],
  emittedEvents: ["showday.entry_saved", "showday.packet_queued"],
  graphPathways: ["events_entry", "contract_waiver", "health_cert"],
  store: STORE["events-entries"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
