import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "barnpets",
  name: "BarnPets",
  status: "rebuilt",
  owns: ["barnpets_animals", "barnpets_care", "barnpets_private", "barnpets_sits", "pet_can", "pet_care_done", "pet_care_log", "pet_lost_contact", "pet_sit_start", "pet_sits_ahead"],
  reads: ["feature_flags", "system_settings"],
  routes: ["/pets", "/pets/[id]", "/pets/lost", "/pets/new", "/pets/sitting"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: ["app_barnpets"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["animal"],
  consumedNodeTypes: ["person"],
  emittedEvents: [],
  graphPathways: ["barnpets_animal"],
  store: STORE["barnpets"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
