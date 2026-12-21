import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "homestead",
  name: "Homestead",
  status: "rebuilt",
  owns: ["homestead_places"],
  reads: ["animals", "lane3_hydrate_on_claim", "graph_upsert_temporal_edge", "things", "graph_edges"],
  routes: ["/homestead"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: [],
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
