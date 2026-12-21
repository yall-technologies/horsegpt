import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "safety",
  name: "Safety Center",
  status: "rebuilt",
  owns: ["safety_guardian_controls", "push_prompt_log"],
  reads: ["crm_who_has_me", "my_children", "guardian_my_teens"],
  routes: ["/safety/family", "/safety/minors"],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["person", "household_family"],
  consumedNodeTypes: ["person"],
  emittedEvents: ["safety_updated"],
  graphPathways: ["trust_case"],
  store: STORE["safety"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
