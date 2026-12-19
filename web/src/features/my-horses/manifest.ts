import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// My Horses (StableBook): moved into this folder by Phase 3 Track B. Status stays "legacy" until the Phase 3 join-up
// regenerates catalog.ts (a shared file) and flips it to rebuilt. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "my-horses",
  name: "My horses",
  status: "legacy",
  owns: ["access_give", "access_list", "animal_ties_level_sync", "animal_words_check", "animals", "can_add_animal_records", "can_edit_animal", "can_manage_animal", "can_view_animal", "helper_preset_save", "helper_presets", "horse_lent_cards", "horse_lent_opens", "horse_level", "horse_my_level", "lent_card_end", "lent_card_make", "lent_card_open", "lent_cards_for", "my_horses_events", "ownership_apply", "ownership_below", "ownership_chain_check", "ownership_pages_above", "ownership_real", "ownership_real_build", "ownership_real_refresh", "ownership_requests", "ownership_shares", "ownership_signer", "ownership_signers", "ownership_sync_from_ties", "ownership_tie_copy", "ownership_total_assert", "racing_partnership_save", "shares_for", "shares_holder_find", "shares_request", "shares_sign", "tie_level_rank", "tie_level_word", "word_fold", "word_labels", "word_list", "word_lists", "word_match", "word_save"],
  reads: ["feature_switches", "photos", "program_enrollments", "programs", "records", "upload_create", "uploads"],
  routes: ["/api/claims", "/claims", "/claims/[id]", "/horse", "/horse/[slug]", "/horse/card/[token]", "/horses", "/horses/[id]", "/horses/[id]/edit", "/horses/[id]/people", "/horses/[id]/people/[line]", "/horses/[id]/people/history", "/horses/[id]/people/new", "/horses/[id]/people/sell", "/horses/[id]/people/shares", "/horses/[id]/people/shares/racing", "/horses/[id]/share", "/horses/registry"],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  store: STORE["my-horses"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
