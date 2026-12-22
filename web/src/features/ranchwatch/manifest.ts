import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "ranchwatch",
  name: "RanchWatch",
  status: "rebuilt",
  owns: ["ranchwatch_alerts"],
  reads: ["animals", "lane3_hydrate_on_claim", "graph_upsert_temporal_edge", "things", "graph_edges"],
  routes: ["/watch"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["device_sensor"],
  consumedNodeTypes: ["place_venue"],
  emittedEvents: [],
  graphPathways: ["ranchwatch_alert"],
  store: STORE["ranchwatch"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
