-- Messages (BarnLine) change file for build package W17: side threads use M8's columns; this file adds mentions, @all,
-- mention-only alerts, and the typing and online signals (BarnLine spec v2, screen M17).
--   1. dm_members.notify_level: all (default, today's behaviour), mentions (alerts only when I'm mentioned), none.
--      Mute (muted_until) still works as before; 1:1 chats now respect mute too.
--   2. Mentions: every new message's @handles (members who can read the conversation) and @all (group and team chats)
--      are kept in dm_mentions (M8) and alert those members, also when they picked "mentions only". Blocked members and
--      members who picked "none" get no alert.
--   3. member_chat_prefs: each member shows or hides "typing" and "online"; with no row, the Admin defaults
--      (messages_typing_default_on, messages_presence_default_on) decide.
--   4. Typing and online travel over Supabase Realtime on a private channel per conversation ("dm:<thread id>"):
--      the new policy on realtime.messages lets only members who can read the conversation join it (dm_realtime_ok).
--      No message text goes over the channel and nothing is stored.
--   Switches: messages_threads_on, messages_mentions_all_on, messages_typing_default_on, messages_presence_default_on.
-- Undo: undo/UNDO_20261219118000_horsegpt_messages_mentions_typing.sql.
-- Touches horsegpt, horsegpt_lockbox and one new policy on realtime.messages. Nothing in mail, fleet_ops or yalls_id.

-- 1. Alert level per conversation.
alter table horsegpt_lockbox.dm_members add column if not exists notify_level text not null default 'all';
do $$ begin -- kept if an undo left it in place, so the file can be applied again
  if not exists (select 1 from pg_constraint where conname = 'dm_members_notify_level_check' and conrelid = 'horsegpt_lockbox.dm_members'::regclass) then
    alter table horsegpt_lockbox.dm_members add constraint dm_members_notify_level_check check (notify_level in ('all', 'mentions', 'none'));
  end if;
end $$;

-- Does this member want a plain (not a mention) alert from this conversation now?
create function horsegpt.dm_wants_alert(p_thread uuid, p_link uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select coalesce((select m.notify_level = 'all' and (m.muted_until is null or m.muted_until <= now())
                   from horsegpt_lockbox.dm_members m where m.thread_id = p_thread and m.link_id = p_link), true);
$$;
alter function horsegpt.dm_wants_alert(uuid, uuid) owner to postgres;
revoke all on function horsegpt.dm_wants_alert(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.dm_wants_alert(uuid, uuid) to service_role;

create function horsegpt.dm_notify_level_set(p_thread uuid, p_level text) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if p_level not in ('all', 'mentions', 'none') then raise exception 'HG_BAD_LEVEL' using errcode = '22023'; end if;
  if horsegpt_lockbox.my_link() is null or not horsegpt.dm_thread_access(p_thread) then
    raise exception 'Thread not found' using errcode = '42501';
  end if;
  insert into horsegpt_lockbox.dm_members (thread_id, link_id, notify_level) values (p_thread, horsegpt_lockbox.my_link(), p_level)
  on conflict (thread_id, link_id) do update set notify_level = excluded.notify_level;
end $$;
alter function horsegpt.dm_notify_level_set(uuid, text) owner to postgres;
revoke all on function horsegpt.dm_notify_level_set(uuid, text) from public, anon;
grant execute on function horsegpt.dm_notify_level_set(uuid, text) to authenticated, service_role;

create function horsegpt.dm_notify_level(p_thread uuid) returns text
  language sql stable security definer set search_path = ''
as $$
  select coalesce((select m.notify_level from horsegpt_lockbox.dm_members m
                   where m.thread_id = p_thread and m.link_id = horsegpt_lockbox.my_link()), 'all');
$$;
alter function horsegpt.dm_notify_level(uuid) owner to postgres;
revoke all on function horsegpt.dm_notify_level(uuid) from public, anon;
grant execute on function horsegpt.dm_notify_level(uuid) to authenticated, service_role;

-- dm_send_ex and dm_send: the same bodies as M7, with the alert level and mute respected.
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
               and horsegpt.dm_wants_alert(p_thread, m.link_id) loop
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
  if horsegpt.dm_wants_alert(p_thread, (select l.link_id from horsegpt_lockbox.links l where l.user_id = v_other)) then
    perform horsegpt.notify(v_other, 'messages', 'new_message', 'New message', null, '/messages/' || p_thread, v_uid, 'thread', p_thread);
  end if;
  return v_id;
end $$;


-- 2. Mentions.
create function horsegpt.dm_fill_mentions() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare t record; v_sender uuid := horsegpt.user_of_link(new.sender_link); r record;
begin
  if new.body is null or position('@' in new.body) = 0 then return new; end if;
  select th.kind into t from horsegpt_lockbox.dm_threads th where th.id = new.thread_id;
  if t.kind in ('group', 'team') and new.body ~* '(^|[^[:alnum:]_])@all([^[:alnum:]_]|$)' then
    insert into horsegpt_lockbox.dm_mentions (message_id, link_id, kind)
    select new.id, m.link_id, 'all' from horsegpt_lockbox.dm_members m
    where m.thread_id = new.thread_id and m.link_id <> new.sender_link and m.state = 'accepted'
    on conflict do nothing;
  end if;
  insert into horsegpt_lockbox.dm_mentions (message_id, link_id, kind)
  select distinct new.id, l.link_id, 'person'
  from regexp_matches(new.body, '@([A-Za-z0-9_.-]{2,40})', 'g') h(x)
  join horsegpt.accounts a on a.public_handle = lower(h.x[1])
  join horsegpt_lockbox.links l on l.user_id = a.user_id
  where l.link_id <> new.sender_link and horsegpt.dm_thread_access_for(a.user_id, new.thread_id)
  on conflict do nothing;
  for r in select mn.link_id, horsegpt.user_of_link(mn.link_id) uid from horsegpt_lockbox.dm_mentions mn
           where mn.message_id = new.id loop
    if not exists (select 1 from horsegpt.blocks b where (b.blocker = r.uid and b.blocked = v_sender)
                                                      or (b.blocker = v_sender and b.blocked = r.uid))
       and coalesce((select m.notify_level from horsegpt_lockbox.dm_members m
                     where m.thread_id = new.thread_id and m.link_id = r.link_id), 'all') <> 'none' then
      perform horsegpt.notify(r.uid, 'messages', 'mention', 'You were mentioned', null,
                              '/messages/' || new.thread_id, v_sender, 'thread', new.thread_id);
    end if;
  end loop;
  return new;
end $$;
alter function horsegpt.dm_fill_mentions() owner to postgres;
revoke all on function horsegpt.dm_fill_mentions() from public, anon, authenticated;
create trigger dm_fill_mentions after insert on horsegpt_lockbox.dm_messages
  for each row execute function horsegpt.dm_fill_mentions();

-- Who I can mention here (names and handles of members who can read the conversation and have opened it).
create function horsegpt.dm_mention_choices(p_thread uuid)
  returns table (handle text, name text)
  language sql stable security definer set search_path = ''
as $$
  select a.public_handle, horsegpt.safe_name(l.user_id)
  from horsegpt_lockbox.dm_members m
  join horsegpt_lockbox.links l on l.link_id = m.link_id
  join horsegpt.accounts a on a.user_id = l.user_id
  where m.thread_id = p_thread and horsegpt.dm_thread_access(p_thread) and m.link_id <> horsegpt_lockbox.my_link()
    and m.state = 'accepted' and a.public_handle is not null and not horsegpt.blocked_either(l.user_id)
  order by 2 limit 200;
$$;
alter function horsegpt.dm_mention_choices(uuid) owner to postgres;
revoke all on function horsegpt.dm_mention_choices(uuid) from public, anon;
grant execute on function horsegpt.dm_mention_choices(uuid) to authenticated, service_role;

-- 3. Typing and online, per member.
create table if not exists horsegpt_lockbox.member_chat_prefs (
  link_id uuid primary key references horsegpt_lockbox.links (link_id) on delete cascade,
  show_typing boolean,
  show_online boolean,
  updated_at timestamptz not null default now());
alter table horsegpt_lockbox.member_chat_prefs enable row level security;
revoke all on horsegpt_lockbox.member_chat_prefs from public, anon, authenticated;

insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_threads_on', true, true, 'Messages: off hides "Reply in thread". Existing threads stay readable.'),
  ('messages_mentions_all_on', true, true, 'Messages: off hides @all in group and team chats.'),
  ('messages_typing_default_on', true, true, 'Messages: members who never chose start with "typing" shown. Each member can change it.'),
  ('messages_presence_default_on', true, true, 'Messages: members who never chose start with "online" shown. Each member can change it.')
on conflict (key) do nothing;

create function horsegpt.dm_chat_prefs()
  returns table (show_typing boolean, show_online boolean)
  language sql stable security definer set search_path = ''
as $$
  select coalesce(p.show_typing, (select f.enabled from horsegpt.feature_switches f where f.key = 'messages_typing_default_on'), true),
         coalesce(p.show_online, (select f.enabled from horsegpt.feature_switches f where f.key = 'messages_presence_default_on'), true)
  from (select 1) x left join horsegpt_lockbox.member_chat_prefs p on p.link_id = horsegpt_lockbox.my_link();
$$;
alter function horsegpt.dm_chat_prefs() owner to postgres;
revoke all on function horsegpt.dm_chat_prefs() from public, anon;
grant execute on function horsegpt.dm_chat_prefs() to authenticated, service_role;

create function horsegpt.dm_chat_prefs_set(p_show_typing boolean, p_show_online boolean) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if horsegpt_lockbox.my_link() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.member_chat_prefs (link_id, show_typing, show_online)
  values (horsegpt_lockbox.my_link(), p_show_typing, p_show_online)
  on conflict (link_id) do update set show_typing = excluded.show_typing, show_online = excluded.show_online, updated_at = now();
end $$;
alter function horsegpt.dm_chat_prefs_set(boolean, boolean) owner to postgres;
revoke all on function horsegpt.dm_chat_prefs_set(boolean, boolean) from public, anon;
grant execute on function horsegpt.dm_chat_prefs_set(boolean, boolean) to authenticated, service_role;

-- 4. Who may join a conversation's live channel ("dm:<thread id>").
create function horsegpt.dm_realtime_ok(p_topic text) returns boolean
  language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_topic is null or p_topic !~ '^dm:[0-9a-f-]{36}$' then return false; end if;
  return horsegpt.dm_thread_access(substr(p_topic, 4)::uuid);
exception when others then
  return false;
end $$;
alter function horsegpt.dm_realtime_ok(text) owner to postgres;
revoke all on function horsegpt.dm_realtime_ok(text) from public, anon;
grant execute on function horsegpt.dm_realtime_ok(text) to authenticated, service_role;

do $$
begin
  if to_regclass('realtime.messages') is not null then
    create policy horsegpt_dm_live_read on realtime.messages for select to authenticated
      using (horsegpt.dm_realtime_ok(realtime.topic()));
    create policy horsegpt_dm_live_write on realtime.messages for insert to authenticated
      with check (horsegpt.dm_realtime_ok(realtime.topic()));
  end if;
end $$;
