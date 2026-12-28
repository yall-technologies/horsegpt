import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Admin and support: what this app owns and touches. Checked by scripts/manifest_check.py in the gate (code must match it).
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "admin-support",
  name: "Admin and support",
  status: "rebuilt",
  owns: ["admin_ai_usage", "admin_audit_log", "admin_correct_inviter", "admin_data_request_set", "admin_data_requests", "admin_decide_event_claim", "admin_decide_producer", "admin_find_members", "admin_registry_claims", "admin_report_log", "admin_reported_group_item", "admin_reported_message", "admin_reports", "admin_resolve_report", "admin_save_ai_account", "admin_save_ai_model", "admin_save_ai_preset", "admin_set_ai_account_key", "admin_set_member_status", "admin_set_phone_country", "admin_set_plan_limits", "admin_set_preset_model", "admin_set_setting", "admin_set_ticket_status", "admin_support_reply", "admin_support_tickets", "ai_account_secret", "ai_accounts", "ai_models", "ai_preset_models", "ai_presets", "ai_usage", "answer_test_questions", "answer_test_results", "answer_test_runs", "data_request_create", "data_requests", "feature_switches", "flags", "invite_links", "invite_list", "knowledge_sources", "member_card", "my_data_export", "my_reports", "phone_countries", "reports", "support", "support_messages", "support_replies", "support_ticket_create", "support_ticket_reply", "support_tickets", "system_settings", "admin_empty_search_close", "admin_empty_searches", "empty_search_note", "support_ticket_close", "admin_decide_link_claim", "admin_link_claims", "admin_answer_feedback_summary", "admin_answer_report_resolve", "admin_answer_reports", "answer_reports", "admin_photo_match_decide", "admin_dispute_settle", "admin_bid_flag_decide", "admin_scam_sign_save", "admin_scam_sign_set", "scam_signs", "admin_second_looks", "admin_second_look_decide", "admin_member_payments", "admin_refund_again", "admin_start_refund", "admin_cash", "admin_add_knowledge", "admin_ack_alert", "admin_alerts", "admin_desk", "admin_desk_numbers", "admin_desk_set", "admin_help_save", "admin_history", "admin_history_export", "admin_impersonation_end", "admin_impersonation_start", "admin_legal_list", "admin_legal_set", "admin_list_admins", "admin_looks", "admin_member_look", "admin_note_add", "admin_note_remove", "admin_notes", "admin_reply_save", "admin_request_refund", "admin_rule_decide", "admin_rule_history", "admin_rule_plan", "admin_rule_plans", "admin_rule_put_back", "admin_rule_set", "admin_rules", "admin_rules_back_to", "admin_rules_since", "admin_sort_rule_save", "admin_sort_rules", "admin_source_set", "admin_sources", "admin_staff_remove", "admin_staff_save", "admin_suggestion_answer", "admin_switch_audience", "admin_switch_audiences", "admin_watch_now", "admin_word_set", "admin_words", "app_state", "area_suggestion_votes", "area_suggestions", "help_articles", "help_list", "hidden_tell_owner", "import_stop", "my_hidden_items", "payout_stop", "rule_facts", "rule_plans", "rule_problem", "rule_rows", "rule_write", "second_look_ask", "second_looks", "staff_notes", "suggestion_answers", "suggestion_board", "suggestion_limit", "support_desk", "support_my_rating", "support_rate", "support_sort", "support_sort_rules", "svc_rule_plans_run", "svc_support_quiet_close", "svc_watch", "watch_alert", "watch_counts", "word_check", "word_list"],
  reads: ["event_claims", "events", "producer_applications", "accounts", "animals", "invite_chain", "my_blocks", "plans", "profiles", "revoke_invite", "feature_flags", "listing_photo_hashes", "listings", "animal_disputes", "auction_bid_flags", "auction_lots", "auctions", "prompt_publish", "prompts", "evening_reports", "invoices", "is_adult_account", "is_owner", "refunds"],
  routes: ["/admin", "/admin/ai", "/admin/ai-accounts", "/admin/answer-test", "/admin/answer-test/[id]", "/admin/audit", "/admin/business", "/admin/cash", "/admin/claims", "/admin/data-requests", "/admin/directory", "/admin/directory/[id]", "/admin/invites", "/admin/invites/export", "/admin/knowledge", "/admin/members", "/admin/members/[no]", "/admin/phone-countries", "/admin/plans", "/admin/reports", "/admin/same-names", "/admin/settings", "/admin/sport-results", "/admin/support", "/admin/support-replies", "/admin/support/[id]", "/admin/visibility", "/admin/wiki", "/audit", "/support", "/support/[id]", "/support/data", "/support/data/export", "/support/new", "/api/admin/history", "/api/cron/admin", "/studio/alerts", "/studio/audit", "/studio/help", "/studio/legal", "/studio/second-looks", "/studio/settings", "/studio/sources", "/studio/staff", "/studio/suggestions", "/studio/support-sorting", "/studio/words", "/suggestions", "/support/hidden"],
  aiTools: [],
  switches: ["refund_desk", "second_looks", "word_list"],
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
    { layer: "platform", label: "Alerts", route: "/studio/alerts" },
    { layer: "platform", label: "Staff", route: "/studio/staff" },
    { layer: "platform", label: "Sources", route: "/studio/sources" },
    { layer: "platform", label: "Help pages", route: "/studio/help" },
    { layer: "platform", label: "Suggestions", route: "/studio/suggestions" },
    { layer: "platform", label: "Second looks", route: "/studio/second-looks" },
    { layer: "platform", label: "Legal letters", route: "/studio/legal" },
    { layer: "platform", label: "Word list", route: "/studio/words" },
    { layer: "platform", label: "Support sorting", route: "/studio/support-sorting" },
    { layer: "platform", label: "Plans and AI limits", route: "/admin/plans" },
    { layer: "platform", label: "AI accounts", route: "/admin/ai-accounts" },
  ],
} as const satisfies AppManifest;
