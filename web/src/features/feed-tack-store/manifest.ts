import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// CounterTop. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "feed-tack-store",
  name: "CounterTop",
  status: "rebuilt",
  owns: ["store_setup", "store_items", "store_places", "store_place_stock", "store_accounts", "store_entries", "store_zones", "store_routes", "store_stops", "store_specials", "store_members", "store_repeats", "store_barn_links", "store_account_lines", "store_account_pay", "store_account_save", "store_accounts_list", "store_day", "store_day_go", "store_entry_undo", "store_item_save", "store_link_save", "store_members_list", "store_my_owed", "store_my_specials", "store_numbers", "store_order_cancel", "store_order_done", "store_pick", "store_place_save", "store_quote", "store_repeat_drop", "store_repeat_price", "store_repeat_save", "store_repeat_send", "store_setup_save", "store_special_save", "store_special_step", "store_statement_make", "store_statements", "store_stock_count", "store_stock_in", "store_stock_move", "store_stop_add", "store_stop_done", "store_stop_missed", "store_stop_shift", "store_to_deliver", "store_zone_save"],
  reads: ["client_invoices", "feature_flags", "inventory_items", "shop_booth_sale", "shop_booth_undo", "shop_order_place", "shop_orders", "shop_products", "shop_variants", "shops", "system_settings"],
  routes: ["/pos", "/counter", "/counter/accounts", "/counter/accounts/[id]", "/counter/stock", "/counter/orders", "/counter/delivery", "/counter/setup", "/my-store"],
  aiTools: [{ name: "graph_read", risk: "read" }, { name: "reorder_feed", risk: "high_risk_write" }],
  switches: ["app_countertop", "store_house_accounts", "store_member_orders", "store_deliveries", "store_low_stock", "store_members_shown", "store_timer"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["listing_offer_order"],
  consumedNodeTypes: ["person"],
  emittedEvents: [],
  graphPathways: ["market_listing"],
  store: STORE["feed-tack-store"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
