-- Undo for migrations/20261219111000_horsegpt_track_b_settings.sql: puts the three function bodies back with their
-- fixed numbers (100, 200, 50) and removes the seven setting rows and two switch rows (admin changes stay in audit_log).

CREATE OR REPLACE FUNCTION "horsegpt"."dm_send"("p_thread" "uuid", "p_body" "text", "p_attachments" "jsonb" DEFAULT '[]'::"jsonb", "p_card" "jsonb" DEFAULT NULL::"jsonb") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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
       where d.sender_link = v_me and d.created_at > now() - interval '1 day') >= 100 then
    raise exception 'HG_RATE_LIMIT: 100 messages a day; try again tomorrow' using errcode = '54000';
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
end $$;

CREATE OR REPLACE FUNCTION "horsegpt"."group_chat_send"("p_group" "uuid", "p_body" "text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.in_group(p_group) then raise exception 'HG_NOT_MEMBER: join the group to chat' using errcode = '42501'; end if;
  if coalesce(char_length(btrim(p_body)), 0) = 0 then raise exception 'HG_EMPTY: write a message first' using errcode = '22023'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt_lockbox.group_messages d
       where d.sender_link = v_me and d.created_at > now() - interval '1 day') >= 200 then
    raise exception 'HG_RATE_LIMIT: 200 group messages a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt_lockbox.group_messages (group_id, sender_link, body)
  values (p_group, v_me, left(btrim(p_body), 2000)) returning id into v_id;
  update horsegpt.group_members set chat_read_at = now() where group_id = p_group and user_id = (select auth.uid());
  return v_id;
end $$;

CREATE OR REPLACE FUNCTION "horsegpt"."guard_hidden_and_limits"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_limit int; v_count int;
begin
  if tg_op = 'INSERT' then
    if new.hidden_at is not null or new.hidden_by is not null then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if not horsegpt.is_admin() then
      v_limit := case when tg_table_name = 'profiles' then 20 else 50 end;
      if tg_table_name = 'profiles' then
        select count(*) into v_count from horsegpt.profiles p
        where p.owner_id = new.owner_id and p.created_at > now() - interval '1 day';
      else
        select count(*) into v_count from horsegpt.animals a
        where a.owner_id = new.owner_id and a.created_at > now() - interval '1 day';
      end if;
      if v_count >= v_limit then
        raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', v_limit using errcode = '54000';
      end if;
    end if;
  elsif (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by)
        and coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' then
    raise exception 'Only an admin can hide or show this' using errcode = '42501';
  end if;
  return new;
end $$;

delete from horsegpt.system_settings where key in ('messages_daily_send_limit', 'messages_group_daily_send_limit',
  'messages_thread_page', 'horse_add_daily_limit', 'horse_files_per_upload', 'horse_file_max_mb', 'horse_photo_max_mb');
delete from horsegpt.feature_switches where key in ('my_horses_app_on', 'messages_app_on');
