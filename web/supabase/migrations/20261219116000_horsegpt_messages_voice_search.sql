-- Messages (BarnLine) change file M7: voice messages, attachments in every kind of chat, and search (BarnLine spec v2,
-- screen M12, DB change M7; build package W12).
--   1. The message bucket (dm-media) also takes voice recordings (audio/webm, audio/mp4, audio/mpeg, audio/ogg,
--      audio/aac). Size stays as set.
--   2. dm_folder_ok follows dm_thread_access, so group, team and page chat members can add and open files there.
--   3. One attachment rule for every send (dm_attachments_ok): files live under the conversation's folder and the
--      sender's folder; kinds photo, video, file and voice. dm_send and dm_send_ex use it.
--   4. dm_set_transcript: the sender adds the words of a voice message (now, or later when the phone or the speech
--      service has them). The transcript column itself comes with M3.
--   5. dm_search(p_q): search my own conversations' messages and transcripts (pg_trgm index).
--   Settings rows: messages_voice_max_seconds (300), messages_file_max_mb (50); switch messages_ai_tool_on.
-- Undo: undo/UNDO_20261219116000_horsegpt_messages_voice_search.sql.
-- Touches horsegpt, horsegpt_lockbox and the dm-media bucket row only. Nothing in mail, fleet_ops or yalls_id.

-- 1. Voice recordings in the message bucket.
update storage.buckets
   set allowed_mime_types = array(select distinct x from unnest(coalesce(allowed_mime_types, '{}'::text[])
                                   || array['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/aac']) x order by x)
 where id = 'dm-media';

-- Limits for the send box, edited in Admin Studio (the bucket's own size cap stays the outer limit).
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('messages_voice_max_seconds', '300'::jsonb, false, true, 'Longest voice message a member can record in Messages.',
   'integer', 10, 3600, false, 'Longest voice message', 'Messages', 'seconds'),
  ('messages_file_max_mb', '50'::jsonb, false, true, 'Largest photo, video or file a member can send in Messages (the storage bucket allows up to 50).',
   'integer', 1, 50, false, 'Largest file in Messages', 'Messages', 'MB')
on conflict (key) do nothing;

-- The chat's "send a message" action can be turned off (it always waits for the member's tap when on).
insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_ai_tool_on', true, true, 'Messages: off removes "Send a message" from HorseGPT chat. Drafts always wait for the member to tap Send.')
on conflict (key) do nothing;

-- 2. Attachments follow the same access as the conversation.
CREATE OR REPLACE FUNCTION "horsegpt"."dm_folder_ok"("p_folder" "text") RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  return horsegpt.dm_thread_access(p_folder::uuid);
exception when others then
  return false;
end $$;

-- 3. One attachment rule.
create function horsegpt.dm_attachments_ok(p_thread uuid, p_uid uuid, p_attachments jsonb) returns boolean
  language sql immutable set search_path = ''
as $$
  select not exists (select 1 from jsonb_array_elements(coalesce(p_attachments, '[]'::jsonb)) a
                     where coalesce(a ->> 'path', '') not like p_thread::text || '/' || p_uid::text || '/%'
                        or coalesce(a ->> 'kind', '') not in ('photo', 'video', 'file', 'voice'));
$$;
alter function horsegpt.dm_attachments_ok(uuid, uuid, jsonb) owner to postgres;
revoke all on function horsegpt.dm_attachments_ok(uuid, uuid, jsonb) from public, anon;
grant execute on function horsegpt.dm_attachments_ok(uuid, uuid, jsonb) to authenticated, service_role;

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


-- 4. The words of a voice message (sender only).
create function horsegpt.dm_set_transcript(p_message uuid, p_text text) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  update horsegpt_lockbox.dm_messages set transcript = nullif(btrim(coalesce(p_text, '')), '')
   where id = p_message and sender_link = horsegpt_lockbox.my_link();
  if not found then raise exception 'Message not found' using errcode = '42501'; end if;
end $$;
alter function horsegpt.dm_set_transcript(uuid, text) owner to postgres;
revoke all on function horsegpt.dm_set_transcript(uuid, text) from public, anon;
grant execute on function horsegpt.dm_set_transcript(uuid, text) to authenticated, service_role;

-- 5. Search my conversations.
create index if not exists dm_messages_body_trgm on horsegpt_lockbox.dm_messages
  using gin (body extensions.gin_trgm_ops) where body is not null;
create index if not exists dm_messages_transcript_trgm on horsegpt_lockbox.dm_messages
  using gin (transcript extensions.gin_trgm_ops) where transcript is not null;

create function horsegpt.dm_search(p_q text)
  returns table (thread_id uuid, message_id uuid, kind text, title text, snippet text, mine boolean, created_at timestamptz)
  language sql stable security definer set search_path = ''
as $$
  select d.thread_id, d.id, t.kind,
         case when t.kind = 'direct' then horsegpt.display_name(horsegpt.dm_other(d.thread_id))
              else (select ti.title from horsegpt.dm_thread_info(d.thread_id) ti) end,
         left(coalesce(d.body, d.transcript, ''), 160), d.sender_link = horsegpt_lockbox.my_link(), d.created_at
  from horsegpt_lockbox.dm_members me
  join horsegpt_lockbox.dm_messages d on d.thread_id = me.thread_id
  join horsegpt_lockbox.dm_threads t on t.id = d.thread_id
  where me.link_id = horsegpt_lockbox.my_link()
    and char_length(btrim(coalesce(p_q, ''))) >= 2
    and horsegpt.dm_thread_access(d.thread_id)
    and (d.hidden_at is null or d.sender_link = me.link_id)
    and (d.sender_link = me.link_id or not horsegpt.blocked_either(horsegpt.user_of_link(d.sender_link)))
    and (d.body ilike '%' || btrim(p_q) || '%' or d.transcript ilike '%' || btrim(p_q) || '%')
  order by d.created_at desc limit 50;
$$;
alter function horsegpt.dm_search(text) owner to postgres;
revoke all on function horsegpt.dm_search(text) from public, anon;
grant execute on function horsegpt.dm_search(text) to authenticated, service_role;
