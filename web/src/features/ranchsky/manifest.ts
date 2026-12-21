import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "ranchsky",
  name: "RanchSky",
  status: "rebuilt",
  owns: ["ranchsky_notes"],
  reads: ["animals", "homestead_places", "lane3_hydrate_on_claim", "graph_upsert_temporal_edge", "things", "graph_edges"],
  routes: ["/weather"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["place_venue"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["ranchsky_weather"],
  store: STORE["ranchsky"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
