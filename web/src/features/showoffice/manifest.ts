import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "showoffice",
  name: "ShowOffice",
  status: "rebuilt",
  owns: ["lane2_flyers", "lane2_checkins", "lane2_draws", "lane2_timing_hooks", "lane2_payouts", "lane2_nec_tracker"],
  reads: ["system_settings", "lane2_shows", "lane2_entries", "lane2_rules", "lane2_coggins_ready", "lane2_claim_invite", "graph_edges", "things", "setting_int"],
  routes: ["/showoffice", "/showoffice/gate"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: ["graph_layer_on"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["event_show", "organization"],
  consumedNodeTypes: ["person", "animal", "health_compliance_cert", "entry_run_result"],
  emittedEvents: ["showoffice.checked_in", "showoffice.payout_posted"],
  graphPathways: ["producer_office", "health_cert"],
  store: STORE["showoffice"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
