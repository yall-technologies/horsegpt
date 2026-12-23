import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "vetvault",
  name: "VetVault",
  status: "rebuilt",
  owns: ["vetvault_records", "vetvault_paid_toggles", "vetvault_save_coggins_photo"],
  reads: ["vetvault_access_grants", "animals", "care_records", "care_record_add", "care_note_add", "my_care_horses", "lane3_coggins_cascade", "lane3_hydrate_on_claim", "graph_upsert_temporal_edge", "things", "graph_edges"],
  routes: ["/vet/vault"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["health_compliance_cert"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["vetvault_certifies"],
  store: STORE["vetvault"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
