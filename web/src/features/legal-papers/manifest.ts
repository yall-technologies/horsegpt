import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// DealPapers: a contract library, papers two members sign, care plans and state signs. It gives no legal advice and sends nothing outside HorseGPT.
// The papers table and the typed-name signature are Marketplace's, so signing comes through its door.
export const manifest = {
  id: "legal-papers",
  name: "DealPapers",
  status: "rebuilt",
  owns: ["admin_legal_notice", "admin_legal_template", "care_plan_answer", "care_plan_drop", "care_plan_save", "care_plan_share", "care_plan_unshare", "care_plans_mine", "legal_care_plans", "legal_notices", "legal_sends", "legal_templates", "paper_hand_signed", "paper_off", "paper_save", "paper_send", "papers_missing"],
  reads: ["accounts", "animals", "dealpapers", "horse_ownership_shares", "is_minor_account"],
  routes: ["/deal-papers", "/deal-papers/[id]", "/deal-papers/[id]/edit", "/deal-papers/new/[key]", "/deal-papers/care-plans", "/deal-papers/care-plans/[id]", "/deal-papers/signs", "/admin/legal-papers"],
  aiTools: [],
  switches: ["app_contracts_legal", "papers_library", "papers_care_plans", "papers_state_signs"],
  emits: [],
  consumes: [],
  ownedNodeTypes: [],
  consumedNodeTypes: ["person", "animal"],
  emittedEvents: [],
  graphPathways: [],
  store: STORE["legal-papers"],
  capabilities: [],
  panels: [{ layer: "platform", label: "Legal papers", route: "/admin/legal-papers" }],
} as const satisfies AppManifest;
