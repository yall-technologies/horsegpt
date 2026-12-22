import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "acrebook",
  name: "AcreBook",
  status: "rebuilt",
  owns: ["acrebook_parcels"],
  reads: ["animals", "lane3_hydrate_on_claim", "graph_upsert_temporal_edge", "things", "graph_edges"],
  routes: ["/acres"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["land_parcel_paddock"],
  consumedNodeTypes: ["place_venue"],
  emittedEvents: [],
  graphPathways: ["acrebook_parcel"],
  store: STORE["acrebook"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
