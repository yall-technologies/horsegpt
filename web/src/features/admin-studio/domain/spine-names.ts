// Day-1 spine names the Admin Studio controls read. Quoted so dead-end scans see a reader.
export const SPINE_TABLES = [
  "invite_waitlist", "parent_handoff_tokens", "rate_limit_rules", "country_allowlist",
  "vetvault_access_grants", "lent_card_shares", "business_team_roles", "crm_subscriptions",
  "crm_audience_view", "crm_broadcasts", "business_ai_questions", "business_scheduled_posts",
  "crm_export_audit", "ai_assistants", "user_shell_pins", "user_ai_context",
  "setting_definitions", "settings_snapshots", "admin_webauthn_credentials",
  "roles", "role_capabilities", "user_scope_roles", "affiliate_ledger", "affiliate_tax_year",
  "tax_w9", "ledger_entries", "idempotency_keys", "webhook_events",
  "claim_match_queue", "proactive_triggers", "proactive_nudges", "report_formats",
  "unclaimed_events", "match_candidates", "result_money_fingerprints", "owner_of_record",
  "paper_field_maps", "horse_name_aliases", "match_undo_log", "result_conflict_flags",
  "horse_ownership_shares", "haul_trip_shares", "taxonomy_aliases", "show_office_timer_hooks",
  "ancestor_stubs", "smart_links", "member_match_suggestions", "self_referral_guards",
  "profile_claim_binds", "match_coverage_register", "townless_name_bucket", "match_review_queue",
] as const;

export const SPINE_RPCS = [
  "display_name_safe", "crm_audience_contact", "ledger_tx_balanced",
  "studio_retry_webhook", "claim_match_after_otp", "invite_status", "invite_open",
  "resolve_smart_link", "smart_link_hint", "promote_ident_to_yalls_id",
  "self_referral_blocked", "match_record_veto", "setting_int",
] as const;
