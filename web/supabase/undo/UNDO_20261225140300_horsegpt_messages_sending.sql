-- Undo: take these Messages functions away. Put the older code back first. No saved message changes.
-- The functions as they were before.
CREATE OR REPLACE FUNCTION horsegpt.dm_send(p_thread uuid, p_body text, p_attachments jsonb DEFAULT '[]'::jsonb, p_card jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := horsegpt_lockbox.my_link(); v_uid uuid := (select auth.uid()); v_other uuid; v_id uuid; v_why text;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_thread and m.link_id = v_me) then
    raise exception 'Thread not found' using errcode = '42501';
  end if;
  v_other := horsegpt.dm_other(p_thread);
  v_why := horsegpt.dm_can_message(v_other);
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt_lockbox.dm_messages d
       where d.sender_link = v_me and d.created_at > now() - interval '1 day') >= horsegpt.setting_int('private_messages_per_day', 100) then
    raise exception 'HG_RATE_LIMIT: % messages a day; try again tomorrow', horsegpt.setting_int('private_messages_per_day', 100) using errcode = '54000';
  end if;
  if exists (select 1 from jsonb_array_elements(coalesce(p_attachments, '[]'::jsonb)) a
             where coalesce(a ->> 'path', '') not like p_thread::text || '/' || v_uid::text || '/%'
                or coalesce(a ->> 'kind', '') not in ('photo', 'video', 'file')) then
    raise exception 'HG_BAD_ATTACHMENT: upload the file to this conversation first' using errcode = '22023';
  end if;
  if p_card is not null and (p_card ->> 'kind' not in ('animal', 'profile') or (p_card ->> 'id') is null) then
    raise exception 'HG_BAD_CARD' using errcode = '22023';
  end if;
  insert into horsegpt_lockbox.dm_messages (thread_id, sender_link, body, attachments, card)
  values (p_thread, v_me, nullif(btrim(coalesce(p_body, '')), ''), coalesce(p_attachments, '[]'::jsonb), p_card)
  returning id into v_id;
  update horsegpt_lockbox.dm_threads set last_message_at = now() where id = p_thread;
  update horsegpt_lockbox.dm_members set last_read_at = now() where thread_id = p_thread and link_id = v_me;
  perform horsegpt.notify(v_other, 'messages', 'new_message', 'New message', null, '/messages/' || p_thread, v_uid, 'thread', p_thread);
  return v_id;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.group_chat_send(p_group uuid, p_body text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.in_group(p_group) then raise exception 'HG_NOT_MEMBER: join the group to chat' using errcode = '42501'; end if;
  if horsegpt.pair_chat_rule(array(select m.user_id from horsegpt.group_members m where m.group_id = p_group and m.status = 'active')) <> 'ok' then
    raise exception 'HG_DM_NOT_ALLOWED: youth_rule' using errcode = '42501';
  end if;
  if coalesce(char_length(btrim(p_body)), 0) = 0 then raise exception 'HG_EMPTY: write a message first' using errcode = '22023'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt_lockbox.group_messages d
       where d.sender_link = v_me and d.created_at > now() - interval '1 day') >= horsegpt.setting_int('group_chat_messages_per_day', 200) then
    raise exception 'HG_RATE_LIMIT: % group messages a day; try again tomorrow', horsegpt.setting_int('group_chat_messages_per_day', 200) using errcode = '54000';
  end if;
  insert into horsegpt_lockbox.group_messages (group_id, sender_link, body)
  values (p_group, v_me, left(btrim(p_body), 2000)) returning id into v_id;
  update horsegpt.group_members set chat_read_at = now() where group_id = p_group and user_id = (select auth.uid());
  return v_id;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.dm_delete_message(p_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from horsegpt_lockbox.dm_messages where id = p_id and sender_link = horsegpt_lockbox.my_link();
$function$;
CREATE OR REPLACE FUNCTION horsegpt.group_chat_delete(p_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from horsegpt_lockbox.group_messages where id = p_id and sender_link = horsegpt_lockbox.my_link();
$function$;
-- Functions
drop function if exists horsegpt.msg_later_run(int);
drop function if exists horsegpt.msg_later_cancel(uuid);
drop function if exists horsegpt.msg_later_list(uuid);
drop function if exists horsegpt.msg_later_add(uuid, text, text, timestamptz, text, uuid);
drop function if exists horsegpt.msg_prefs_save(boolean, boolean, text);
drop function if exists horsegpt.msg_set(uuid, text, text);
drop function if exists horsegpt.msg_close_poll(uuid);
drop function if exists horsegpt.msg_vote(uuid, int, boolean);
drop function if exists horsegpt.msg_mark(uuid, text, boolean);
drop function if exists horsegpt.msg_delete(uuid);
drop function if exists horsegpt.msg_edit(uuid, text);
drop function if exists horsegpt.msg_react(uuid, text);
drop function if exists horsegpt.msg_send(uuid, text, jsonb);
drop function if exists horsegpt._msg_put(uuid, uuid, text, jsonb, boolean);
drop function if exists horsegpt._msg_tell(uuid, uuid, text, uuid[], boolean);
drop function if exists horsegpt._msg_card(jsonb);
drop function if exists horsegpt._msg_files(uuid, uuid, jsonb);
drop function if exists horsegpt._msg_words(jsonb, jsonb);
