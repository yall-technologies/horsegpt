import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "stallionrow",
  name: "StallionRow",
  status: "rebuilt",
  owns: ["stallionrow_tanks", "stallionrow_breedings", "stallionrow_public_pages"],
  reads: ["animals", "lane3_hydrate_on_claim", "graph_upsert_temporal_edge", "things", "graph_edges"],
  routes: ["/breeding/row"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["breeding_event", "identity_genetic_record"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["stallionrow_sired_by"],
  store: STORE["stallionrow"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
