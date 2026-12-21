import type { ToolManifestRow } from "./tool-loader.ts";

const BUILTIN: Record<string, readonly string[]> = {
  open_screen: ["open_feature"],
  check_horse_status: ["search_horses", "my_horses", "search_app_horses", "horse_pedigree", "horse_foals"],
  log_care_or_feed: ["quick_log", "my_horses"],
  add_reminder: ["open_feature"],
  add_expense_or_split: ["open_feature"],
  draft_show_entry: ["find_events", "prepare_entry", "find_show", "my_draw"],
  share_record_or_invite: ["open_feature"],
  search_graph: ["search_horses", "search_member_pages", "web_search"],
  search_knowledge: ["search_rules_and_results", "saved_facts", "web_search"],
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
