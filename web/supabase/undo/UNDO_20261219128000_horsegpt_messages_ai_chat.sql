-- Undo for 20261219128000_horsegpt_messages_ai_chat.sql (Messages W29). Puts translation's reader back to its
-- 20261219120000 body, removes the new functions, settings, switches and prompts. The No AI columns and the
-- member_ai_prefs table stay (unused).
create or replace function horsegpt.dm_message_texts(p_ids uuid[])
  returns table (id uuid, body text)
  language sql stable security definer set search_path = ''
as $$
  select d.id, coalesce(d.body, d.transcript) from horsegpt_lockbox.dm_messages d
  where d.id = any (p_ids[1:100]) and horsegpt.dm_message_ok(d.id) is not null and coalesce(d.body, d.transcript) is not null;
$$;
drop function if exists horsegpt.dm_unread_for_summary(uuid, timestamptz);
drop function if exists horsegpt.dm_catch_up_state(uuid);
drop function if exists horsegpt.dm_ai_prefs_set(boolean);
drop function if exists horsegpt.dm_ai_prefs();
drop function if exists horsegpt.dm_no_ai_set(uuid, boolean);
drop function if exists horsegpt.dm_ai_ok(uuid);
delete from horsegpt.prompts where key in ('messages.catch_up', 'messages.help_write', 'messages.sticker_caption');
delete from horsegpt.feature_switches where key in ('messages_catch_up_on', 'messages_help_write_on', 'messages_ask_horsegpt_on',
  'messages_ai_stickers_on', 'messages_no_ai_on', 'messages_ai_summaries_member_default');
delete from horsegpt.system_settings where key in ('messages_catch_up_min_unread', 'messages_catch_up_max_messages');
