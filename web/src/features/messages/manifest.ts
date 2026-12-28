import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

export const manifest = {
  id: "messages",
  name: "Messages",
  status: "rebuilt",
  owns: ["guardian_msg_chats", "guardian_msg_list", "guardian_msg_rules", "guardian_msg_rules_set", "msg_close_poll", "msg_delete", "msg_edit", "msg_head", "msg_history", "msg_inbox", "msg_later_add", "msg_later_cancel", "msg_later_list", "msg_later_round", "msg_later_run", "msg_later_state", "msg_list", "msg_mark", "msg_my_pages", "msg_my_prefs", "msg_open_page", "msg_people", "msg_prefs_save", "msg_pulse", "msg_react", "msg_read", "msg_saved_list", "msg_search", "msg_send", "msg_set", "msg_typing", "msg_unread", "msg_vote", "page_reply_list", "page_reply_remove", "page_reply_save", "page_reply_setup_get", "page_reply_setup_save", "page_update_remove", "page_update_report", "page_update_send", "page_updates", "page_updates_seen"],
  reads: ["accounts", "dm_answer_request", "dm_open", "feature_flags", "group_create", "group_invite", "member_card", "member_search_handles", "photos", "profiles", "system_settings"],
  routes: ["/messages", "/messages/[id]", "/messages/[id]/info", "/messages/later", "/messages/new", "/messages/new/group", "/messages/pages/[page]", "/messages/saved", "/messages/settings", "/parent/[teen]/messages/[thread]"],
  aiTools: ["graph_read"],
  switches: ["message_voice_notes", "message_polls", "message_schedule", "message_receipts", "message_presence", "message_hides_contacts", "page_messages", "page_updates"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["person"],
  consumedNodeTypes: ["person"],
  emittedEvents: ["messaged"],
  graphPathways: ["messages_thread"],
  store: STORE["messages"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
