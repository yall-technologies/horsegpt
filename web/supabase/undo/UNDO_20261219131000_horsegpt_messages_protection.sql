-- Undo for 20261219131000_horsegpt_messages_protection.sql (Messages W32). Puts dm_can_message_between, dm_chat_prefs,
-- dm_ai_ok and dm_open back to their earlier bodies, removes the two triggers, the new functions, setting and switches.
-- The new columns and tables stay (unused); timers already set stop being applied once the trigger is gone.
drop trigger if exists dm_message_protect on horsegpt_lockbox.dm_messages;
drop trigger if exists dm_member_protect on horsegpt_lockbox.dm_members;
CREATE OR REPLACE FUNCTION horsegpt.dm_can_message_between(p_from uuid, p_to uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when p_from is null or not horsegpt.account_active(p_from) then 'signed_out'
    when p_to = p_from then 'self'
    when not horsegpt.account_active(p_to) then 'unavailable'
    when exists (select 1 from horsegpt.blocks b where (b.blocker = p_from and b.blocked = p_to)
                                                  or (b.blocker = p_to and b.blocked = p_from)) then 'unavailable'
    when horsegpt.dm_is_minor(p_to) <> horsegpt.dm_is_minor(p_from)
         and not horsegpt.dm_is_linked_parent(p_from, p_to)
         and not horsegpt.dm_is_linked_parent(p_to, p_from)
      then 'youth_rule'
    when horsegpt.dm_messages_off(p_to) and not horsegpt.dm_is_linked_parent(p_from, p_to) then 'messages_off'
    when horsegpt.dm_messages_off(p_from) and not horsegpt.dm_is_linked_parent(p_to, p_from) then 'messages_off'
    else 'ok' end;
$function$;
CREATE OR REPLACE FUNCTION horsegpt.dm_chat_prefs()
 RETURNS TABLE(show_typing boolean, show_online boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(p.show_typing, (select f.enabled from horsegpt.feature_switches f where f.key = 'messages_typing_default_on'), true),
         coalesce(p.show_online, (select f.enabled from horsegpt.feature_switches f where f.key = 'messages_presence_default_on'), true)
  from (select 1) x left join horsegpt_lockbox.member_chat_prefs p on p.link_id = horsegpt_lockbox.my_link();
$function$;
CREATE OR REPLACE FUNCTION horsegpt.dm_ai_ok(p_thread uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select horsegpt.dm_thread_access(p_thread)
     and not coalesce((select t.no_ai from horsegpt_lockbox.dm_threads t where t.id = p_thread), false);
$function$;
CREATE OR REPLACE FUNCTION horsegpt.dm_open(p_user uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := horsegpt_lockbox.my_link(); v_other uuid; v_t uuid; v_why text := horsegpt.dm_can_message(p_user);
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  select l.link_id into v_other from horsegpt_lockbox.links l where l.user_id = p_user;
  select a.thread_id into v_t from horsegpt_lockbox.dm_members a
    join horsegpt_lockbox.dm_members b on b.thread_id = a.thread_id and b.link_id = v_other
    join horsegpt_lockbox.dm_threads t on t.id = a.thread_id and t.kind = 'direct'
   where a.link_id = v_me limit 1;
  if v_t is null then
    insert into horsegpt_lockbox.dm_threads default values returning id into v_t;
    insert into horsegpt_lockbox.dm_members (thread_id, link_id) values (v_t, v_me), (v_t, v_other);
  end if;
  return v_t;
end $function$;
drop function if exists horsegpt.dm_sealed_boxes(uuid[]);
drop function if exists horsegpt.dm_sealed_send(uuid, text, uuid);
drop function if exists horsegpt.dm_sealed_keys(uuid);
drop function if exists horsegpt.dm_sealed_open(uuid);
drop function if exists horsegpt.sealed_keys_mine();
drop function if exists horsegpt.sealed_key_revoke(uuid);
drop function if exists horsegpt.sealed_key_add(jsonb, text);
drop function if exists horsegpt.dm_tight_refuses(uuid, uuid);
drop function if exists horsegpt.dm_protection_set(boolean);
drop function if exists horsegpt.dm_protection_get();
drop function if exists horsegpt.dm_view_once_open(uuid);
drop function if exists horsegpt.dm_view_once_state(uuid[]);
drop function if exists horsegpt.dm_send_view_once(uuid, jsonb, uuid);
drop function if exists horsegpt.dm_disappear_run();
drop function if exists horsegpt.dm_disappear_set(uuid, integer);
drop function if exists horsegpt.dm_protect_state(uuid);
drop function if exists horsegpt.dm_member_protect();
drop function if exists horsegpt.dm_message_protect();
drop function if exists horsegpt.dm_thread_has_minor(uuid);
delete from horsegpt.feature_switches where key in ('messages_disappearing_on', 'messages_view_once_on',
  'messages_sealed_chats_on', 'messages_tight_protection_on');
delete from horsegpt.system_settings where key = 'messages_disappear_hours';
