import "server-only";
import { supabaseServer } from "@core/supabase/server";

// One of Messages' switches (feature_switches, flipped in Admin Studio, logged): messages_app_on pauses the screens;
// messages_ai_tool_on takes "Send a message" out of HorseGPT chat; the action switches hide Edit, React, Pin and Save.
// A missing row or a failed read counts as on: a switch only ever pauses, it never hides data.
export type MessagesSwitch = "messages_app_on" | "messages_ai_tool_on" | "messages_edit_on" | "messages_reactions_on"
  | "messages_pins_on" | "messages_saved_on" | "messages_rich_text_on" | "messages_threads_on" | "messages_mentions_all_on"
  | "messages_reminders_on" | "messages_scheduled_on" | "messages_translate_on" | "messages_auto_translate_on"
  | "messages_polls_on" | "messages_checklists_on" | "messages_events_in_chat_on" | "messages_location_on" | "messages_checkin_on"
  | "messages_hd_media_on" | "messages_low_data_on" | "messages_live_photos_on" | "messages_video_notes_on" | "messages_voice_trim_on"
  | "messages_playback_speed_on" | "messages_alt_text_on" | "messages_albums_on" | "messages_media_tab_on" | "messages_photo_search_on"
  | "messages_scanning_on" | "messages_stickers_on"
  | "messages_calls_on" | "messages_video_calls_on" | "messages_group_calls_on" | "messages_audio_rooms_on" | "messages_screen_share_on" | "messages_call_recap_on"
  | "messages_labels_on" | "messages_role_mentions_on" | "messages_invite_links_on" | "messages_welcome_on" | "messages_owner_handover_on"
  | "messages_topics_on" | "messages_communities_on"
  | "messages_help_write_on" | "messages_ask_horsegpt_on" | "messages_ai_stickers_on" | "messages_no_ai_on"
  | "messages_folders_on" | "messages_spam_on" | "messages_page_tools_on" | "messages_page_assistant_on"
  | "messages_disappearing_on" | "messages_view_once_on" | "messages_sealed_chats_on" | "messages_tight_protection_on"
  | "messages_streaks_on" | "messages_notes_on" | "messages_contact_notes_on" | "messages_birthdays_on" | "messages_recap_on"
  | "messages_safety_card_on" | "messages_block_report_on" | "messages_location_notice_on" | "messages_parent_insights_on"
  | "messages_page_questions_on" | "messages_page_qr_on" | "messages_page_suggestions_on" | "messages_page_translate_on" | "messages_page_directory_on"
  | "messages_themes_on" | "messages_nicknames_on" | "messages_quick_reply_on" | "messages_share_target_on" | "messages_text_fallback_on" | "messages_storage_manager_on";

export async function switchOn(key: MessagesSwitch): Promise<boolean> {
  try {
    const sb = await supabaseServer();
    const { data } = await sb.from("feature_switches").select("enabled").eq("key", key).maybeSingle();
    return (data as { enabled: boolean } | null)?.enabled ?? true;
  } catch {
    return true;
  }
}
