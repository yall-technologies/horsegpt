import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "horsepages",
  name: "HorsePages",
  status: "rebuilt",
  owns: ["horsepages_listings", "horsepages_search", "horsepage_address", "horsepage_home", "horsepages_find", "my_horsepages"],
  reads: ["graph_claim_invite", "resolve_canonical_slug"],
  routes: ["/pages", "/h/[slug]", "/p/[slug]", "/u/[handle]"],
  aiTools: ["graph_read", "graph_navigate"],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["organization"],
  consumedNodeTypes: ["person", "animal"],
  emittedEvents: ["listed"],
  graphPathways: ["directory_org"],
  store: STORE["horsepages"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
