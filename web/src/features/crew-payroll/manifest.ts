import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "crew-payroll",
  name: "CrewPay",
  status: "rebuilt",
  owns: ["admin_crew_paper_kind", "admin_crew_pay_rule", "crew_agreement_mark", "crew_agreement_yes", "crew_agreements", "crew_applicants", "crew_credits", "crew_from_job", "crew_hire", "crew_hours", "crew_hours_fix", "crew_hours_ok", "crew_hours_undo", "crew_housing", "crew_mine", "crew_offer_answer", "crew_offer_mark", "crew_offers", "crew_paper_kinds", "crew_paper_marks", "crew_pay_rules", "crew_references", "crew_run_adjust", "crew_run_lines", "crew_run_mark", "crew_run_start", "crew_runs", "crew_setup", "crew_stage", "crew_stays", "crew_terms", "crew_told", "crew_young_list"],
  reads: ["feature_flags", "job_posts", "money_crew", "money_work", "system_settings"],
  routes: ["/crew", "/crew/hiring", "/crew/hiring/[id]", "/crew/hours", "/crew/pay-run", "/crew/papers", "/crew/people/[id]", "/crew/housing", "/crew/mine", "/admin/crew-pay"],
  aiTools: [{ name: "graph_read", risk: "read" }, { name: "hours_to_pay", risk: "read" }],
  switches: ["app_crewpay", "crew_partner_pay"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["listing_offer_order"],
  consumedNodeTypes: ["person", "financial_ledger_entry"],
  emittedEvents: [],
  graphPathways: ["money_ledger"],
  store: STORE["crew-payroll"],
  capabilities: [],
  panels: [{ layer: "platform", label: "Crew pay rules", route: "/admin/crew-pay" }],
} as const satisfies AppManifest;
