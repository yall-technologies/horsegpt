import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "barnpets",
  name: "BarnPets",
  status: "rebuilt",
  owns: ["barnpets_animals"],
  reads: ["animals", "lane3_hydrate_on_claim", "graph_upsert_temporal_edge", "things", "graph_edges"],
  routes: ["/pets"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["animal"],
  consumedNodeTypes: ["person"],
  emittedEvents: [],
  graphPathways: ["barnpets_animal"],
  store: STORE["barnpets"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
