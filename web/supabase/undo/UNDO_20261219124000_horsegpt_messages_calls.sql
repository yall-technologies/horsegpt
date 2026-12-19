-- Undo for 20261219124000_horsegpt_messages_calls.sql (Messages M12 / W24-W25). Puts the live-channel check back to
-- conversations only, removes the call functions, switches and settings rows. The call tables stay (unused); call
-- lines already in chats stay as they are.
create or replace function horsegpt.dm_realtime_ok(p_topic text) returns boolean
  language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_topic is null or p_topic !~ '^dm:[0-9a-f-]{36}$' then return false; end if;
  return horsegpt.dm_thread_access(substr(p_topic, 4)::uuid);
exception when others then
  return false;
end $$;
drop function if exists horsegpt.calls_ring_run();
drop function if exists horsegpt.call_hand(uuid, boolean);
drop function if exists horsegpt.call_active(uuid);
drop function if exists horsegpt.call_state(uuid);
drop function if exists horsegpt.call_decline(uuid);
drop function if exists horsegpt.call_leave(uuid);
drop function if exists horsegpt.call_start(uuid, text);
drop function if exists horsegpt.call_join(uuid);
drop function if exists horsegpt.call_finish(uuid, text);
drop function if exists horsegpt.call_note(uuid);
drop function if exists horsegpt.call_may(uuid);
drop function if exists horsegpt.call_allowed(text, text);
drop function if exists horsegpt.dm_switch_on(text);
delete from horsegpt.feature_switches where key in ('messages_calls_on', 'messages_video_calls_on', 'messages_group_calls_on',
  'messages_audio_rooms_on', 'messages_screen_share_on');
delete from horsegpt.system_settings where key in ('messages_call_ring_seconds', 'messages_call_ice_servers', 'messages_call_relay_urls');
