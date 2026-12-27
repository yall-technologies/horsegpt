import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "marketplace",
  name: "Marketplace",
  status: "legacy",
  owns: ["tradingpost_orders", "tradingpost_leads", "countertop_tickets", "dealpapers", "lane4_settle_marketplace_sale", "listing_photo_hashes",
    "ad_photo_check_on", "ad_photo_hold", "ad_photos_unread", "listing_has_chip", "listing_chip_check", "listing_owner_page_set", "listing_owner_proof",
    "sale_rules",
    "shops", "shop_products", "shop_variants", "shop_codes", "shop_orders", "shop_order_lines", "shop_reorders", "shop_save", "shop_product_save", "shop_stock_set", "shop_code_save", "shop_basket", "shop_order_place", "shop_order_move", "shop_booth_sale", "shop_booth_undo", "shop_find", "shop_orders_list", "shop_numbers", "shop_reorder_set",
    "listing_alerts", "listing_saves", "market_wants", "want_save", "want_close", "wants_find", "want_answer", "tradingpost_open_order", "tradingpost_release", "tradingpost_problem", "tradingpost_decide",
    "market_deals_list", "market_deal_step", "market_deal_cancel", "market_case_say", "market_case_move", "market_case_list", "market_case_close", "market_hand_over", "deal_paper_terms", "deal_paper_sign", "tradingpost_refund", "listing_reports_open", "listing_report_decide",
    "listing_questions", "listing_question_ask", "listing_question_answer", "listing_question_drop", "listing_questions_list", "listing_report", "market_offers", "market_offer_make", "market_offer_answer", "market_offer_parent", "market_offers_list", "market_buy", "market_saver_prices", "market_special_send", "market_visits", "market_visit_ask", "market_visit_answer", "market_visits_list", "guardian_teen_market", "is_my_child", "market_parent_waiting", "listing_parent_answer", "shop_order_parent", "listing_price_changes", "market_usual_price", "listing_first_reply", "listing_touch", "listing_private", "listing_private_save", "listing_groups", "listing_groups_set", "my_ad_numbers"],
  reads: ["listings", "auctions", "auction_lots", "graph_edges", "crewpay_runs", "stablecover_policies", "farmfund_shares", "registry_my_links", "org_members", "profiles", "is_minor_account", "guardian_my_teens", "store_setup", "store_zones", "store_quote", "store_my_owed", "store_order_cancel"],
  routes: ["/market/offers", "/market/parent", "/market/saved", "/market/wanted", "/market/desk", "/market/settle", "/shop", "/deal-papers", "/deal-papers/[id]", "/market/deals", "/market/deals/[id]", "/crew", "/insurance", "/fund"],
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
