import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "marketplace",
  name: "Marketplace",
  status: "legacy",
  owns: ["tradingpost_orders", "tradingpost_leads", "countertop_tickets", "dealpapers", "lane4_settle_marketplace_sale", "listing_photo_hashes",
    "ad_photo_check_on", "ad_photo_hold", "ad_photos_unread", "listing_has_chip", "listing_chip_check", "listing_owner_page_set", "listing_owner_proof",
    "sale_rules", "tradingpost_open_order", "tradingpost_release", "tradingpost_problem", "tradingpost_decide"],
  reads: ["graph_edges", "crewpay_runs", "stablecover_policies", "farmfund_shares", "registry_my_links"],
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
