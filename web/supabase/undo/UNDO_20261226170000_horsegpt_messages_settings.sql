-- Undo: take the Messages settings and switches away. Put the older code back first.
delete from horsegpt.setting_definitions where app_id = 'messages' and key in (
  'message_length_max', 'message_files_max', 'message_file_mb_max', 'voice_note_seconds_max', 'messages_shown_at_once',
  'message_refresh_seconds', 'message_edit_minutes', 'typing_shows_seconds', 'online_shows_minutes', 'pinned_chats_max',
  'pinned_messages_max', 'scheduled_messages_max', 'scheduled_days_max', 'scheduled_late_hours', 'poll_options_max', 'request_messages_max',
  'new_chat_care_days', 'chat_alert_people_max', 'page_updates_per_day', 'page_new_chats_per_day', 'page_saved_replies_max',
  'page_auto_reply_hours');
delete from horsegpt.system_settings where key in (
  'message_length_max', 'message_files_max', 'message_file_mb_max', 'voice_note_seconds_max', 'messages_shown_at_once',
  'message_refresh_seconds', 'message_edit_minutes', 'typing_shows_seconds', 'online_shows_minutes', 'pinned_chats_max',
  'pinned_messages_max', 'scheduled_messages_max', 'scheduled_days_max', 'scheduled_late_hours', 'poll_options_max', 'request_messages_max',
  'new_chat_care_days', 'chat_alert_people_max', 'page_updates_per_day', 'page_new_chats_per_day', 'page_saved_replies_max',
  'page_auto_reply_hours');
delete from horsegpt.feature_flags where key in ('message_voice_notes', 'message_polls', 'message_schedule', 'message_receipts', 'message_presence',
  'message_hides_contacts', 'page_messages', 'page_updates');
