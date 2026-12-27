import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "homestead",
  name: "Homestead",
  status: "rebuilt",
  owns: ["home_answer", "home_answers_for", "home_chore_done", "home_chore_ok", "home_date_done", "home_invite", "home_my_drives", "homestead_allowance", "homestead_chores", "homestead_dates", "homestead_items", "homestead_lists", "homestead_meals", "homestead_people", "homestead_places", "homestead_rides"],
  reads: ["feature_flags", "system_settings"],
  routes: ["/homestead", "/homestead/chores", "/homestead/dates", "/homestead/lists", "/homestead/meals", "/homestead/people"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: ["app_homestead"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["place_venue"],
  consumedNodeTypes: ["person"],
  emittedEvents: [],
  graphPathways: ["homestead_place"],
  store: STORE["homestead"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
