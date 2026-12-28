import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "prodesk",
  name: "ProDesk",
  status: "rebuilt",
  owns: ["lane2_pro_clients", "pro_desks", "pro_horses", "pro_stops", "pro_visits", "pro_papers", "pro_stock", "pro_stock_moves", "pro_consents", "pro_log_locked", "pro_need", "pro_visit_file"],
  reads: ["pro_desk_save", "pro_horse_save", "pro_horse_list", "pro_stop_save", "pro_stop_mark", "pro_stops_sort", "pro_board", "pro_visit_save", "pro_visit_send", "pro_visit_paid", "pro_paper_save", "pro_paper_drop", "pro_stock_save", "pro_stock_move", "pro_stock_list", "pro_consent_answer", "pro_consents_mine", "crm_list", "my_horses", "display_name_safe"],
  routes: ["/pro", "/pro/horses", "/pro/horses/[id]", "/pro/visit", "/pro/papers", "/pro/stock", "/pro/stock/[id]", "/pro/stock/[id]/file", "/pro/setup", "/pro/records", "/print/pro/visit/[id]", "/print/pro/label/[stockId]"],
  aiTools: [{ name: "graph_read", risk: "read" }, { name: "graph_navigate", risk: "navigate" }],
  switches: ["graph_layer_on", "records_to_owner", "drug_log", "pro_ai_notes"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["organization", "team_role"],
  consumedNodeTypes: ["person", "animal"],
  emittedEvents: ["prodesk.client_added"],
  graphPathways: ["directory_org"],
  store: STORE["prodesk"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
