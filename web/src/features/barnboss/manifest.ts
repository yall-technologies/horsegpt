import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "barnboss",
  name: "BarnBoss",
  status: "rebuilt",
  owns: ["barnboss_outbox", "barnboss_feed_boards", "barnboss_chores", "barnboss_free_text"],
  reads: ["taxonomy_aliases", "animals", "lane3_hydrate_on_claim", "graph_upsert_temporal_edge", "things", "graph_edges"],
  routes: ["/barn/board"],
  aiTools: [{ name: "graph_read", risk: "read" }, { name: "graph_safe_write", risk: "safe_write" }],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["place_venue", "team_role"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["barnboss_boarded_at"],
  store: STORE["barnboss"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
