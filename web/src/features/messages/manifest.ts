import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Messages (BarnLine): moved into this folder by Phase 3 Track B. Status stays "legacy" until the Phase 3 join-up
// regenerates catalog.ts (a shared file) and flips it to rebuilt. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "messages",
  name: "Messages",
  status: "legacy",
  owns: ["call_active", "call_decline", "call_hand", "call_join", "call_leave", "call_recap_add", "call_recap_consent", "call_recap_get", "call_recap_save", "call_recap_status", "call_recap_text", "call_start", "call_state", "calls_ring_run", "checkin_close", "checkin_ping", "checkin_start", "checkin_view", "checkins_mine", "checkins_run", "communities_mine", "community_create", "community_group_set", "community_home", "dm_ai_ok", "dm_ai_prefs", "dm_ai_prefs_set", "dm_album_add", "dm_album_create", "dm_album_items_list", "dm_album_remove", "dm_albums_for", "dm_auto_translate", "dm_auto_translate_set", "dm_buttons_for", "dm_catch_up_state", "dm_chat_members", "dm_chat_prefs", "dm_chat_prefs_set", "dm_checklist_add", "dm_checklist_create", "dm_checklist_tick", "dm_delete_message", "dm_edit", "dm_event_share", "dm_group_open", "dm_inbox_ex", "dm_invite_join", "dm_invite_link", "dm_invite_open", "dm_is_chat_admin", "dm_label_set", "dm_location_share", "dm_location_stop", "dm_location_update", "dm_locations_for", "dm_locations_run", "dm_mark_read", "dm_media", "dm_media_prefs", "dm_media_prefs_set", "dm_member_prefs_set", "dm_mention_choices", "dm_message_history", "dm_message_pieces", "dm_message_texts", "dm_messages", "dm_messages_ex", "dm_messages_view", "dm_no_ai_set", "dm_notify_level", "dm_notify_level_set", "dm_objects_for", "dm_open", "dm_page_inbox_open", "dm_page_open", "dm_pin", "dm_pins", "dm_poll_close", "dm_poll_create", "dm_poll_vote", "dm_react", "dm_remind", "dm_reminder_done", "dm_reminders_mine", "dm_reminders_run", "dm_save", "dm_saved_list", "dm_schedule", "dm_schedule_cancel", "dm_scheduled_mine", "dm_scheduled_run", "dm_search", "dm_send", "dm_send_buttons", "dm_send_ex", "dm_send_v2", "dm_set_alt", "dm_set_transcript", "dm_team_open", "dm_thread_card", "dm_thread_info", "dm_thread_messages", "dm_threads", "dm_topic_close", "dm_topic_create", "dm_topic_messages", "dm_topic_post", "dm_topics_list", "dm_topics_ok", "dm_unread_for_summary", "dm_welcome", "dm_welcome_set", "page_channel_counts", "page_inbox", "page_update_reach", "page_update_send", "sticker_item_add", "sticker_item_remove", "sticker_pack_save", "sticker_packs_list", "text_list", "text_optin_set", "text_optin_state"],
  reads: ["events", "feature_switches", "is_admin", "member_card", "member_lookup", "member_search", "member_search_handles", "my_groups", "profiles", "report_item", "safe_name", "social_relation", "stickers", "system_settings"],
  routes: ["/api/cron/messages", "/messages", "/messages/[id]", "/messages/[id]/info", "/messages/[id]/media", "/messages/[id]/media/albums/[album]", "/messages/[id]/new/[kind]", "/messages/[id]/sticker", "/messages/[id]/t/[root]", "/messages/[id]/topics", "/messages/[id]/topics/[topic]", "/messages/c", "/messages/c/[id]", "/messages/call/[id]", "/messages/call/[id]/recap", "/messages/checkin", "/messages/checkin/[id]", "/messages/g/[id]", "/messages/join/[token]", "/messages/m/[id]/describe", "/messages/m/[id]/history", "/messages/new", "/messages/p/[page]", "/messages/p/[page]/new", "/messages/p/[page]/reply", "/messages/p/[page]/text", "/messages/saved", "/messages/scheduled", "/messages/search", "/messages/settings", "/messages/stickers", "/messages/team/[id]"],
  aiTools: ["send_message"],
  switches: [],
  emits: [],
  consumes: [],
  store: STORE["messages"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
