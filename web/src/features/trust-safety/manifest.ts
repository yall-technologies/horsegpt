import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Trust and safety: what this app owns and touches. Checked by scripts/manifest_check.py in the gate (code must match it).
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "trust-safety",
  name: "Trust and safety",
  status: "rebuilt",
  owns: ["blocks", "chat_warnings", "muted_places", "my_hidden_items", "report_ad", "report_item", "second_look_ask", "submit_legal_request"],
  reads: ["mutes"],
  routes: ["/help", "/help/install", "/legal", "/legal/[slug]", "/legal/copyright-notice", "/legal/corrections", "/legal/parent-accounts", "/legal/requests", "/safety", "/safety/who-has-me", "/trust"],
  aiTools: [],
  switches: ["mute_everywhere", "second_look"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["person"],
  consumedNodeTypes: ["person"],
  emittedEvents: [],
  graphPathways: ["trust_case"],
  store: STORE["trust-safety"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
