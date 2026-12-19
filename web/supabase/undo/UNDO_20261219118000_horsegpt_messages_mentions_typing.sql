-- Undo for 20261219118000_horsegpt_messages_mentions_typing.sql (Messages W17).
-- Removes the live-channel policies, the mentions trigger and the new functions, restores dm_send_ex and dm_send to
-- their M7 bodies (re-run M7's two function bodies), and removes the switches. notify_level, member_chat_prefs and
-- dm_mentions rows stay (unused).
do $$
begin
  if to_regclass('realtime.messages') is not null then
    drop policy if exists horsegpt_dm_live_write on realtime.messages;
    drop policy if exists horsegpt_dm_live_read on realtime.messages;
  end if;
end $$;
drop function if exists horsegpt.dm_realtime_ok(text);
drop function if exists horsegpt.dm_chat_prefs_set(boolean, boolean);
drop function if exists horsegpt.dm_chat_prefs();
drop function if exists horsegpt.dm_mention_choices(uuid);
drop trigger if exists dm_fill_mentions on horsegpt_lockbox.dm_messages;
drop function if exists horsegpt.dm_fill_mentions();
drop function if exists horsegpt.dm_notify_level(uuid);
drop function if exists horsegpt.dm_notify_level_set(uuid, text);
delete from horsegpt.feature_switches where key in
  ('messages_threads_on', 'messages_mentions_all_on', 'messages_typing_default_on', 'messages_presence_default_on');

-- dm_send_ex and dm_send back to their M7 bodies.
CREATE OR REPLACE FUNCTION horsegpt.dm_send_ex(p_thread uuid, p_body text, p_attachments jsonb default '[]'::jsonb,
                                    p_card jsonb default null, p_client_id uuid default null) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_uid uuid := (select auth.uid()); v_kind text; v_id uuid;
        v_limit int := horsegpt.setting_int('messages_group_daily_send_limit'); r record;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_client_id is not null then
    select d.id into v_id from horsegpt_lockbox.dm_messages d where d.sender_link = v_me and d.client_id = p_client_id;
    if v_id is not null then return v_id; end if;
  end if;
  select t.kind into v_kind from horsegpt_lockbox.dm_threads t where t.id = p_thread;
  if v_kind is null or not horsegpt.dm_thread_access(p_thread) then
    raise exception 'Thread not found' using errcode = '42501';
  end if;
  if v_kind = 'direct' then
    v_id := horsegpt.dm_send(p_thread, p_body, p_attachments, p_card);
  else
    if v_limit is not null and not horsegpt.is_admin() and (select count(*) from horsegpt_lockbox.dm_messages d
         join horsegpt_lockbox.dm_threads t on t.id = d.thread_id and t.kind <> 'direct'
         where d.sender_link = v_me and d.created_at > now() - interval '1 day') >= v_limit then
      raise exception 'HG_RATE_LIMIT: % group messages a day; try again tomorrow', v_limit using errcode = '54000';
    end if;
    if not horsegpt.dm_attachments_ok(p_thread, v_uid, p_attachments) then
      raise exception 'HG_BAD_ATTACHMENT: upload the file to this conversation first' using errcode = '22023';
    end if;
    if p_card is not null and (p_card ->> 'kind' not in ('animal', 'profile') or (p_card ->> 'id') is null) then
      raise exception 'HG_BAD_CARD' using errcode = '22023';
    end if;
    insert into horsegpt_lockbox.dm_members (thread_id, link_id) values (p_thread, v_me)
    on conflict (thread_id, link_id) do nothing;
    insert into horsegpt_lockbox.dm_messages (thread_id, sender_link, body, attachments, card)
    values (p_thread, v_me, nullif(btrim(coalesce(p_body, '')), ''), coalesce(p_attachments, '[]'::jsonb), p_card)
    returning id into v_id;
    update horsegpt_lockbox.dm_threads set last_message_at = now() where id = p_thread;
    update horsegpt_lockbox.dm_members set last_read_at = now() where thread_id = p_thread and link_id = v_me;
    for r in select horsegpt.user_of_link(m.link_id) uid from horsegpt_lockbox.dm_members m
             where m.thread_id = p_thread and m.link_id <> v_me and m.state = 'accepted'
               and (m.muted_until is null or m.muted_until <= now()) loop
      if not horsegpt.blocked_either(r.uid) then
        perform horsegpt.notify(r.uid, 'messages', 'new_group_message', 'New group message', null,
                                '/messages/' || p_thread, v_uid, 'thread', p_thread);
      end if;
    end loop;
  end if;
  if p_client_id is not null then
    begin
      update horsegpt_lockbox.dm_messages set client_id = p_client_id where id = v_id;
    exception when unique_violation then
      raise exception 'HG_REPEAT: this message was already sent' using errcode = '23505';
    end;
  end if;
  return v_id;
end $$;

CREATE OR REPLACE FUNCTION "horsegpt"."dm_send"("p_thread" "uuid", "p_body" "text", "p_attachments" "jsonb" DEFAULT '[]'::"jsonb", "p_card" "jsonb" DEFAULT NULL::"jsonb") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_uid uuid := (select auth.uid()); v_other uuid; v_id uuid; v_why text;
        v_limit int := horsegpt.setting_int('messages_daily_send_limit');
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if exists (select 1 from horsegpt_lockbox.dm_threads t where t.id = p_thread and t.kind <> 'direct') then
    return horsegpt.dm_send_ex(p_thread, p_body, p_attachments, p_card, null);
  end if;
  if not exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_thread and m.link_id = v_me) then
    raise exception 'Thread not found' using errcode = '42501';
  end if;
  v_other := horsegpt.dm_other(p_thread);
  v_why := horsegpt.dm_can_message(v_other);
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  if v_limit is not null and not horsegpt.is_admin() and (select count(*) from horsegpt_lockbox.dm_messages d
       join horsegpt_lockbox.dm_threads t on t.id = d.thread_id and t.kind = 'direct'
       where d.sender_link = v_me and d.created_at > now() - interval '1 day') >= v_limit then
    raise exception 'HG_RATE_LIMIT: % messages a day; try again tomorrow', v_limit using errcode = '54000';
  end if;
  if not horsegpt.dm_attachments_ok(p_thread, v_uid, p_attachments) then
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

drop function if exists horsegpt.dm_wants_alert(uuid, uuid);
