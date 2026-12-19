-- Undo for 20261219132000_horsegpt_messages_come_back.sql (Messages W33). Removes the streak trigger, the read policy
-- on notes, the new functions, settings and switches. The new tables and member_chat_prefs.hide_streaks stay (unused).
drop trigger if exists dm_streak_track on horsegpt_lockbox.dm_messages;
drop policy if exists member_notes_read on horsegpt.member_notes;
drop function if exists horsegpt.dm_recap_get(integer);
drop function if exists horsegpt.dm_recap_build(integer);
drop function if exists horsegpt.birthday_nudges();
drop function if exists horsegpt.birthday_mine();
drop function if exists horsegpt.birthday_set(integer, integer, boolean);
drop function if exists horsegpt.contact_note_set(uuid, text);
drop function if exists horsegpt.contact_note_get(uuid);
drop function if exists horsegpt.notes_row();
drop function if exists horsegpt.note_clear();
drop function if exists horsegpt.dm_note_set(text, text);
drop function if exists horsegpt.note_visible(uuid, text);
drop function if exists horsegpt.dm_streaks_hidden();
drop function if exists horsegpt.dm_streaks_hide_set(boolean);
drop function if exists horsegpt.dm_streak_restore(uuid);
drop function if exists horsegpt.dm_streaks_for(uuid[]);
drop function if exists horsegpt.dm_streak_track();
drop function if exists horsegpt.dm_today();
delete from horsegpt.feature_switches where key in ('messages_streaks_on', 'messages_notes_on', 'messages_contact_notes_on',
  'messages_birthdays_on', 'messages_recap_on');
delete from horsegpt.system_settings where key in ('messages_streak_restore_days', 'messages_note_hours', 'messages_note_audience_default');
