import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// My Horses (StableBook): moved into this folder by Phase 3 Track B. Status stays "legacy" until the Phase 3 join-up
// regenerates catalog.ts (a shared file) and flips it to rebuilt. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "my-horses",
  name: "My horses",
  status: "legacy",
  owns: ["animal_words_check", "animals", "can_edit_animal", "racing_partnership_save", "word_fold", "word_labels", "word_list", "word_lists", "word_match", "word_save"],
  reads: ["feature_switches", "photos", "program_enrollments", "programs", "records", "upload_create", "uploads"],
  routes: ["/api/claims", "/claims", "/claims/[id]", "/horse", "/horse/[slug]", "/horses", "/horses/[id]", "/horses/[id]/edit", "/horses/[id]/people", "/horses/[id]/people/[line]", "/horses/[id]/people/history", "/horses/[id]/people/new", "/horses/[id]/people/sell", "/horses/[id]/people/shares", "/horses/[id]/people/shares/racing", "/horses/[id]/share", "/horses/registry"],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  store: STORE["my-horses"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
