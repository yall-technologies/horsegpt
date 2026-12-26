import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "yallsify",
  name: "Ranch Sites",
  status: "rebuilt",
  owns: ["yallsify_sites", "yallsify_questions", "yallsify_ask", "site_leads", "site_news", "site_visits", "site_save", "site_publish", "site_drop", "site_news_save", "site_public", "site_visit", "site_lead_add", "site_lead_set", "site_board"],
  reads: ["profiles"],
  routes: ["/sites", "/sites/[slug]", "/sites/[slug]/edit", "/sites/[slug]/news", "/sites/[slug]/messages", "/sites/[slug]/numbers"],
  aiTools: ["graph_read"],
  switches: ["public_sites", "site_import", "site_domains"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["place_venue"],
  consumedNodeTypes: ["animal", "organization"],
  emittedEvents: ["site_asked"],
  graphPathways: ["place_parcel"],
  store: STORE["yallsify"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
