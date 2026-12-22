import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "safehaven",
  name: "SafeHaven",
  status: "rebuilt",
  owns: ["safehaven_cases"],
  reads: ["animals", "lane3_hydrate_on_claim", "graph_upsert_temporal_edge", "things", "graph_edges"],
  routes: ["/rescue"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["animal"],
  consumedNodeTypes: ["organization"],
  emittedEvents: [],
  graphPathways: ["safehaven_case"],
  store: STORE["safehaven"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
