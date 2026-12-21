import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "herdbook",
  name: "HerdBook",
  status: "rebuilt",
  owns: ["herdbook_animals"],
  reads: ["animals", "lane3_hydrate_on_claim", "graph_upsert_temporal_edge", "things", "graph_edges"],
  routes: ["/herd"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["herd_or_lot", "animal"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["herdbook_member_of"],
  store: STORE["herdbook"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
