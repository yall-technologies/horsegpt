import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "stablebook",
  name: "StableBook",
  status: "rebuilt",
  owns: ["stablebook_profiles", "stablebook_owner_history", "stablebook_share_rows", "stablebook_dna_prices", "stablebook_dna_orders", "stablebook_record_owner", "stablebook_keep_barn_name", "stablebook_owner_claim_token"],
  reads: ["animals", "animal_ancestor_set", "ancestor_stubs", "horse_ownership_shares", "owner_of_record", "paper_field_maps", "lane3_hydrate_on_claim", "graph_upsert_temporal_edge", "things", "graph_edges"],
  routes: ["/horses"],
  aiTools: [{ name: "graph_read", risk: "read" }, { name: "graph_safe_write", risk: "safe_write" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["animal"],
  consumedNodeTypes: ["person", "document_artifact"],
  emittedEvents: [],
  graphPathways: ["stablebook_owned_by"],
  store: STORE["stablebook"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
