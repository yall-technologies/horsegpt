import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "brandbook",
  name: "BrandBook",
  status: "rebuilt",
  owns: ["brandbook_marks", "lane3_brand_cascade"],
  reads: ["animals", "lane3_hydrate_on_claim", "graph_upsert_temporal_edge", "things", "graph_edges"],
  routes: ["/brands"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["identity_genetic_record"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["brandbook_mark"],
  store: STORE["brandbook"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
