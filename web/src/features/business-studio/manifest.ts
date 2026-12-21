import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "business-studio",
  name: "Business Owner Studio",
  status: "rebuilt",
  owns: ["studio_discount_codes", "studio_promo_kits", "studio_channel_posts", "business_ai_questions", "business_team_roles", "business_scheduled_posts"],
  reads: ["crm_broadcasts", "crm_follows", "profiles"],
  routes: ["/business", "/business/studio"],
  aiTools: ["graph_read"],
  switches: [],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["organization", "team_role"],
  consumedNodeTypes: ["person"],
  emittedEvents: ["studio_saved"],
  graphPathways: ["team_role"],
  store: STORE["business-studio"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
