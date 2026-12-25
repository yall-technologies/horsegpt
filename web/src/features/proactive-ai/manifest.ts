import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "proactive-ai",
  name: "Proactive AI",
  status: "rebuilt",
  owns: ["proactive_opt_in", "proactive_greetings", "proactive_enqueue"],
  reads: ["proactive_triggers", "proactive_nudges", "care_notifications", "notifications"],
  routes: ["/ai/proactive", "/api/proactive"],
  aiTools: [{ name: "open_screen", risk: "navigate" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["task_schedule_trip"],
  consumedNodeTypes: ["animal", "event_show", "listing_offer_order"],
  emittedEvents: [],
  graphPathways: ["proactive_daysheet"],
  store: STORE["proactive-ai"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
