import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Messages (BarnLine): moved into this folder by Phase 3 Track B. Status stays "legacy" until the Phase 3 join-up
// regenerates catalog.ts (a shared file) and flips it to rebuilt. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "messages",
  name: "Messages",
  status: "legacy",
  owns: ["dm_delete_message", "dm_edit", "dm_group_open", "dm_inbox_ex", "dm_mark_read", "dm_member_prefs_set", "dm_message_history", "dm_messages", "dm_messages_ex", "dm_open", "dm_page_inbox_open", "dm_page_open", "dm_pin", "dm_pins", "dm_react", "dm_save", "dm_saved_list", "dm_search", "dm_send", "dm_send_ex", "dm_send_v2", "dm_set_transcript", "dm_team_open", "dm_thread_card", "dm_thread_info", "dm_thread_messages", "dm_threads", "page_channel_counts", "page_inbox", "page_update_reach", "page_update_send", "text_list", "text_optin_set", "text_optin_state"],
  reads: ["feature_switches", "member_card", "member_lookup", "my_groups", "member_search", "member_search_handles", "profiles", "report_item", "social_relation"],
  routes: ["/messages", "/messages/[id]", "/messages/g/[id]", "/messages/m/[id]/history", "/messages/new", "/messages/p/[page]", "/messages/p/[page]/new", "/messages/p/[page]/reply", "/messages/p/[page]/text", "/messages/saved", "/messages/search", "/messages/team/[id]"],
  aiTools: ["send_message"],
  switches: [],
  emits: [],
  consumes: [],
  store: STORE["messages"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
