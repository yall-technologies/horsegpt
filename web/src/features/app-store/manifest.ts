import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// App Store: what this app owns and touches. Checked by scripts/manifest_check.py in the gate (code must match it).
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "app-store",
  name: "App Store",
  status: "rebuilt",
  owns: [
    "app_catalog", "member_app_choices", "mini_apps", "mini_app_versions", "mini_app_entries", "app_reviews", "app_reports",
    "app_list", "app_pins_save", "app_choice_set", "app_opened", "member_page_apps", "admin_app_list", "admin_app_save", "admin_apps_order",
    "mini_app_save", "mini_app_send", "mini_app_open", "mini_app_list", "mini_app_entry_save", "mini_app_entry_delete", "mini_app_copy", "mini_app_manage",
    "my_mini_app_data", "mini_app_ai_turn", "admin_mini_apps", "admin_mini_app_decide", "admin_mini_app_set",
    "app_review_save", "app_review_delete", "app_reviews_for", "app_ratings", "app_report", "admin_app_reports", "admin_app_report_close"
  ],
  reads: ["admin_set_flag", "animals"],
  routes: ["/apps", "/apps/[key]", "/apps/made", "/apps/made/new", "/apps/made/[id]", "/apps/made/[id]/edit", "/api/apps/made/[id]/export",
    "/studio/apps", "/studio/apps/[key]", "/studio/apps/made"],
  aiTools: [],
  switches: ["app_app_store", "app_reviews", "mini_apps", "mini_app_review", "mini_app_ai"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["person"],
  consumedNodeTypes: ["person"],
  emittedEvents: [],
  graphPathways: ["app_store_pin"],
  store: STORE["app-store"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
