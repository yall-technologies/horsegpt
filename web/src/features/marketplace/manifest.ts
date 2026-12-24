import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "marketplace",
  name: "Marketplace",
  status: "legacy",
  owns: ["tradingpost_orders", "tradingpost_leads", "countertop_tickets", "dealpapers", "listing_owner_page_set", "listing_owner_proof", "lane4_settle_marketplace_sale"],
  reads: ["graph_edges", "registry_my_links", "crewpay_runs", "stablecover_policies", "farmfund_shares"],
  routes: ["/market/desk", "/market/settle", "/pos", "/deal-papers", "/crew", "/insurance", "/fund"],
  aiTools: [{ name: "graph_read", risk: "read" }, { name: "graph_safe_write", risk: "safe_write" }],
  switches: ["app_marketplace", "app_contracts_legal"],
  emits: ["sale_paid"],
  consumes: [],
  ownedNodeTypes: ["listing_offer_order", "contract_legal_waiver"],
  consumedNodeTypes: ["animal", "person"],
  emittedEvents: ["sale_paid", "marketplace_order_settled"],
  graphPathways: ["market_listing", "sponsors_future", "auctions_future"],
  store: STORE["marketplace"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
