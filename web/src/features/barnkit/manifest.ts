import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "barnkit",
  name: "BarnKit",
  status: "rebuilt",
  owns: ["barnkit_items"],
  reads: ["animals", "lane3_hydrate_on_claim", "graph_upsert_temporal_edge", "things", "graph_edges"],
  routes: ["/kit"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["equipment_vehicle"],
  consumedNodeTypes: ["place_venue"],
  emittedEvents: [],
  graphPathways: ["barnkit_kept_at"],
  store: STORE["barnkit"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
