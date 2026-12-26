import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "business-studio",
  name: "Business Owner Studio",
  status: "rebuilt",
  owns: ["studio_discount_codes", "studio_promo_kits", "studio_channel_posts", "business_ai_questions", "business_team_roles", "business_scheduled_posts", "page_offers", "page_offer_uses", "my_page_ids", "member_and_parents", "page_team_tell"],
  reads: ["profiles", "posts", "kit_save", "kit_drop", "kit_scan", "offer_save", "offer_status", "offer_take", "offer_use", "page_answer", "page_answers", "page_ask", "page_offers_live", "page_questions", "studio_board"],
  routes: ["/business", "/business/studio", "/business/studio/offers", "/business/studio/counter", "/business/studio/questions", "/business/studio/kits", "/print/kit/[id]", "/q/[code]"],
  aiTools: ["graph_read"],
  switches: ["page_offers", "page_questions", "promo_kits", "studio_ai_answers"],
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
