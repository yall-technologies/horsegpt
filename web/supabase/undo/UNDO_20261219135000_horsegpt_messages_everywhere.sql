-- Undo for 20261219135000_horsegpt_messages_everywhere.sql (Messages W36). Restores dm_label_set as it was, removes
-- the new functions, switches and the theme read rule. The theme list, the chat background columns and nicknames stay (unused).
drop policy if exists dm_themes_read on horsegpt.dm_themes;
drop function if exists horsegpt.dm_storage_paths(uuid, text);
drop function if exists horsegpt.member_storage_by_chat();
drop function if exists horsegpt.dm_text_fallback(uuid);
drop function if exists horsegpt.dm_theme_get(uuid);
drop function if exists horsegpt.dm_theme_set(uuid, text, text);
drop function if exists horsegpt.dm_theme_save(text, text, text, text, text, integer, boolean);
drop function if exists horsegpt.dm_themes_list();
delete from horsegpt.feature_switches where key in ('messages_themes_on', 'messages_nicknames_on', 'messages_quick_reply_on',
  'messages_share_target_on', 'messages_text_fallback_on', 'messages_storage_manager_on');
CREATE OR REPLACE FUNCTION horsegpt.dm_label_set(p_thread uuid, p_link uuid, p_label text, p_nickname text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := horsegpt_lockbox.my_link(); v_who uuid := coalesce(p_link, horsegpt_lockbox.my_link());
begin
  if v_me is null or not horsegpt.dm_thread_access(p_thread) then raise exception 'Thread not found' using errcode = '42501'; end if;
  if v_who <> v_me and not horsegpt.dm_is_chat_admin(p_thread) then raise exception 'HG_NOT_ALLOWED: chat admins only' using errcode = '42501'; end if;
  update horsegpt_lockbox.dm_members set label = nullif(btrim(coalesce(p_label, '')), ''), nickname = nullif(btrim(coalesce(p_nickname, '')), '')
   where thread_id = p_thread and link_id = v_who;
  if not found then raise exception 'HG_NOT_FOUND: that person has not opened this chat yet' using errcode = '22023'; end if;
end $function$;
