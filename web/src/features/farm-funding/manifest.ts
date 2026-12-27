import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// FarmFund: farm loans, grants, disaster help and scholarships, a loss log and loan payment days. It lends nothing and sends nothing to an agency.
// Whose books an application, a loss or a loan sits in is Money's to say, so those checks come through Money's door.
export const manifest = {
  id: "farm-funding",
  name: "FarmFund",
  status: "rebuilt",
  owns: ["admin_fund_program", "fund_application_drop", "fund_application_items", "fund_application_save", "fund_applications", "fund_check_save", "fund_checks", "fund_horse_names", "fund_loan_drop", "fund_loan_pay", "fund_loan_payments", "fund_loan_save", "fund_loan_unpay", "fund_loans", "fund_loss_drop", "fund_loss_photos", "fund_loss_save", "fund_losses", "fund_packet_set", "fund_paper_add", "fund_paper_drop", "fund_paper_tick", "fund_photo_add", "fund_photo_drop", "fund_programs", "fund_programs_kept"],
  reads: ["acrebook_parcels", "animals", "barn_horses", "profiles", "records"],
  routes: ["/fund", "/fund/programs", "/fund/programs/[key]", "/fund/applications/[id]", "/fund/losses", "/fund/losses/[id]", "/fund/loans", "/fund/loans/[id]", "/admin/fund-programs"],
  aiTools: [{ name: "find_programs", risk: "read" }],
  switches: ["app_farmfund"],
  emits: [],
  consumes: [],
  ownedNodeTypes: [],
  consumedNodeTypes: ["person", "animal", "financial_ledger_entry"],
  emittedEvents: [],
  graphPathways: [],
  store: STORE["farm-funding"],
  capabilities: [],
  panels: [{ layer: "platform", label: "Farm programs", route: "/admin/fund-programs" }],
} as const satisfies AppManifest;
