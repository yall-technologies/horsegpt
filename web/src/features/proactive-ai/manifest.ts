import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "proactive-ai",
  name: "Proactive AI",
  status: "rebuilt",
  owns: ["proactive_opt_in", "proactive_nudges", "proactive_triggers", "proactive_greetings", "proactive_enqueue", "proactive_refresh", "proactive_cards", "proactive_act", "proactive_kinds", "proactive_mute"],
  reads: ["animals", "care_records", "entries", "events", "event_saves", "results", "program_enrollments", "show_day_plans", "lane1_matched_horses"],
  routes: ["/ai/proactive", "/api/proactive"],
  aiTools: [{ name: "open_screen", risk: "navigate" }],
  switches: ["proactive_cards"],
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
