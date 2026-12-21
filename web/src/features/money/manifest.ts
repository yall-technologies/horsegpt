import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "money",
  name: "Money",
  status: "legacy",
  owns: ["barnledger_categories", "barnledger_entries", "barnledger_invoices", "barnledger_mileage", "barnledger_receipts", "crewpay_runs", "stablecover_policies", "farmfund_shares", "lane4_barn_pnl", "lane4_coowner_splits", "lane4_tax_package", "lane4_share_verified_records"],
  reads: ["graph_edges"],
  routes: ["/money/books", "/crew", "/insurance", "/fund"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: ["app_money", "app_insurance"],
  emits: [],
  consumes: ["sale_paid"],
  ownedNodeTypes: ["financial_ledger_entry"],
  consumedNodeTypes: ["person", "animal"],
  emittedEvents: [],
  graphPathways: ["money_ledger"],
  store: STORE["money"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
