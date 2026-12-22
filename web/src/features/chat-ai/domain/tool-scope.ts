import type { ToolManifestRow } from "./tool-loader.ts";

const BUILTIN: Record<string, readonly string[]> = {
  open_screen: ["open_feature"],
  check_horse_status: [
    "search_horses",
    "my_horses",
    "search_app_horses",
    "horse_pedigree",
    "horse_foals",
    "add_horse",
    "update_horse",
    "log_ride",
    "add_goal",
    "mark_goal_met",
    "add_training_plan",
    "add_stock",
    "log_stock_use",
  ],
  log_care_or_feed: ["quick_log", "my_horses", "log_care", "log_vitals"],
  add_reminder: ["open_feature", "add_reminder", "add_calendar_item", "move_calendar_item", "mark_item_done"],
  add_expense_or_split: ["open_feature", "add_expense", "save_market_search", "post_listing", "set_ad_status"],
  draft_show_entry: [
    "find_events",
    "prepare_entry",
    "find_show",
    "my_draw",
    "open_shifts",
    "prepare_nomination",
    "find_pattern",
    "enter_show",
  ],
  share_record_or_invite: ["open_feature"],
  search_graph: ["search_horses", "search_member_pages", "web_search"],
  search_knowledge: ["search_rules_and_results", "saved_facts", "web_search", "find_pattern"],
  graph_read: ["search_horses", "web_search"],
  graph_navigate: ["open_feature"],
  graph_safe_write: ["quick_log"],
  graph_high_risk_write: ["prepare_entry"],
};

export function scopedToolNames(rows: readonly ToolManifestRow[]): Set<string> {
  const names = new Set<string>();
  for (const row of rows) for (const name of BUILTIN[row.tool_key] ?? []) names.add(name);
  return names;
}
