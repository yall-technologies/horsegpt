import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "results-standings",
  name: "StatBook",
  status: "rebuilt",
  owns: ["lane2_member_uploads", "lane2_unclaimed_producers", "lane2_money_once", "lane2_name_memory", "lane2_name_undo", "lane2_result_verify", "lane2_earn_sim", "lane2_run_dedupe", "lane2_match_holds", "lane2_equistat_cascade", "lane2_active_edge"],
  reads: ["system_settings", "match_candidates", "match_coverage_register", "townless_name_bucket", "member_match_suggestions", "horse_name_aliases", "match_undo_log", "result_money_fingerprints", "result_conflict_flags", "graph_edges", "things", "match_record_veto", "setting_int", "lane2_claim_invite"],
  routes: ["/statbook", "/results"],
  aiTools: [{ name: "graph_read", risk: "read" }, { name: "graph_navigate", risk: "navigate" }, { name: "graph_safe_write", risk: "safe_write" }],
  switches: ["app_results_standings", "graph_layer_on"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["entry_run_result"],
  consumedNodeTypes: ["animal", "person", "event_show", "organization"],
  emittedEvents: ["statbook.upload_cascaded", "statbook.match_confirmed"],
  graphPathways: ["results_run"],
  store: STORE["results-standings"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
