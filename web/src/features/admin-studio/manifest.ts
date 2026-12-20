import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "admin-studio",
  name: "Admin Studio",
  status: "rebuilt",
  owns: ["starter_asks", "starter_ask_requirements", "starter_save_ask", "starter_triage_ask", "starter_switch_on", "starter_rule_mode", "audit_reason_min", "roadmap_items", "studio_create_roadmap_item", "studio_update_roadmap_item", "playbooks", "playbook_steps", "proof_runs", "proof_steps", "proof_gaps", "change_requests", "edit_registry", "builder_runs", "studio_link_ask", "studio_save_edit", "builder_next_item", "builder_claim_next", "playbook_problem", "rulebook_orgs", "rulebook_programs", "rulebook_links", "rulebook_rules", "rulebook_changes", "rulebook_settings", "rulebook_watch_pages", "rulebook_decide_org", "rulebook_decide_link", "rulebook_mark_change_reviewed", "rulebook_set_setting", "rulebook_record_page_check", "roadmap_change_requests", "studio_create_roadmap_change_request", "studio_list_roadmap_change_requests", "studio_decide_roadmap_change_request"],
  reads: ["feature_flags", "system_settings", "admin_set_flag", "admin_set_setting", "setting_definitions", "claim_match_queue", "webhook_events", "roles", "studio_retry_webhook", "invite_waitlist", "parent_handoff_tokens", "rate_limit_rules", "country_allowlist", "vetvault_access_grants", "lent_card_shares", "business_team_roles", "crm_subscriptions", "crm_audience_view", "crm_broadcasts", "business_ai_questions", "business_scheduled_posts", "crm_export_audit", "ai_assistants", "user_shell_pins", "user_ai_context", "settings_snapshots", "admin_webauthn_credentials", "role_capabilities", "user_scope_roles", "affiliate_ledger", "affiliate_tax_year", "tax_w9", "ledger_entries", "idempotency_keys", "proactive_triggers", "proactive_nudges", "report_formats", "unclaimed_events", "match_candidates", "result_money_fingerprints", "owner_of_record", "paper_field_maps", "horse_name_aliases", "match_undo_log", "result_conflict_flags", "horse_ownership_shares", "haul_trip_shares", "taxonomy_aliases", "show_office_timer_hooks", "ancestor_stubs", "smart_links", "member_match_suggestions", "self_referral_guards", "profile_claim_binds", "match_coverage_register", "townless_name_bucket", "match_review_queue", "display_name_safe", "crm_audience_contact", "ledger_tx_balanced", "claim_match_after_otp", "resolve_smart_link", "smart_link_hint", "promote_ident_to_yalls_id", "self_referral_blocked", "match_record_veto", "setting_int"],
  routes: ["/studio", "/studio/starter", "/studio/roadmap", "/studio/asks", "/studio/proof", "/studio/builder", "/studio/registry", "/studio/switches", "/studio/rules", "/studio/rulebook", "/studio/locks"],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  store: STORE["admin-studio"],
  capabilities: [],
  panels: [
    { layer: "platform", label: "Starter", route: "/studio/starter" },
    { layer: "platform", label: "Roadmap", route: "/studio/roadmap" },
    { layer: "platform", label: "Asks", route: "/studio/asks" },
    { layer: "platform", label: "Proof", route: "/studio/proof" },
    { layer: "platform", label: "Builder", route: "/studio/builder" },
    { layer: "platform", label: "Registry", route: "/studio/registry" },
    { layer: "platform", label: "Switches", route: "/studio/switches" },
    { layer: "platform", label: "Rules", route: "/studio/rules" },
    { layer: "platform", label: "Rulebook", route: "/studio/rulebook" },
    { layer: "platform", label: "Locks", route: "/studio/locks" },
  ],
} as const satisfies AppManifest;
