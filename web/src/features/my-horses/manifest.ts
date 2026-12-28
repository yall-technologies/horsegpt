import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// My horses: adding and editing a horse, photos, numbers, life story, history, pedigree notes, following. The horse page's other tabs
// still live in the old folders. Checked by scripts/manifest_check.py in the gate (code must match it).
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "my-horses",
  name: "My horses",
  status: "legacy",
  owns: ["animal_photos", "pedigree_notes", "horse_revisions", "animal_identifier_add", "animal_identifier_remove", "horse_milestones", "horse_life", "horse_tags", "horse_alerts",
    "horse_tag_save", "horse_tag_mine", "horse_tag_open", "horse_tag_tell", "horse_tag_inbox", "horse_alert_post", "horse_alert_found", "horse_alerts_open",
    "horse_heights", "horse_id_photos", "horse_by_chip", "horse_lists", "horse_list_items", "horse_star",
    "horse_cards", "horse_views", "horse_card_make", "horse_card_stop", "horse_card_open", "horse_viewed", "horse_followers", "horse_follower_remove", "horse_person_contacts", "horse_person_contact_save", "horse_dna_tests", "horse_record_answers", "horse_record_answer", "horse_result_videos", "horse_video_tie", "horse_video_links", "horse_locked", "horse_quiet_events", "horse_merges", "horse_merge", "horse_unmerge", "my_merged_copies", "horse_card_pedigree"],
  reads: ["animal_name_check", "animal_parentage", "animal_ties", "animals", "can_edit_animal", "can_manage_animal", "care_records", "follows", "horse_place", "my_tied_animal_ids", "notifications", "photos", "profiles", "registry_my_links", "results", "system_settings", "training_logs"],
  routes: ["/horses/new", "/horses/week", "/horses/named/[name]", "/horses/following", "/horses/[id]/history", "/horses/[id]/safety", "/horses/[id]/poster", "/horses/[id]/passport", "/horses/missing", "/horses/manage", "/horses/new/many", "/horses/[id]/pedigree", "/horses/[id]/pedigree/picture", "/horses/compare", "/horses/names", "/horses/[id]/dna", "/horses/[id]/cards", "/horses/[id]/audience", "/horses/[id]/same", "/horses/[id]/record", "/horses/[id]/record/download", "/horses/[id]/people/sell/paper", "/card/[token]", "/card/[token]/picture", "/card/[token]/pedigree", "/tag/[token]"],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["animal"],
  consumedNodeTypes: ["person"],
  emittedEvents: [],
  graphPathways: ["my_horses_owned_by", "my_horses_ridden_by"],
  store: STORE["my-horses"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
