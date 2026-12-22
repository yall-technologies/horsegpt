import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "prodesk",
  name: "ProDesk",
  status: "rebuilt",
  owns: ["lane2_pro_clients"],
  reads: ["graph_edges", "things", "lane2_claim_invite"],
  routes: ["/pro"],
  aiTools: [{ name: "graph_read", risk: "read" }, { name: "graph_navigate", risk: "navigate" }],
  switches: ["graph_layer_on"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["organization", "team_role"],
  consumedNodeTypes: ["person", "animal"],
  emittedEvents: ["prodesk.client_added"],
  graphPathways: ["directory_org"],
  store: STORE["prodesk"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
