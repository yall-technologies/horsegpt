-- Sending: one way to put a message in any chat, plus replies, reactions, polls, changes, deletes, pins and messages set for later.
-- The older send and delete functions now go through it, or ask the same questions first. Changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261226170300_horsegpt_messages_sending.sql

-- What a message with no words is called in lists, alerts and a parent's view.
create or replace function horsegpt._msg_words(p_files jsonb, p_card jsonb) returns text language sql immutable set search_path = '' as $$
  select case p_card ->> 'kind' when 'animal' then 'Horse: ' when 'profile' then 'Page: ' when 'event' then 'Event: ' when 'place' then 'Place: '
           when 'poll' then 'Poll: ' when 'checklist' then 'Checklist: ' else '' end
         || case when p_card is not null then coalesce(p_card ->> 'title', 'Shared')
                 when jsonb_array_length(p_files) > 1 then jsonb_array_length(p_files) || ' files'
                 else case p_files -> 0 ->> 'kind' when 'photo' then 'Photo' when 'video' then 'Video' when 'voice' then 'Voice note' else 'File' end end;
$$;

-- Keeps only the known facts about each file, and only files this member put in this chat's own folder.
create or replace function horsegpt._msg_files(p_from uuid, p_chat uuid, p_files jsonb) returns jsonb language plpgsql stable set search_path = '' as $$
declare v_out jsonb;
begin
  if p_files is null or p_files = '[]'::jsonb then return '[]'::jsonb; end if;
  if jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) > horsegpt.setting_int('message_files_max', 10) then
    raise exception 'HG_TOO_MANY_FILES: % files in one message', horsegpt.setting_int('message_files_max', 10) using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_files) a
             where coalesce(a ->> 'path', '') not like p_chat::text || '/' || p_from::text || '/%' or char_length(a ->> 'path') > 200
                or position('..' in a ->> 'path') > 0 or coalesce(a ->> 'kind', '') not in ('photo', 'video', 'file', 'voice')) then
    raise exception 'HG_BAD_ATTACHMENT: upload the file to this conversation first' using errcode = '22023';
  end if;
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('kind', a ->> 'kind', 'path', a ->> 'path', 'name', left(a ->> 'name', 120), 'alt', left(a ->> 'alt', 300),
           'seconds', case when a ->> 'seconds' ~ '^[0-9]{1,4}$' then (a ->> 'seconds')::int end)) order by n) into v_out
    from jsonb_array_elements(p_files) with ordinality as f (a, n);
  return v_out;
end $$;

-- A card carries its title as it reads now, looked up here for records the sender can open, so nobody can put false words on a horse or an event.
create or replace function horsegpt._msg_card(p_card jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_kind text := p_card ->> 'kind'; v_id uuid; v_out jsonb; v_list jsonb; v_max int := horsegpt.setting_int('poll_options_max', 10);
begin
  if p_card is null then return null; end if;
  if v_kind in ('animal', 'profile', 'event') then
    if coalesce(p_card ->> 'id', '') !~ '^[0-9a-fA-F-]{36}$' then raise exception 'HG_BAD_CARD: pick it from the list' using errcode = '22023'; end if;
    v_id := (p_card ->> 'id')::uuid;
    if v_kind = 'animal' then
      select jsonb_build_object('title', a.name, 'link', '/horses/a-' || a.id) into v_out from horsegpt.animals a
       where a.id = v_id and (horsegpt.social_animal_visible(a.id) or horsegpt._horse_can((select auth.uid()), a.id, null, false));
    elsif v_kind = 'profile' then
      select jsonb_build_object('title', p.name, 'link', '/profiles/' || p.slug, 'sub', nullif(concat_ws(', ', p.city, p.state), '')) into v_out
        from horsegpt.profiles p where p.id = v_id and horsegpt.social_page_visible(p.id);
    else
      select jsonb_build_object('title', e.name, 'link', '/events/' || e.slug, 'sub', nullif(concat_ws(', ', e.starts_on::text, e.city, e.state), '')) into v_out
        from horsegpt.events e where e.id = v_id and e.hidden_at is null and (e.status <> 'draft' or e.owner_id = (select auth.uid()));
    end if;
    if v_out is null then raise exception 'HG_BAD_CARD: that is not here any more' using errcode = '22023'; end if;
    return jsonb_strip_nulls(v_out || jsonb_build_object('kind', v_kind, 'id', v_id));
  elsif v_kind = 'place' then
    if coalesce(p_card ->> 'lat', '') !~ '^-?[0-9]{1,2}([.][0-9]{1,8})?$' or coalesce(p_card ->> 'lng', '') !~ '^-?[0-9]{1,3}([.][0-9]{1,8})?$'
       or abs((p_card ->> 'lat')::numeric) > 90 or abs((p_card ->> 'lng')::numeric) > 180 then
      raise exception 'HG_BAD_CARD: that place did not come through' using errcode = '22023';
    end if;
    return jsonb_build_object('kind', 'place', 'lat', round((p_card ->> 'lat')::numeric, 5), 'lng', round((p_card ->> 'lng')::numeric, 5),
                              'title', coalesce(nullif(left(btrim(coalesce(p_card ->> 'title', '')), 120), ''), 'Pinned place'));
  elsif v_kind in ('poll', 'checklist') then
    if not horsegpt.flag_on('message_polls') then raise exception 'HG_OFF: polls are off right now' using errcode = '42501'; end if;
    select jsonb_agg(left(btrim(o), 120) order by n) into v_list from jsonb_array_elements_text(case jsonb_typeof(p_card -> 'options') when 'array' then p_card -> 'options' else '[]'::jsonb end)
      with ordinality as x (o, n) where btrim(o) <> '';
    if coalesce(btrim(p_card ->> 'title'), '') = '' or coalesce(jsonb_array_length(v_list), 0) < (case v_kind when 'poll' then 2 else 1 end) or jsonb_array_length(v_list) > v_max then
      raise exception 'HG_BAD_POLL: a question and up to % choices', v_max using errcode = '22023';
    end if;
    return jsonb_build_object('kind', v_kind, 'title', left(btrim(p_card ->> 'title'), 200), 'options', v_list, 'many', v_kind = 'checklist' or coalesce(p_card ->> 'many', '') = 'true');
  end if;
  raise exception 'HG_BAD_CARD: unknown kind' using errcode = '22023';
end $$;

-- Tells the others. In a group or barn one waiting alert is enough, so a busy chat never fills the bell; a mention always gets its own.
create or replace function horsegpt._msg_tell(p_from uuid, p_chat uuid, p_kind text, p_mentions uuid[], p_all boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare r record; v_big boolean; v_name text; v_named boolean; v_alerts text;
begin
  select count(*) > horsegpt.setting_int('chat_alert_people_max', 200) into v_big from horsegpt._msg_people(p_chat);
  v_name := case p_kind when 'group' then (select g.name from horsegpt.groups g where g.id = p_chat) when 'barn' then (select p.name from horsegpt.profiles p where p.id = p_chat) end;
  for r in select w.id from horsegpt._msg_people(p_chat) as w (id) where w.id <> p_from loop
    v_named := p_all or r.id = any (coalesce(p_mentions, '{}'));
    v_alerts := horsegpt._msg_alerts(r.id, p_chat);
    continue when v_alerts = 'none' or (not v_named and (v_big or v_alerts in ('mentions', 'muted'))) or (v_alerts = 'muted' and p_all);
    continue when exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_chat and m.link_id = horsegpt._msg_link(r.id) and m.state = 'declined');
    continue when v_name is not null and not v_named and exists (select 1 from horsegpt.notifications n where n.user_id = r.id and n.ref_kind = 'thread' and n.ref_id = p_chat and n.read_at is null);
    perform horsegpt.notify(r.id, 'messages', case when v_named then 'message_mention' else 'new_message' end,
      case when v_named then 'You were mentioned' || coalesce(' in ' || v_name, '') when v_name is not null then 'New messages in ' || v_name else 'New message' end,
      null, '/messages/' || p_chat, p_from, 'thread', p_chat);
  end loop;
end $$;

-- The one place a message is written. p_from is a member checked again here, so a message set for later follows today's rules, not the day it was set.
create or replace function horsegpt._msg_put(p_from uuid, p_chat uuid, p_body text, p_extra jsonb default '{}'::jsonb, p_automatic boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_link uuid := horsegpt._msg_link(p_from); v_kind text := horsegpt._msg_kind(p_from, p_chat); v_why text := horsegpt._msg_may(p_from, p_chat); v_id uuid; v_sent int; v_day int;
  v_body text := nullif(btrim(coalesce(p_body, '')), ''); v_files jsonb; v_card jsonb := p_extra -> 'card'; v_text text; v_reply uuid; v_mentions uuid[]; v_client uuid; v_all boolean;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if v_why = 'not_member' then raise exception 'HG_NOT_MEMBER: you are not in this chat' using errcode = '42501'; end if;
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  v_client := case when p_extra ->> 'client' ~ '^[0-9a-fA-F-]{36}$' then (p_extra ->> 'client')::uuid end;
  if v_client is not null then
    perform pg_advisory_xact_lock(hashtextextended(v_link::text || v_client::text, 0));
    select x.message_id into v_id from horsegpt_lockbox.msg_extras x where x.sender_link = v_link and x.client_id = v_client;
    if found then return v_id; end if;
  end if;
  v_files := horsegpt._msg_files(p_from, p_chat, p_extra -> 'attachments');
  if v_card = 'null'::jsonb then v_card := null; end if;
  if v_body is null and v_files = '[]'::jsonb and v_card is null then raise exception 'HG_EMPTY: write a message first' using errcode = '22023'; end if;
  if char_length(v_body) > horsegpt.setting_int('message_length_max', 2000) then raise exception 'HG_TOO_LONG: % letters', horsegpt.setting_int('message_length_max', 2000) using errcode = '22023'; end if;
  v_text := coalesce(v_body, left(horsegpt._msg_words(v_files, v_card), 2000));
  v_day := case v_kind when 'group' then horsegpt.setting_int('group_chat_messages_per_day', 200) when 'barn' then horsegpt.setting_int('barn_messages_per_day', 500)
                       else horsegpt.setting_int('private_messages_per_day', 100) end;
  select case v_kind when 'group' then (select count(*) from horsegpt_lockbox.group_messages d where d.sender_link = v_link and d.created_at > now() - interval '1 day')
                     when 'barn' then (select count(*) from horsegpt.barn_messages d where d.sender_id = p_from and d.created_at > now() - interval '1 day')
                     else (select count(*) from horsegpt_lockbox.dm_messages d left join horsegpt_lockbox.msg_extras x on x.message_id = d.id
                            where d.sender_link = v_link and x.automatic is not true and d.created_at > now() - interval '1 day') end into v_sent;
  if not p_automatic and v_sent >= v_day and not (p_from = (select auth.uid()) and horsegpt.is_admin()) then
    raise exception 'HG_RATE_LIMIT: % messages a day; try again tomorrow', v_day using errcode = '54000';
  end if;
  v_reply := case when p_extra ->> 'reply_to' ~ '^[0-9a-fA-F-]{36}$' then (select (p_extra ->> 'reply_to')::uuid from horsegpt._msg_one((p_extra ->> 'reply_to')::uuid) o where o.chat = p_chat) end;
  v_mentions := array(select w.id from horsegpt._msg_people(p_chat) as w (id) where w.id <> p_from and v_kind in ('group', 'barn')
     and p_extra -> 'mentions' ? w.id::text);
  v_all := v_kind in ('group', 'barn') and coalesce(p_extra ->> 'mentions_all', '') = 'true';
  if v_kind = 'group' then
    insert into horsegpt_lockbox.group_messages (group_id, sender_link, body) values (p_chat, v_link, v_text) returning id into v_id;
    update horsegpt.group_members set chat_read_at = now() where group_id = p_chat and user_id = p_from;
  elsif v_kind = 'barn' then
    insert into horsegpt.barn_messages (barn_id, sender_id, body) values (p_chat, p_from, v_text) returning id into v_id;
  else
    -- An automatic answer comes after the message it answers, though both are written in the same moment.
    insert into horsegpt_lockbox.dm_messages (thread_id, sender_link, body, attachments, card, created_at)
    values (p_chat, v_link, v_text, v_files, v_card, case when p_automatic then clock_timestamp() else now() end) returning id into v_id;
    update horsegpt_lockbox.dm_threads set last_message_at = now() where id = p_chat;
    if not p_automatic then
      update horsegpt_lockbox.dm_members set last_read_at = now(), state = case when state = 'request' then 'accepted' else state end where thread_id = p_chat and link_id = v_link;
    end if;
  end if;
  insert into horsegpt_lockbox.msg_extras (message_id, chat, sender_link, client_id, reply_to, attachments, card, mentions, mentions_all, no_text, automatic)
  values (v_id, p_chat, v_link, v_client, v_reply, v_files, v_card, v_mentions, v_all, v_body is null, p_automatic);
  if not p_automatic then
    insert into horsegpt_lockbox.msg_state (chat, link_id, last_read_at) values (p_chat, v_link, now())
      on conflict (chat, link_id) do update set last_read_at = now(), typing_at = null, marked_unread = false, archived_at = null;
  end if;
  perform horsegpt._msg_touch(p_chat);
  if not p_automatic then perform horsegpt._msg_tell(p_from, p_chat, v_kind, v_mentions, v_all); end if;
  return v_id;
end $$;

create or replace function horsegpt.msg_send(p_chat uuid, p_body text, p_extra jsonb default '{}'::jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_extra jsonb := coalesce(p_extra, '{}'::jsonb); v_id uuid; v_page uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if jsonb_typeof(v_extra -> 'card') = 'object' then v_extra := v_extra || jsonb_build_object('card', horsegpt._msg_card(v_extra -> 'card')); end if;
  if v_extra -> 'attachments' @> '[{"kind": "voice"}]'::jsonb and not horsegpt.flag_on('message_voice_notes') then
    raise exception 'HG_OFF: voice notes are off right now' using errcode = '42501';
  end if;
  v_id := horsegpt._msg_put((select auth.uid()), p_chat, p_body, v_extra);
  select t.page_id into v_page from horsegpt_lockbox.dm_threads t where t.id = p_chat and t.page_id is not null;
  if v_page is not null then perform horsegpt._msg_page_answers(p_chat, v_page, (select auth.uid()), p_body); end if;
  return v_id;
end $$;

-- The older doors keep their names and their errors.
create or replace function horsegpt.dm_send(p_thread uuid, p_body text, p_attachments jsonb default '[]'::jsonb, p_card jsonb default null::jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if horsegpt_lockbox.my_link() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if coalesce(horsegpt.msg_kind(p_thread), '') not in ('direct', 'page') then raise exception 'Thread not found' using errcode = '42501'; end if;
  return horsegpt.msg_send(p_thread, p_body, jsonb_build_object('attachments', coalesce(p_attachments, '[]'::jsonb), 'card', p_card));
end $$;
create or replace function horsegpt.group_chat_send(p_group uuid, p_body text) returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if horsegpt_lockbox.my_link() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.in_group(p_group) then raise exception 'HG_NOT_MEMBER: join the group to chat' using errcode = '42501'; end if;
  return horsegpt.msg_send(p_group, left(btrim(p_body), horsegpt.setting_int('message_length_max', 2000)));
end $$;

-- The barn's own door, used for a hand-off note and a problem with a horse, asks the parent's choice like every other one.
CREATE OR REPLACE FUNCTION horsegpt.barn_message_send(p_barn uuid, p_body text, p_to uuid DEFAULT NULL::uuid, p_animal uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt._barn_access(v_me, p_barn, 'any') then
    raise exception 'HG_NOT_ALLOWED: you are not on this barn' using errcode = '42501';
  end if;
  if p_to is null then
    if not horsegpt._barn_access(v_me, p_barn, 'team') then
      raise exception 'HG_NOT_ALLOWED: the group chat is for the barn team; send a direct message instead' using errcode = '42501';
    end if;
    if horsegpt._msg_parent_off(v_me, null, true) then raise exception 'HG_DM_NOT_ALLOWED: parent_off' using errcode = '42501'; end if;
    if horsegpt.pair_chat_rule(array(
         select x.u from (select p.owner_id as u from horsegpt.profiles p where p.id = p_barn
                          union select m.user_id from horsegpt.barn_members m where m.barn_id = p_barn) x
          where horsegpt._barn_access(x.u, p_barn, 'team'))) <> 'ok' then
      raise exception 'HG_DM_NOT_ALLOWED: youth_rule' using errcode = '42501';
    end if;
  else
    if p_to = v_me or not horsegpt._barn_access(p_to, p_barn, 'any') then
      raise exception 'HG_NOT_ON_TEAM: that person is not on this barn' using errcode = '22023';
    end if;
    if exists (select 1 from horsegpt.blocks b where (b.blocker = p_to and b.blocked = v_me) or (b.blocker = v_me and b.blocked = p_to)) then
      raise exception 'HG_BLOCKED: you cannot message this person' using errcode = '42501';
    end if;
    if horsegpt._msg_parent_off(v_me, p_to, false) then raise exception 'HG_DM_NOT_ALLOWED: parent_off' using errcode = '42501'; end if;
    if horsegpt.youth_message_rule(v_me, p_to) <> 'ok' then
      raise exception 'HG_DM_NOT_ALLOWED: youth_rule' using errcode = '42501';
    end if;
  end if;
  if p_animal is not null and not horsegpt._horse_can(v_me, p_animal, null, false) then
    raise exception 'HG_NOT_ALLOWED: pick a horse you look after' using errcode = '42501';
  end if;
  if (select count(*) from horsegpt.barn_messages m where m.sender_id = v_me and m.created_at > now() - interval '1 day') >= horsegpt.setting_int('barn_messages_per_day', 500) then
    raise exception 'HG_RATE_LIMIT: % messages a day; try again tomorrow', horsegpt.setting_int('barn_messages_per_day', 500) using errcode = '54000';
  end if;
  insert into horsegpt.barn_messages (barn_id, sender_id, to_user_id, animal_id, body)
  values (p_barn, v_me, p_to, p_animal, left(btrim(p_body), 4000)) returning id into v_id;
  return v_id;
end $function$;

create or replace function horsegpt.msg_react(p_id uuid, p_kind text) returns void language plpgsql security definer set search_path = '' as $$
declare v_chat uuid := horsegpt._msg_seen(p_id); v_link uuid := horsegpt_lockbox.my_link();
begin
  if v_chat is null then raise exception 'HG_NOT_FOUND: that message is not here' using errcode = '22023'; end if;
  if horsegpt._msg_may((select auth.uid()), v_chat) not in ('ok', 'request_wait') then raise exception 'HG_DM_NOT_ALLOWED: %', horsegpt._msg_may((select auth.uid()), v_chat) using errcode = '42501'; end if;
  delete from horsegpt_lockbox.msg_reactions r where r.message_id = p_id and r.link_id = v_link and (p_kind is null or r.kind = p_kind);
  if not found and p_kind is not null then
    insert into horsegpt_lockbox.msg_reactions (message_id, chat, link_id, kind) values (p_id, v_chat, v_link, p_kind)
      on conflict (message_id, link_id) do update set kind = excluded.kind, created_at = now();
  end if;
  perform horsegpt._msg_touch(v_chat);
end $$;

create or replace function horsegpt.msg_edit(p_id uuid, p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare o record; v_new text := nullif(btrim(coalesce(p_body, '')), '');
begin
  select * into o from horsegpt._msg_one(p_id);
  if o.chat is null or o.sender_link is distinct from horsegpt_lockbox.my_link() or o.hidden then raise exception 'HG_NOT_FOUND: only your own message' using errcode = '22023'; end if;
  if v_new is null then raise exception 'HG_EMPTY: write a message first' using errcode = '22023'; end if;
  if char_length(v_new) > horsegpt.setting_int('message_length_max', 2000) then raise exception 'HG_TOO_LONG: % letters', horsegpt.setting_int('message_length_max', 2000) using errcode = '22023'; end if;
  if o.reported then raise exception 'HG_NO_CHANGE: this message stays as it is' using errcode = '22023'; end if;
  if o.created_at < now() - make_interval(mins => horsegpt.setting_int('message_edit_minutes', 15)) then
    raise exception 'HG_TOO_LATE: % minutes', horsegpt.setting_int('message_edit_minutes', 15) using errcode = '22023';
  end if;
  if horsegpt._msg_may((select auth.uid()), o.chat) not in ('ok', 'request_wait') then raise exception 'HG_DM_NOT_ALLOWED: %', horsegpt._msg_may((select auth.uid()), o.chat) using errcode = '42501'; end if;
  if exists (select 1 from horsegpt_lockbox.msg_extras x where x.message_id = p_id and (x.no_text or x.card ->> 'kind' in ('poll', 'checklist'))) then raise exception 'HG_NO_WORDS: nothing to change' using errcode = '22023'; end if;
  if o.body = v_new then return; end if;
  insert into horsegpt_lockbox.msg_edits (message_id, body) values (p_id, o.body);
  if o.store = 'dm' then update horsegpt_lockbox.dm_messages set body = v_new where id = p_id;
  elsif o.store = 'group' then update horsegpt_lockbox.group_messages set body = v_new where id = p_id;
  else update horsegpt.barn_messages set body = v_new where id = p_id; end if;
  insert into horsegpt_lockbox.msg_extras (message_id, chat, sender_link, edited_at) values (p_id, o.chat, o.sender_link, now())
    on conflict (message_id) do update set edited_at = now();
  perform horsegpt._msg_touch(o.chat);
end $$;

-- Children who have left a group or barn chat, but were in it when this was written.
create or replace function horsegpt._kept_left(p_chat uuid, p_at timestamptz) returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.minor_link), '{}') from horsegpt_lockbox.minor_chats_left m where m.chat = p_chat and p_at <= m.left_at;
$$;
-- The files, card and earlier words that go with a message.
create or replace function horsegpt._kept_extras(p_id uuid) returns table (files jsonb, card jsonb, earlier jsonb) language sql stable security definer set search_path = '' as $$
  select coalesce((select x.attachments from horsegpt_lockbox.msg_extras x where x.message_id = p_id), '[]'::jsonb), (select x.card from horsegpt_lockbox.msg_extras x where x.message_id = p_id),
         coalesce((select jsonb_agg(e.body order by e.replaced_at) from horsegpt_lockbox.msg_edits e where e.message_id = p_id), '[]'::jsonb);
$$;

-- Whoever takes a barn message away, and by whichever door, a copy with its files and earlier words stays out of sight when someone under 18 is part of it
-- (for the linked parent), when it was reported or hidden (for staff), or when someone other than the sender took it away.
create or replace function horsegpt.keep_removed_barn_message() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_link uuid := horsegpt._msg_link(old.sender_id); v_minors uuid[];
begin
  if pg_trigger_depth() = 1 and v_link is not null then
    v_minors := horsegpt._kept_for(case when old.to_user_id is null then 'barn' end, old.barn_id, array[v_link, horsegpt._msg_link(old.to_user_id)])
             || horsegpt._kept_left(case when old.to_user_id is null then old.barn_id end, old.created_at);
    if v_minors <> '{}' or old.hidden_at is not null or (select auth.uid()) is distinct from old.sender_id
       or exists (select 1 from horsegpt.reports r where r.target_id = old.id and r.target_kind = 'group_message' and r.status = 'open') then
      insert into horsegpt_lockbox.msg_removed (message_id, chat, sender_link, body, attachments, card, earlier, to_user, place, minors, by_sender, created_at)
      select old.id, old.barn_id, v_link, old.body, k.files, k.card, k.earlier, old.to_user_id, 'barn', v_minors, coalesce((select auth.uid()) = old.sender_id, false), old.created_at
        from horsegpt._kept_extras(old.id) k
      on conflict do nothing;
    end if;
  end if;
  delete from horsegpt_lockbox.msg_extras where message_id = old.id;
  delete from horsegpt_lockbox.msg_edits where message_id = old.id;
  delete from horsegpt_lockbox.msg_reactions where message_id = old.id;
  delete from horsegpt_lockbox.msg_votes where message_id = old.id;
  delete from horsegpt_lockbox.msg_saved where message_id = old.id;
  return old;
end $$;
create or replace trigger barn_messages_keep before delete on horsegpt.barn_messages for each row execute function horsegpt.keep_removed_barn_message();

-- A whole group or barn page is deleted: as before, and the copies also know children who left earlier, and a barn's keep files, earlier words and what staff hid or a member reported.
create or replace function horsegpt.keep_group_messages() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_team uuid[] := horsegpt._kept_for('group', old.id, '{}');
begin
  insert into horsegpt_lockbox.msg_removed (message_id, chat, sender_link, body, place, minors, by_sender, created_at)
  select q.id, old.id, q.sender_link, q.body, 'group', q.minors, coalesce((select auth.uid()) = q.user_id, false), q.created_at from (
    select d.*, l.user_id, v_team || horsegpt._kept_for(null, null, array[d.sender_link]) || horsegpt._kept_left(old.id, d.created_at) as minors
      from horsegpt_lockbox.group_messages d join horsegpt_lockbox.links l on l.link_id = d.sender_link where d.group_id = old.id) q
   where q.minors <> '{}' or q.hidden_at is not null
      or exists (select 1 from horsegpt.reports r where r.target_id = q.id and r.target_kind = 'group_message' and r.status = 'open')
  on conflict do nothing;
  return old;
end $$;
create or replace function horsegpt.keep_barn_messages() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_team uuid[] := horsegpt._kept_for('barn', old.id, '{}');
begin
  insert into horsegpt_lockbox.msg_removed (message_id, chat, sender_link, body, attachments, card, earlier, to_user, place, minors, by_sender, created_at)
  select q.id, old.id, q.link_id, q.body, k.files, k.card, k.earlier, q.to_user_id, 'barn', q.minors, coalesce((select auth.uid()) = q.sender_id, false), q.created_at from (
    select b.*, l.link_id, case when b.to_user_id is null then v_team || horsegpt._kept_left(old.id, b.created_at) else '{}' end
             || horsegpt._kept_for(null, null, array[l.link_id, horsegpt._msg_link(b.to_user_id)]) as minors
      from horsegpt.barn_messages b join horsegpt_lockbox.links l on l.user_id = b.sender_id where b.barn_id = old.id) q
    cross join lateral horsegpt._kept_extras(q.id) k
   where q.minors <> '{}' or q.hidden_at is not null
      or exists (select 1 from horsegpt.reports r where r.target_id = q.id and r.target_kind = 'group_message' and r.status = 'open')
  on conflict do nothing;
  return old;
end $$;
revoke all on function horsegpt._kept_left(uuid, timestamptz), horsegpt._kept_extras(uuid) from public, anon, authenticated;

-- Deleting takes a message away for everyone. A copy stays out of sight only when someone under 18 is in the chat (for the linked parent)
-- or someone reported it (for staff); otherwise the words are gone for good.
create or replace function horsegpt.msg_delete(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare o record; v_mine boolean; v_keep boolean;
begin
  select * into o from horsegpt._msg_one(p_id);
  v_mine := o.sender_link = horsegpt_lockbox.my_link();
  if o.chat is null or horsegpt.msg_kind(o.chat) is null and not coalesce(v_mine, false) then return; end if;
  if not v_mine and not (o.store = 'group' and horsegpt.group_admin(o.chat) or o.store = 'barn' and horsegpt._barn_access((select auth.uid()), o.chat, 'manage')) then
    raise exception 'HG_NOT_ALLOWED: only your own message' using errcode = '42501';
  end if;
  v_keep := o.reported or o.hidden or not v_mine or horsegpt.is_minor_account(o.sender)
         or exists (select 1 from horsegpt._msg_people(o.chat) as w (id) where horsegpt.is_minor_account(w.id))
         or horsegpt._kept_for(case when o.store in ('dm', 'group', 'barn') then o.store end, o.chat, array[o.sender_link]) <> '{}'
         or horsegpt._kept_left(o.chat, o.created_at) <> '{}';
  if o.store = 'barn' then
    delete from horsegpt.barn_messages where id = p_id;
  elsif v_keep then
    insert into horsegpt_lockbox.msg_extras (message_id, chat, sender_link, deleted_at) values (p_id, o.chat, o.sender_link, now())
      on conflict (message_id) do update set deleted_at = now(), pinned_at = null;
    if o.store = 'dm' then update horsegpt_lockbox.dm_messages set hidden_at = coalesce(hidden_at, now()) where id = p_id;
    else
      perform set_config('horsegpt.allow_hide', 'on', true);
      update horsegpt_lockbox.group_messages set hidden_at = coalesce(hidden_at, now()) where id = p_id;
      perform set_config('horsegpt.allow_hide', 'off', true);
    end if;
  else
    delete from horsegpt_lockbox.dm_messages where id = p_id;
    delete from horsegpt_lockbox.group_messages where id = p_id;
    delete from horsegpt_lockbox.msg_extras where message_id = p_id;
    delete from horsegpt_lockbox.msg_edits where message_id = p_id;
  end if;
  delete from horsegpt_lockbox.msg_reactions where message_id = p_id;
  delete from horsegpt_lockbox.msg_votes where message_id = p_id;
  delete from horsegpt_lockbox.msg_saved where message_id = p_id;
  perform horsegpt._msg_touch(o.chat);
end $$;
create or replace function horsegpt.dm_delete_message(p_id uuid) returns void language sql security definer set search_path = '' as $$
  select horsegpt.msg_delete(p_id) where exists (select 1 from horsegpt_lockbox.dm_messages d where d.id = p_id and d.sender_link = horsegpt_lockbox.my_link());
$$;
create or replace function horsegpt.group_chat_delete(p_id uuid) returns void language sql security definer set search_path = '' as $$
  select horsegpt.msg_delete(p_id) where exists (select 1 from horsegpt_lockbox.group_messages d where d.id = p_id and d.sender_link = horsegpt_lockbox.my_link());
$$;

create or replace function horsegpt.msg_mark(p_id uuid, p_what text, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare v_chat uuid := horsegpt._msg_seen(p_id); v_kind text := horsegpt.msg_kind(v_chat); v_link uuid := horsegpt_lockbox.my_link(); o record;
begin
  if v_chat is null then raise exception 'HG_NOT_FOUND: that message is not here' using errcode = '22023'; end if;
  if p_what = 'saved' then
    if p_on then insert into horsegpt_lockbox.msg_saved (link_id, message_id, chat) values (v_link, p_id, v_chat) on conflict do nothing;
    else delete from horsegpt_lockbox.msg_saved where link_id = v_link and message_id = p_id; end if;
    return;
  elsif p_what <> 'pinned' then raise exception 'Unknown mark' using errcode = '22023'; end if;
  if v_kind = 'group' and not horsegpt.group_admin(v_chat) or v_kind = 'barn' and not horsegpt._barn_access((select auth.uid()), v_chat, 'manage') then
    raise exception 'HG_NOT_ALLOWED: the people who run this chat pin messages' using errcode = '42501';
  end if;
  if p_on and (select count(*) from horsegpt_lockbox.msg_extras x where x.chat = v_chat and x.pinned_at is not null) >= horsegpt.setting_int('pinned_messages_max', 10) then
    raise exception 'HG_PIN_LIMIT: %', horsegpt.setting_int('pinned_messages_max', 10) using errcode = '54000';
  end if;
  select * into o from horsegpt._msg_one(p_id);
  insert into horsegpt_lockbox.msg_extras (message_id, chat, sender_link, pinned_at, pinned_by) values (p_id, v_chat, o.sender_link, case when p_on then now() end, (select auth.uid()))
    on conflict (message_id) do update set pinned_at = excluded.pinned_at, pinned_by = excluded.pinned_by;
  perform horsegpt._msg_touch(v_chat);
end $$;

create or replace function horsegpt.msg_vote(p_id uuid, p_choice int, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare v_chat uuid := horsegpt._msg_seen(p_id); v_card jsonb; v_link uuid := horsegpt_lockbox.my_link();
begin
  select x.card into v_card from horsegpt_lockbox.msg_extras x where x.message_id = p_id;
  if v_chat is null or v_card ->> 'kind' not in ('poll', 'checklist') or p_choice not between 0 and jsonb_array_length(v_card -> 'options') - 1 then
    raise exception 'HG_NOT_FOUND: that choice is not here' using errcode = '22023';
  end if;
  if v_card ->> 'closed' = 'true' then raise exception 'HG_CLOSED: voting is closed' using errcode = '22023'; end if;
  if horsegpt._msg_may((select auth.uid()), v_chat) not in ('ok', 'request_wait') then raise exception 'HG_DM_NOT_ALLOWED: %', horsegpt._msg_may((select auth.uid()), v_chat) using errcode = '42501'; end if;
  if v_card ->> 'kind' = 'checklist' and not p_on then delete from horsegpt_lockbox.msg_votes where message_id = p_id and choice = p_choice;
  else delete from horsegpt_lockbox.msg_votes where message_id = p_id and link_id = v_link and (choice = p_choice or v_card ->> 'many' <> 'true'); end if;
  if p_on and not (v_card ->> 'kind' = 'checklist' and exists (select 1 from horsegpt_lockbox.msg_votes where message_id = p_id and choice = p_choice)) then
    insert into horsegpt_lockbox.msg_votes (message_id, link_id, choice) values (p_id, v_link, p_choice);
  end if;
  perform horsegpt._msg_touch(v_chat);
end $$;
create or replace function horsegpt.msg_close_poll(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_chat uuid;
begin
  update horsegpt_lockbox.msg_extras set card = card || '{"closed": "true"}'::jsonb
   where message_id = p_id and sender_link = horsegpt_lockbox.my_link() and card ->> 'kind' in ('poll', 'checklist') returning chat into v_chat;
  if v_chat is null then raise exception 'HG_NOT_FOUND: only your own poll' using errcode = '22023'; end if;
  perform horsegpt._msg_touch(v_chat);
end $$;

-- What I decide about a chat for myself: keep on top, put away, stay quiet, call it something else, mark unread, clear what I see.
create or replace function horsegpt.msg_set(p_chat uuid, p_what text, p_value text default null) returns void language plpgsql security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link(); v_on boolean := p_value = 'on';
begin
  if horsegpt.msg_kind(p_chat) is null then raise exception 'HG_NOT_MEMBER: you are not in this chat' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.msg_state (chat, link_id) values (p_chat, v_link) on conflict (chat, link_id) do nothing;
  if p_what = 'pinned' then
    if v_on and (select count(*) from horsegpt_lockbox.msg_state s where s.link_id = v_link and s.pinned_at is not null and s.chat <> p_chat) >= horsegpt.setting_int('pinned_chats_max', 5) then
      raise exception 'HG_PIN_LIMIT: %', horsegpt.setting_int('pinned_chats_max', 5) using errcode = '54000';
    end if;
    update horsegpt_lockbox.msg_state set pinned_at = case when v_on then now() end where chat = p_chat and link_id = v_link;
  elsif p_what = 'archived' then update horsegpt_lockbox.msg_state set archived_at = case when v_on then now() end, pinned_at = case when v_on then null else pinned_at end where chat = p_chat and link_id = v_link;
  elsif p_what = 'unread' then update horsegpt_lockbox.msg_state set marked_unread = v_on where chat = p_chat and link_id = v_link;
  elsif p_what = 'muted' then
    -- For good, a private or page chat goes on the safety page's list of what I muted. Turning alerts back on clears both, and a group muted on its own page.
    if p_value <> 'off' and not horsegpt.starter_switch_on('mute_everywhere') then raise exception 'HG_OFF: muting is switched off' using errcode = '42501'; end if;
    delete from horsegpt.muted_places where muter = (select auth.uid()) and target_id = p_chat and (p_value = 'off' or target_kind = 'chat');
    if p_value = 'forever' and horsegpt.msg_kind(p_chat) in ('direct', 'page') then
      insert into horsegpt.muted_places (muter, target_kind, target_id) values ((select auth.uid()), 'chat', p_chat) on conflict do nothing;
      p_value := 'off';
    end if;
    update horsegpt_lockbox.msg_state set muted_until = case p_value when 'forever' then 'infinity'::timestamptz when 'off' then null
      else case when p_value ~ '^[0-9]{1,4}$' then now() + make_interval(hours => p_value::int) end end where chat = p_chat and link_id = v_link;
  elsif p_what = 'alerts' and p_value in ('all', 'mentions', 'none') then update horsegpt_lockbox.msg_state set alerts = p_value where chat = p_chat and link_id = v_link;
  elsif p_what = 'nickname' then update horsegpt_lockbox.msg_state set nickname = nullif(left(btrim(coalesce(p_value, '')), 60), '') where chat = p_chat and link_id = v_link;
  elsif p_what = 'cleared' then update horsegpt_lockbox.msg_state set cleared_at = now(), pinned_at = null where chat = p_chat and link_id = v_link;
  else raise exception 'Unknown choice' using errcode = '22023'; end if;
end $$;

create or replace function horsegpt.msg_prefs_save(p_receipts boolean, p_presence boolean, p_who text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.msg_prefs (link_id, receipts, presence, who) values (horsegpt_lockbox.my_link(), p_receipts, p_presence, p_who)
    on conflict (link_id) do update set receipts = excluded.receipts, presence = excluded.presence, who = excluded.who;
end $$;

-- A message or a reminder for later.
create or replace function horsegpt.msg_later_add(p_chat uuid, p_kind text, p_body text, p_due timestamptz, p_repeats text default 'none', p_message uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link(); v_id uuid; v_why text;
begin
  if not horsegpt.flag_on('message_schedule') then raise exception 'HG_OFF: sending later is off right now' using errcode = '42501'; end if;
  if horsegpt.msg_kind(p_chat) is null then raise exception 'HG_NOT_MEMBER: you are not in this chat' using errcode = '42501'; end if;
  if p_due is null or p_due < now() - interval '1 minute' or p_due > now() + make_interval(days => horsegpt.setting_int('scheduled_days_max', 365)) then
    raise exception 'HG_BAD_TIME: pick a time in the next % days', horsegpt.setting_int('scheduled_days_max', 365) using errcode = '22023';
  end if;
  v_why := horsegpt._msg_may((select auth.uid()), p_chat);
  if p_kind = 'send' and v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  if p_message is not null and horsegpt._msg_seen(p_message) is distinct from p_chat then raise exception 'HG_NOT_FOUND: that message is not here' using errcode = '22023'; end if;
  if (select count(*) from horsegpt_lockbox.msg_later l where l.link_id = v_link and l.status = 'waiting') >= horsegpt.setting_int('scheduled_messages_max', 25) then
    raise exception 'HG_LATER_LIMIT: %', horsegpt.setting_int('scheduled_messages_max', 25) using errcode = '54000';
  end if;
  insert into horsegpt_lockbox.msg_later (link_id, chat, kind, body, due_at, repeats, message_id)
  values (v_link, p_chat, p_kind, btrim(p_body), p_due, coalesce(p_repeats, 'none'), p_message) returning id into v_id;
  return v_id;
end $$;
create or replace function horsegpt.msg_later_list(p_chat uuid default null) returns table (id uuid, chat uuid, title text, kind text, body text, due_at timestamptz, repeats text, status text, why text)
language sql stable security definer set search_path = '' as $$
  select l.id, l.chat, coalesce(c.title, 'A chat you left'), l.kind, l.body, l.due_at, l.repeats, l.status, l.why
    from horsegpt_lockbox.msg_later l left join horsegpt._msg_mine() c on c.chat = l.chat
   where l.link_id = horsegpt_lockbox.my_link() and (p_chat is null or l.chat = p_chat)
     and (l.status = 'waiting' or l.status = 'failed' and l.done_at > now() - interval '7 days')
   order by l.due_at limit 200;
$$;
create or replace function horsegpt.msg_later_cancel(p_id uuid) returns void language sql security definer set search_path = '' as $$
  update horsegpt_lockbox.msg_later set status = 'cancelled', done_at = now() where id = p_id and link_id = horsegpt_lockbox.my_link() and status in ('waiting', 'failed');
$$;

-- Sends what is due, and answers how many it dealt with. The site's timed jobs ask every 5 minutes, and any open Messages screen asks too.
-- Each row is locked while it is sent, so two askers never send it twice. The rules are asked again at this moment (_msg_put).
-- One that is far past its time is not sent: "see you at 8" helps nobody two days later. A reminder still comes, however late.
create or replace function horsegpt.msg_later_run(p_limit int default 20) returns int language plpgsql security definer set search_path = '' as $$
declare r record; v_who uuid; v_n int := 0; v_due timestamptz; v_next timestamptz; v_late boolean;
begin
  if not horsegpt.flag_on('message_schedule') then return 0; end if;
  for r in select * from horsegpt_lockbox.msg_later l where l.status = 'waiting' and l.due_at <= now() order by l.due_at limit greatest(1, least(coalesce(p_limit, 20), 100)) for update skip locked loop
    v_who := horsegpt.user_of_link(r.link_id);
    -- Of the times a repeating one has missed, only the newest counts.
    v_due := r.due_at; v_next := r.due_at;
    while v_next <= now() and r.repeats <> 'none' loop v_due := v_next; v_next := v_next + case r.repeats when 'daily' then interval '1 day' when 'weekly' then interval '7 days' else interval '1 month' end; end loop;
    v_late := r.kind = 'send' and v_due < now() - make_interval(hours => horsegpt.setting_int('scheduled_late_hours', 24));
    begin
      if v_late then raise exception 'HG_SCHED_LATE: too long past its time'; end if;
      if r.kind = 'send' then perform horsegpt._msg_put(v_who, r.chat, r.body, jsonb_build_object('reply_to', r.message_id));
      else perform horsegpt.notify(v_who, 'messages', 'message_reminder', 'Reminder: ' || left(r.body, 150), null, '/messages/' || r.chat || coalesce('?m=' || r.message_id, ''), null, 'thread', r.chat); end if;
      update horsegpt_lockbox.msg_later set status = case when r.repeats = 'none' then 'done' else 'waiting' end, due_at = v_next, why = null, done_at = now() where id = r.id;
    exception when others then
      update horsegpt_lockbox.msg_later set status = case when v_late and r.repeats <> 'none' then 'waiting' else 'failed' end,
             due_at = case when v_late then v_next else r.due_at end, why = left(sqlerrm, 200), done_at = now() where id = r.id;
      perform horsegpt.notify(v_who, 'messages', 'message_not_sent', 'A scheduled message did not send', null, '/messages/later', null, 'message_later', r.id);
    end;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- The timed jobs' own door: the same work, and it notes that the schedule is running.
create or replace function horsegpt.msg_later_round(p_limit int default 100) returns int language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt_lockbox.msg_later_timer set ran_at = now() where only_one;
  return horsegpt.msg_later_run(p_limit);
end $$;
-- What the screens may promise. timed: it goes out by itself. waits: the schedule isn't running, so it goes out when someone opens Messages. off: Admin's switch is off and nothing goes out.
create or replace function horsegpt.msg_later_state() returns text language sql stable security definer set search_path = '' as $$
  select case when not horsegpt.flag_on('message_schedule') then 'off'
              when exists (select 1 from horsegpt_lockbox.msg_later_timer t where t.ran_at > now() - make_interval(mins => 5 + horsegpt.setting_int('job_late_minutes', 15))) then 'timed'
              else 'waits' end;
$$;
revoke all on function horsegpt.msg_later_round(int), horsegpt.msg_later_state() from public, anon, authenticated;
grant execute on function horsegpt.msg_later_run(int), horsegpt.msg_later_round(int) to service_role;
grant execute on function horsegpt.msg_later_state() to authenticated;

-- The watch on timed jobs (20261226155500) also looks at messages set for later. A paper waiting for an AI stays off the late list until its next look is due.
create or replace function horsegpt.job_work_left()
returns table (job_name text, label text, every_minutes integer, waiting_since timestamptz, drops_after interval, mark uuid)
language sql stable security definer set search_path = '' as $$
  select 'care-reminders', 'Care reminders', 5,
    (select min(n.due_at) from horsegpt.care_notifications n where n.status = 'pending' and n.due_at <= now()), null::interval, null::uuid
  union all select 'booking-reminders', 'Booking reminders', 60,
    (select min(greatest(b.starts_at - interval '24 hours', b.updated_at)) from horsegpt.offer_bookings b
      where b.status = 'confirmed' and b.reminded_at is null and b.starts_at between now() and now() + interval '24 hours'), interval '24 hours', null
  union all select 'daily-reminders', 'Invite and profile reminders', 1440,
    least((select min(greatest(i.expires_at - interval '3 days', i.created_at)) from horsegpt.invite_links i
            where i.used_at is null and i.revoked_at is null and i.expiry_reminded_at is null and i.created_by is not null
              and i.expires_at between now() and now() + interval '3 days'),
          (select min(a.remind_at) from horsegpt.add_later a where a.done_at is null and a.remind_at <= now() and a.reminded_at is null)), interval '3 days', null
  union all select 'sales-closing', 'Closing ended auctions and ads', 1,
    least((select min(l.ends_at) from horsegpt.auction_lots l join horsegpt.auctions a on a.id = l.auction_id
            where l.status = 'open' and a.status = 'live' and l.ends_at <= now()),
          (select min(s.expires_at) from horsegpt.listings s where s.status = 'active' and s.expires_at <= now())), null, null
  union all select 'results-publishing', 'Publishing results on time', 10,
    (select min(u.publish_at) from horsegpt.result_uploads u where u.status = 'confirmed' and u.publish_at <= now()), null, null
  union all select 'chat-clean-up', 'Clearing old chat data', 60,
    least((select min(c.updated_at) + interval '1 day' from horsegpt_lockbox.conversations c where c.is_temporary and c.updated_at < now() - interval '1 day'),
          (select min(q.asked_at) + interval '2 days' from horsegpt_lockbox.question_log q where q.asked_at < now() - interval '2 days'),
          (select min(a.expires_at) + interval '1 day' from horsegpt.answer_cache a where a.expires_at < now() - interval '1 day')), null, null
  union all select 'limit-clean-up', 'Clearing old limit counts', 60,
    (select min(h.hit_at) + interval '1 day' from horsegpt_lockbox.rate_hits h where h.hit_at < now() - interval '1 day'), null, null
  union all select 'search-index', 'Updating the search index', 10,
    case when k.kept then w.waiting_since when exists (select 1 from horsegpt.wiki_dirty) then now() end, null,
    case when k.kept then w.mark else (select d.row_uuid from horsegpt.wiki_dirty d limit 1) end
    from (select 1) one left join horsegpt.job_watch w on w.job_name = 'search-index'
    cross join lateral (select exists (select 1 from horsegpt.wiki_dirty d where d.row_uuid = w.mark) as kept) k
  union all select 'closed-accounts', 'Removing closed accounts', 1440,
    (select min(a.reactivate_until) from horsegpt.accounts a where a.status = 'closed' and a.reactivate_until <= now()), null, null
    where coalesce((select (s.value #>> '{}')::boolean from horsegpt.system_settings s where s.key = 'delete_closed_accounts'), false)
  union all select 'paper-reading', 'Reading uploaded papers', 5,
    case when horsegpt.setting_int('upload_reader_batch') > 0 and not horsegpt.flag_on('stop_ai') then
      (select min(case when j.error = 'Waiting for an AI' then j.run_after else j.created_at end) from horsegpt.extraction_jobs j
        where (j.status = 'queued' and (j.error is distinct from 'Waiting for an AI' or j.run_after <= now())) or (j.status = 'running' and j.started_at < now() - interval '15 minutes')) end, null, null
  union all select 'emails', 'Reminder and notice emails', 5,
    case when horsegpt.member_emails_on() then
      -- A job that runs but has no key for the email service has never begun: that counts as waiting since it first ran.
      least((select e.asked_at from horsegpt_lockbox.email_start e where e.started_at is null),
            (select min(b.due_at) from horsegpt.svc_reminder_emails(1000) b),
            (select min(n.created_at + make_interval(mins => coalesce(horsegpt.setting_int('notice_email_wait_minutes'), 5)))
               from horsegpt.notifications n join auth.users u on u.id = n.user_id and u.email is not null
               join horsegpt.accounts a on a.user_id = n.user_id and a.status = 'active'
              where n.email_state = 'pending' and n.read_at is null and n.created_at > horsegpt.email_cutoff()
                and n.created_at <= now() - make_interval(mins => coalesce(horsegpt.setting_int('notice_email_wait_minutes'), 5)))) end,
    now() - horsegpt.email_cutoff(), null
  union all select 'rule-pages', 'Looking at rule-book pages', 60,
    (select min(p.next_check) from horsegpt.rulebook_watch_pages p join horsegpt.ingest_scrapers s on s.slug = 'rulebook_watch' and s.enabled
      where p.active and p.next_check <= now()), null, null
  union all select 'phone-alerts', 'Alerts on phones', 1,
    case when horsegpt.phone_alerts_on() then (select min(q.next_at) from horsegpt_lockbox.push_queue q where q.next_at <= now()) end, null, null
  union all select 'send-later', 'Messages set for later', 5,
    case when horsegpt.flag_on('message_schedule') then
      (select min(l.due_at) from horsegpt_lockbox.msg_later l where l.status = 'waiting' and l.due_at <= now()) end, null, null
$$;

-- Who may call them
revoke all on function horsegpt._msg_words(jsonb, jsonb), horsegpt._msg_files(uuid, uuid, jsonb), horsegpt._msg_card(jsonb), horsegpt._msg_tell(uuid, uuid, text, uuid[], boolean), horsegpt._msg_put(uuid, uuid, text, jsonb, boolean), horsegpt.msg_send(uuid, text, jsonb), horsegpt.msg_react(uuid, text), horsegpt.msg_edit(uuid, text), horsegpt.msg_delete(uuid), horsegpt.msg_mark(uuid, text, boolean), horsegpt.msg_vote(uuid, int, boolean), horsegpt.msg_close_poll(uuid), horsegpt.msg_set(uuid, text, text), horsegpt.msg_prefs_save(boolean, boolean, text), horsegpt.msg_later_add(uuid, text, text, timestamptz, text, uuid), horsegpt.msg_later_list(uuid), horsegpt.msg_later_cancel(uuid), horsegpt.msg_later_run(int) from public, anon, authenticated;
grant execute on function horsegpt.msg_send(uuid, text, jsonb), horsegpt.msg_react(uuid, text), horsegpt.msg_edit(uuid, text), horsegpt.msg_delete(uuid), horsegpt.msg_mark(uuid, text, boolean), horsegpt.msg_vote(uuid, int, boolean), horsegpt.msg_close_poll(uuid), horsegpt.msg_set(uuid, text, text), horsegpt.msg_prefs_save(boolean, boolean, text), horsegpt.msg_later_add(uuid, text, text, timestamptz, text, uuid), horsegpt.msg_later_list(uuid), horsegpt.msg_later_cancel(uuid), horsegpt.msg_later_run(int) to authenticated;
