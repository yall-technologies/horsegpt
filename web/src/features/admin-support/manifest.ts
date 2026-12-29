import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Admin and support: what this app owns and touches. Checked by scripts/manifest_check.py in the gate (code must match it).
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "admin-support",
  name: "Admin and support",
  status: "rebuilt",
  owns: ["admin_ai_answers", "admin_ai_speed", "admin_ai_usage", "admin_answer_feedback_summary", "admin_answer_report_resolve", "admin_answer_reports", "admin_audit_log", "admin_bid_flag_decide", "admin_cash", "admin_correct_inviter", "admin_data_request_set", "admin_data_requests", "admin_decide_event_claim", "admin_decide_link_claim", "admin_decide_producer", "admin_dispute_settle", "admin_empty_search_close", "admin_empty_searches", "admin_find_members", "admin_link_claims", "admin_member_payments", "admin_page_address_remove", "admin_photo_match_decide", "admin_refund_again", "admin_registry_claims", "admin_report_log", "admin_reported_group_item", "admin_reported_message", "admin_reports", "admin_resolve_report", "admin_save_ai_account", "admin_save_ai_model", "admin_save_ai_preset", "admin_scam_sign_save", "admin_scam_sign_set", "admin_second_look_decide", "admin_second_looks", "admin_set_ai_account_key", "admin_set_ai_account_place", "admin_set_member_status", "admin_set_phone_country", "admin_set_plan_limits", "admin_set_preset_model", "admin_set_setting", "admin_set_ticket_status", "admin_start_refund", "admin_support_reply", "admin_support_tickets", "ai_account_secret", "ai_accounts", "ai_models", "ai_preset_models", "ai_presets", "ai_usage", "ai_use_give_back", "answer_reports", "answer_test_questions", "answer_test_results", "answer_test_runs", "answer_test_save_run", "data_request_create", "data_requests", "empty_search_note", "feature_switches", "flags", "invite_links", "invite_list", "knowledge_sources", "member_card", "my_data_export", "my_reports", "phone_countries", "reports", "scam_signs", "support", "support_messages", "support_replies", "support_ticket_close", "support_ticket_create", "support_ticket_reply", "support_tickets", "system_settings"],
  reads: ["event_claims", "events", "producer_applications", "accounts", "animals", "invite_chain", "my_blocks", "plans", "profiles", "revoke_invite", "feature_flags", "listing_photo_hashes", "listings", "animal_disputes", "auction_bid_flags", "auction_lots", "auctions"],
  routes: ["/admin", "/admin/ai", "/admin/ai-accounts", "/admin/answer-test", "/admin/answer-test/[id]", "/admin/audit", "/admin/business", "/admin/cash", "/admin/claims", "/admin/data-requests", "/admin/directory", "/admin/directory/[id]", "/admin/invites", "/admin/invites/export", "/admin/knowledge", "/admin/members", "/admin/members/[no]", "/admin/phone-countries", "/admin/plans", "/admin/reports", "/admin/same-names", "/admin/settings", "/admin/sport-results", "/admin/support", "/admin/support-replies", "/admin/support/[id]", "/admin/visibility", "/admin/wiki", "/audit", "/support", "/support/[id]", "/support/data", "/support/data/export", "/support/new"],
  aiTools: [],
  switches: ["refund_desk"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["person"],
  consumedNodeTypes: ["crm_subscription_consent"],
  emittedEvents: [],
  graphPathways: ["admin_support", "crm_consent"],
  store: STORE["admin-support"],
  capabilities: [],
  panels: [
    { layer: "platform", label: "Settings", route: "/admin/settings" },
    { layer: "platform", label: "Plans and AI limits", route: "/admin/plans" },
    { layer: "platform", label: "AI accounts", route: "/admin/ai-accounts" },
  ],
} as const satisfies AppManifest;
