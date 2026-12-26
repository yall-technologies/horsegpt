import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Cattle and stock: roping and ranch stock, herds, care, weights, births, costs, jobs and sales.
// Live values (limits, lists, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "cattle-stock",
  name: "Cattle and stock",
  status: "rebuilt",
  owns: ["stock_animals", "stock_use_log", "stock_health_notes", "stock_words", "stock_care", "stock_care_lists", "stock_weights", "stock_breeding", "stock_costs", "stock_herds", "stock_herd_animals", "stock_moves", "stock_checks", "stock_jobs", "stock_job_animals", "stock_job_bills", "stock_ads", "stock_sheet_reads"],
  reads: ["brandbook_marks", "events", "listings", "stock_ad_make", "stock_breeding_add", "stock_care_add", "stock_care_due", "stock_care_list_remove", "stock_care_list_save", "stock_check_add", "stock_cost_add", "stock_delete", "stock_herd_move", "stock_herd_put", "stock_herd_save", "stock_import", "stock_job_put", "stock_job_remove", "stock_job_save", "stock_job_tick", "stock_job_use", "stock_line_remove", "stock_note_add", "stock_save", "stock_sheet_read_take", "stock_sold", "stock_status_set", "stock_undo", "stock_use_add", "stock_weight_add", "stock_word_add", "stock_word_remove"],
  routes: ["/stock", "/print/stock"],
  aiTools: [],
  switches: ["app_cattle_stock", "stock_team", "stock_to_market", "stock_jobs", "stock_offline", "stock_sheet_reader"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["herd_or_lot", "animal"],
  consumedNodeTypes: ["animal"],
  emittedEvents: [],
  graphPathways: ["cattle_herd"],
  store: STORE["cattle-stock"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
