import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "money",
  name: "Money",
  status: "legacy",
  owns: ["barnledger_categories", "barnledger_entries", "barnledger_invoices", "barnledger_mileage", "barnledger_receipts", "crewpay_runs", "stablecover_policies", "farmfund_shares", "lane4_barn_pnl", "lane4_coowner_splits", "lane4_tax_package", "lane4_share_verified_records", "money_bills", "money_bill_horses", "money_budgets", "money_goals", "money_goal_adds", "money_assets", "money_viewers", "money_locks", "money_crew", "money_work", "money_claims", "money_clients", "invoice_payments", "invoice_links", "money_shares", "money_skips", "money_crew_clock", "money_crew_pay", "money_crew_unpay", "money_policy_save", "money_policy_drop"],
  reads: ["graph_edges", "client_invoices", "invoice_lines", "ai_usage"],
  routes: ["/money", "/money/list", "/money/list/[table]/[id]", "/money/categories", "/money/found", "/money/files", "/money/books", "/crew", "/insurance", "/fund", "/money/bills", "/money/budgets", "/money/reports", "/money/year-end", "/money/mileage", "/money/share", "/money/close", "/money/worth", "/money/worth/packet", "/money/more", "/money/crew", "/money/crew/[id]", "/money/insurance", "/money/invoices", "/money/invoices/new", "/money/invoices/[id]", "/money/clients", "/money/shared", "/invoice/[code]"],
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
