import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "ridelog",
  name: "RideLog",
  status: "rebuilt",
  owns: ["lane2_ride_logs"],
  reads: ["graph_edges", "lane2_active_edge"],
  routes: ["/ride/drills"],
  aiTools: [{ name: "graph_safe_write", risk: "safe_write" }],
  switches: ["graph_layer_on"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["animal"],
  consumedNodeTypes: ["person"],
  emittedEvents: ["ridelog.logged"],
  graphPathways: ["riding_train"],
  store: STORE["ridelog"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
