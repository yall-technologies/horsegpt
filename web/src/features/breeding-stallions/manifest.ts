import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Breeding and stallions: a mare's breeding start to finish, foal watch, stallion desks, bookings, contracts, foal papers, semen orders,
// matching, offspring and incentive deadlines. StallionRow is part of it. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "breeding-stallions",
  name: "Breeding and stallions",
  status: "rebuilt",
  owns: ["breeding_bookings", "breeding_certificates", "breeding_contract_list", "breeding_contract_words", "breeding_contracts", "breeding_note_ok", "breeding_party", "breeding_reg_numbers", "breeding_rights", "breeding_sign_block", "breedings", "foal_alarms", "foal_device", "foal_device_call", "horses_by_reg_number", "my_children_horses", "my_foal_watches", "my_linked_children", "my_semen_orders", "my_stallions", "offspring_choose", "offspring_deadlines", "offspring_events", "offspring_keeper", "offspring_list", "offspring_wall", "semen_stock", "stallion_details", "stallion_places_left", "stallion_seasons", "stallion_side"],
  reads: ["animal_parentage", "animals", "can_edit_animal", "is_minor_account", "program_deadlines", "program_enrollments"],
  routes: ["/breeding", "/breeding/new", "/breeding/[id]", "/breeding/[id]/contract", "/breeding/[id]/papers", "/breeding/bookings", "/breeding/orders", "/breeding/match", "/breeding/plan", "/breeding/color",
    "/breeding/watch", "/breeding/watch/[id]", "/breeding/stallion/[animalId]", "/breeding/stallion/[animalId]/report", "/breeding/stallion/[animalId]/report/download", "/horses/[id]/offspring", "/stallions", "/stallions/[name]"],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["breeding_event", "identity_genetic_record"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["breeding_sire", "breeding_dam", "genetic_record", "breeding_event", "incentives_future"],
  store: STORE["breeding-stallions"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
