-- Every number and on/off switch of the Messages app, as Admin settings. Changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261226170000_horsegpt_messages_settings.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('message_length_max', '2000'::jsonb, false, true, 'The longest message a member can send.', 'integer', 100, 2000, null, false, 'Longest message', 'Messages', 'letters'),
  ('message_files_max', '10'::jsonb, false, true, 'How many photos, videos or files one message can hold.', 'integer', 1, 10, null, false, 'Files in one message', 'Messages', 'files'),
  ('message_file_mb_max', '50'::jsonb, false, true, 'The biggest single photo, video or file in a message.', 'integer', 1, 50, null, false, 'Biggest file in a message', 'Messages', 'MB'),
  ('voice_note_seconds_max', '300'::jsonb, false, true, 'How long one voice note can be.', 'integer', 10, 900, null, false, 'Longest voice note', 'Messages', 'seconds'),
  ('messages_shown_at_once', '40'::jsonb, false, true, 'How many messages open first in a chat. Older ones load with a tap.', 'integer', 10, 200, null, false, 'Messages shown at once', 'Messages', 'messages'),
  ('message_refresh_seconds', '4'::jsonb, false, true, 'How often an open chat looks for new messages.', 'integer', 2, 60, null, false, 'Open chat checks every', 'Messages', 'seconds'),
  ('message_edit_minutes', '15'::jsonb, false, true, 'How long after sending a member can still change a message. 0 stops all changes.', 'integer', 0, 1440, null, false, 'Time to change a message', 'Messages', 'minutes'),
  ('typing_shows_seconds', '6'::jsonb, false, true, 'How long the typing line stays after the last key.', 'integer', 2, 60, null, false, 'Typing line stays', 'Messages', 'seconds'),
  ('online_shows_minutes', '5'::jsonb, false, true, 'A member counts as active now for this long after using Messages.', 'integer', 1, 60, null, false, 'Active now lasts', 'Messages', 'minutes'),
  ('pinned_chats_max', '5'::jsonb, false, true, 'How many chats one member can keep at the top of the list.', 'integer', 1, 50, null, false, 'Chats kept on top', 'Messages', 'chats'),
  ('pinned_messages_max', '10'::jsonb, false, true, 'How many messages can be pinned in one chat.', 'integer', 1, 50, null, false, 'Pinned messages in a chat', 'Messages', 'messages'),
  ('scheduled_messages_max', '25'::jsonb, false, true, 'How many scheduled messages and reminders one member can have waiting.', 'integer', 1, 200, null, false, 'Scheduled messages waiting', 'Messages', 'messages'),
  ('scheduled_days_max', '365'::jsonb, false, true, 'How far ahead a message or reminder can be set.', 'integer', 1, 730, null, false, 'Schedule ahead', 'Messages', 'days'),
  ('scheduled_late_hours', '24'::jsonb, false, true, 'A message set for later that is this far past its time is not sent any more, and its sender is told. One that repeats waits for its next time.', 'integer', 1, 168, null, false, 'Too late to send', 'Messages', 'hours'),
  ('poll_options_max', '10'::jsonb, false, true, 'How many choices a poll or lines a checklist can have.', 'integer', 2, 20, null, false, 'Poll choices', 'Messages', 'choices'),
  ('request_messages_max', '3'::jsonb, false, true, 'How many messages someone can send before the other person accepts.', 'integer', 1, 50, null, false, 'Messages before an answer', 'Messages', 'messages'),
  ('new_chat_care_days', '7'::jsonb, false, true, 'How many days a new chat shows the short safety note.', 'integer', 0, 60, null, false, 'Safety note in new chats', 'Messages', 'days'),
  ('chat_alert_people_max', '200'::jsonb, false, true, 'In a chat bigger than this, only people who are mentioned get an alert.', 'integer', 2, 5000, null, false, 'Alerts for every message up to', 'Messages', 'people'),
  ('page_updates_per_day', '3'::jsonb, false, true, 'How many updates a page can send its followers in 24 hours.', 'integer', 1, 50, null, false, 'Page updates a day', 'Messages', 'updates'),
  ('page_new_chats_per_day', '50'::jsonb, false, true, 'How many followers a page can start a chat with in 24 hours.', 'integer', 1, 1000, null, false, 'Follower chats a page starts a day', 'Messages', 'chats'),
  ('page_saved_replies_max', '50'::jsonb, false, true, 'How many saved and automatic replies one page can keep.', 'integer', 1, 200, null, false, 'Saved replies for a page', 'Messages', 'replies'),
  ('page_auto_reply_hours', '24'::jsonb, false, true, 'A person gets the same automatic reply from a page at most once in this time.', 'integer', 1, 720, null, false, 'Automatic reply again after', 'Messages', 'hours')
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'messages', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s
 where s.key in ('message_length_max', 'message_files_max', 'message_file_mb_max', 'voice_note_seconds_max', 'messages_shown_at_once',
   'message_refresh_seconds', 'message_edit_minutes', 'typing_shows_seconds', 'online_shows_minutes', 'pinned_chats_max', 'pinned_messages_max',
   'scheduled_messages_max', 'scheduled_days_max', 'scheduled_late_hours', 'poll_options_max', 'request_messages_max', 'new_chat_care_days', 'chat_alert_people_max',
   'page_updates_per_day', 'page_new_chats_per_day', 'page_saved_replies_max', 'page_auto_reply_hours')
on conflict (key) do nothing;

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('message_voice_notes', true, false, 'Members can record and send voice notes. Off: the microphone button in a chat is hidden; notes already sent still play.'),
  ('message_polls', true, false, 'Members can send polls and checklists. Off: the two buttons are hidden; those already sent still work.'),
  ('message_schedule', true, false, 'Members can send a message later. Off: nothing new can be scheduled, and waiting ones stay waiting.'),
  ('message_receipts', true, false, 'A sender can see that a message was read, when both people allow it. Off: nobody sees it.'),
  ('message_presence', true, false, 'Shows typing and active now, when both people allow it. Off: nobody sees either.'),
  ('message_hides_contacts', true, false, 'Phone numbers and emails in a private chat between two people are covered. Off: adults see them; a chat with anyone under 18 stays covered.'),
  ('page_messages', true, false, 'Members can message a page, and its owner answers as the page. Off: the page buttons are hidden and no new page chat starts.'),
  ('page_updates', true, false, 'Page owners can send an update to followers. Off: the send box and the Updates tab are hidden.')
on conflict (key) do nothing;
