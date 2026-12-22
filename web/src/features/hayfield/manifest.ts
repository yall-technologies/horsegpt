import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "hayfield",
  name: "HayField",
  status: "rebuilt",
  owns: ["hayfield_lots"],
  reads: ["animals", "lane3_hydrate_on_claim", "graph_upsert_temporal_edge", "things", "graph_edges"],
  routes: ["/hay"],
  aiTools: [{ name: "graph_navigate", risk: "navigate" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["land_parcel_paddock"],
  consumedNodeTypes: ["place_venue"],
  emittedEvents: [],
  graphPathways: ["hayfield_lot"],
  store: STORE["hayfield"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
