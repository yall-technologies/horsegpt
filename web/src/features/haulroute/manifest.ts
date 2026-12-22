import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "haulroute",
  name: "HaulRoute",
  status: "rebuilt",
  owns: ["haulroute_trips", "haulroute_roster"],
  reads: ["haul_trip_shares", "animals", "lane3_hydrate_on_claim", "graph_upsert_temporal_edge", "things", "graph_edges"],
  routes: ["/haul"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["task_schedule_trip"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["haulroute_hauled"],
  store: STORE["haulroute"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
