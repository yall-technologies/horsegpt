import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// My Horses (StableBook): moved into this folder by Phase 3 Track B. Status stays "legacy" until the Phase 3 join-up
// regenerates catalog.ts (a shared file) and flips it to rebuilt. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "my-horses",
  name: "My horses",
  status: "rebuilt",
  owns: ["_my_horses_set", "access_give", "access_list", "admin_chip_lookups", "admin_horse_fixes", "admin_view_as_horses", "animal_parentage", "animal_ties_level_sync", "animal_words_check", "animals", "animals_add_owner_tie", "animals_claimed_clear", "animals_locked_guard", "animals_parent_typed", "can_add_animal_records", "can_edit_animal", "can_manage_animal", "can_view_animal", "chip_lookups", "chip_tell_owner", "dna_order_events", "dna_order_start", "dna_order_step", "dna_orders", "fact_current", "fact_fields", "fact_offer", "fact_pick", "fact_rank", "fact_rules_save", "fact_source_rank", "fact_write", "find_by_chip", "helper_preset_save", "helper_presets", "horse_facts", "horse_field_locks", "horse_fields", "horse_fix_request", "horse_fix_settle", "horse_group_ok", "horse_lent_cards", "horse_lent_opens", "horse_level", "horse_media", "horse_media_add", "horse_media_set", "horse_my_level", "horse_unclaimed_claim", "lent_card_end", "lent_card_make", "lent_card_open", "lent_cards_for", "locked_fields", "members_horse_card", "my_horses_alert_rule_save", "my_horses_alert_rules", "my_horses_alerts_run", "my_horses_events", "my_horses_health", "my_horses_measure_value", "my_horses_telemetry_roll", "my_horses_track", "ownership_apply", "ownership_below", "ownership_chain_check", "ownership_pages_above", "ownership_real", "ownership_real_build", "ownership_real_refresh", "ownership_requests", "ownership_shares", "ownership_signer", "ownership_signers", "ownership_sync_from_ties", "ownership_tie_copy", "ownership_total_assert", "parent_candidates", "parent_link", "parent_unclaimed_make", "public_horse_card", "public_horse_search", "racing_partnership_save", "shares_for", "shares_holder_find", "shares_request", "shares_sign", "sync_op_begin", "sync_op_finish", "sync_ops", "tie_level_rank", "tie_level_word", "word_fold", "word_labels", "word_list", "word_lists", "word_match", "word_save"],
  reads: ["admin_ack_alert", "admin_alerts", "animal_ties", "feature_switches", "photos", "program_enrollments", "programs", "records", "telemetry_daily", "telemetry_measures", "upload_create", "uploads"],
  routes: ["/admin/my-horses", "/admin/my-horses/chips", "/admin/my-horses/dna", "/admin/my-horses/fixes", "/admin/my-horses/health", "/admin/my-horses/lists", "/admin/my-horses/view-as", "/admin/my-horses/words", "/api/claims", "/api/cron/my-horses", "/api/my-horses/sync", "/claims", "/claims/[id]", "/horse", "/horse/[slug]", "/horse/card/[token]", "/horse/find", "/horse/m/[id]", "/horses", "/horses/[id]", "/horses/[id]/dna", "/horses/[id]/edit", "/horses/[id]/people", "/horses/[id]/people/[line]", "/horses/[id]/people/history", "/horses/[id]/people/new", "/horses/[id]/people/sell", "/horses/[id]/people/shares", "/horses/[id]/people/shares/racing", "/horses/[id]/share", "/horses/chip", "/horses/compare", "/horses/registry"],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  store: STORE["my-horses"],
  capabilities: [],
  panels: [{ layer: "platform", label: "My Horses", route: "/admin/my-horses" }],
} as const satisfies AppManifest;
