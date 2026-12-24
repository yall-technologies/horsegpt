import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "corral",
  name: "Corral",
  status: "rebuilt",
  owns: ["corral_groups", "corral_posts", "corral_live_rooms", "corral_create_post", "corral_feed"],
  reads: ["accounts", "business_team_roles", "corral_create_post_as_page", "crm_follows", "graph_traverse_bidirectional", "horsepages_listings", "registered_things"],
  routes: ["/corral", "/corral/new", "/corral/groups", "/corral/live"],
  aiTools: ["graph_read"],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["post_media_content"],
  consumedNodeTypes: ["person"],
  emittedEvents: ["posted"],
  graphPathways: ["social_post"],
  store: STORE["corral"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
