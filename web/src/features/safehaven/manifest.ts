import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "safehaven",
  name: "SafeHaven",
  status: "rebuilt",
  owns: ["safe_agreement_answer", "safe_agreement_back", "safe_agreement_send", "safe_board_paid", "safe_case_can", "safe_next_board", "safe_program_save", "safehaven_agreements", "safehaven_cases", "safehaven_fosters", "safehaven_help", "safehaven_notes", "safehaven_programs", "safehaven_retirees"],
  reads: ["animals", "feature_flags", "rehoming_listings", "system_settings"],
  routes: ["/rescue", "/rescue/help", "/rescue/office", "/rescue/office/[id]", "/rescue/office/agreements/[id]", "/rescue/office/fosters", "/rescue/office/new", "/rescue/retired"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: ["app_safehaven"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["animal"],
  consumedNodeTypes: ["organization"],
  emittedEvents: [],
  graphPathways: ["safehaven_case"],
  store: STORE["safehaven"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
