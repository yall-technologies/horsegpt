-- Messages (BarnLine) change file M3: thread kinds (BarnLine spec v2, Section 6, DB change M3; build package W7).
-- One message store for every kind of chat: direct (today's 1:1), group (a Group's chat), team (a page's team chat),
-- page_channel and page_inbox (M5 fills these in). Today every thread is direct, so existing rows keep working.
--   1. dm_threads: kind (default direct), group_id, team_id, page_id, title.
--      dm_members: role, muted_until, pinned, archived (each member's own settings).
--      dm_messages: client_id (the phone-made id) with a unique index per sender, so a repeat send is ignored, and
--      transcript (the words of a voice message; M7 fills it in), so the reader below returns it from the start.
--   2. dm_thread_access: who may read and write a thread (direct: its two members; group: group members;
--      team: the page owner and active team members).
--   3. dm_open, dm_inbox, dm_threads and dm_thread_card look at direct threads only (a group chat never shows up as a
--      1:1); dm_thread_info gives the header for any kind.
--   4. New: dm_group_open, dm_team_open (get or make the one chat for a group or team), dm_inbox_ex (inbox tabs
--      Chats, Groups, Requests, Archived), dm_messages_ex (sender names, for group chats), dm_send_ex (every kind, with
--      the phone-made id), dm_member_prefs_set (mute, pin, archive). dm_send hands group and team threads to dm_send_ex.
--   Limits come from the admin-panel settings rows (messages_daily_send_limit, messages_group_daily_send_limit,
--   messages_thread_page). Minors: the private-message rule (M2) applies to direct threads only; group and team chats
--   follow the group's or team's own membership, and the linked parent sees them through M6.
-- Undo: undo/UNDO_20261219112000_horsegpt_messages_thread_kinds.sql (restores the old bodies; new columns stay unused).
-- Built-in check: dm thread and message counts are the same before and after (every existing thread stays direct).
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

create temp table _m3_before as
select (select count(*) from horsegpt_lockbox.dm_threads) threads,
       (select count(*) from horsegpt_lockbox.dm_messages) messages;

-- 1. New columns (all optional or defaulted, so existing rows are unchanged).
alter table horsegpt_lockbox.dm_threads
  add column if not exists kind text not null default 'direct',
  add column if not exists group_id uuid references horsegpt.groups (id) on delete cascade,
  add column if not exists team_id uuid references horsegpt.profiles (id) on delete cascade,
  add column if not exists page_id uuid references horsegpt.profiles (id) on delete cascade,
  add column if not exists title text;
alter table horsegpt_lockbox.dm_threads
  add constraint dm_threads_kind_check check (kind in ('direct', 'group', 'team', 'page_channel', 'page_inbox')),
  add constraint dm_threads_title_check check (title is null or char_length(title) <= 120),
  add constraint dm_threads_kind_target_check check (
    (kind = 'direct' and group_id is null and team_id is null and page_id is null)
    or (kind = 'group' and group_id is not null)
    or (kind = 'team' and team_id is not null)
    or (kind in ('page_channel', 'page_inbox') and page_id is not null));
create unique index if not exists dm_threads_one_group_chat on horsegpt_lockbox.dm_threads (group_id) where kind = 'group';
create unique index if not exists dm_threads_one_team_chat on horsegpt_lockbox.dm_threads (team_id) where kind = 'team';

alter table horsegpt_lockbox.dm_members
  add column if not exists role text not null default 'member',
  add column if not exists muted_until timestamptz,
  add column if not exists pinned boolean not null default false,
  add column if not exists archived boolean not null default false;
alter table horsegpt_lockbox.dm_members
  add constraint dm_members_role_check check (role in ('owner', 'admin', 'member'));

alter table horsegpt_lockbox.dm_messages add column if not exists client_id uuid;
alter table horsegpt_lockbox.dm_messages add column if not exists transcript text;
alter table horsegpt_lockbox.dm_messages
  add constraint dm_messages_transcript_check check (transcript is null or char_length(transcript) <= 10000);
create unique index if not exists dm_messages_client_once on horsegpt_lockbox.dm_messages (sender_link, client_id)
  where client_id is not null;

-- 2. Who may use a thread.
create function horsegpt.dm_thread_access(p_thread uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select case t.kind
      when 'direct' then exists (select 1 from horsegpt_lockbox.dm_members m
                                 where m.thread_id = t.id and m.link_id = horsegpt_lockbox.my_link())
      when 'group' then horsegpt.in_group(t.group_id)
      when 'team' then horsegpt.is_team_member(t.team_id)
      else false end
    from horsegpt_lockbox.dm_threads t where t.id = p_thread), false);
$$;
alter function horsegpt.dm_thread_access(uuid) owner to postgres;
revoke all on function horsegpt.dm_thread_access(uuid) from public, anon;
grant execute on function horsegpt.dm_thread_access(uuid) to authenticated, service_role;

-- 3. Direct-only readers.
CREATE OR REPLACE FUNCTION "horsegpt"."dm_open"("p_user" "uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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
end $$;

CREATE OR REPLACE FUNCTION "horsegpt"."dm_inbox"("p_box" "text" DEFAULT 'main'::"text") RETURNS TABLE("thread_id" "uuid", "other_user" "uuid", "other_name" "text", "last_message_at" timestamp with time zone, "preview" "text", "unread" integer, "last_from_me" boolean, "other_read_at" timestamp with time zone, "state" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select t.id, o.uid, horsegpt.display_name(o.uid), t.last_message_at,
         (select left(coalesce(d.body, '[attachment]'), 120) from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and (d.hidden_at is null or d.sender_link = me.link_id) order by d.created_at desc limit 1),
         (select count(*)::int from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and d.sender_link <> me.link_id and d.hidden_at is null
            and d.created_at > coalesce(me.last_read_at, '-infinity'::timestamptz)),
         (select d.sender_link = me.link_id from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and (d.hidden_at is null or d.sender_link = me.link_id) order by d.created_at desc limit 1),
         o.read_at, me.state
  from horsegpt_lockbox.dm_members me
  join horsegpt_lockbox.dm_threads t on t.id = me.thread_id and t.kind = 'direct'
  cross join lateral (select horsegpt.user_of_link(m.link_id) uid, m.last_read_at read_at from horsegpt_lockbox.dm_members m
                      where m.thread_id = t.id and m.link_id <> me.link_id limit 1) o
  where me.link_id = horsegpt_lockbox.my_link() and not horsegpt.blocked_by_me(o.uid)
    and me.state = case when p_box = 'requests' then 'request' else 'accepted' end
  order by t.last_message_at desc limit 200;
$$;

CREATE OR REPLACE FUNCTION "horsegpt"."dm_threads"() RETURNS TABLE("thread_id" "uuid", "other_user" "uuid", "other_name" "text", "last_message_at" timestamp with time zone, "preview" "text", "unread" integer)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select t.id, o.uid, horsegpt.display_name(o.uid), t.last_message_at,
         (select left(coalesce(d.body, '[attachment]'), 120) from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and (d.hidden_at is null or d.sender_link = me.link_id) order by d.created_at desc limit 1),
         (select count(*)::int from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and d.sender_link <> me.link_id and d.hidden_at is null
            and d.created_at > coalesce(me.last_read_at, '-infinity'::timestamptz))
  from horsegpt_lockbox.dm_members me
  join horsegpt_lockbox.dm_threads t on t.id = me.thread_id and t.kind = 'direct'
  cross join lateral (select horsegpt.user_of_link(m.link_id) uid from horsegpt_lockbox.dm_members m
                      where m.thread_id = t.id and m.link_id <> me.link_id limit 1) o
  where me.link_id = horsegpt_lockbox.my_link() and not horsegpt.blocked_by_me(o.uid)
  order by t.last_message_at desc limit 200;
$$;

-- Header facts for any thread the caller can use (group and team chats show the group or page, not one member).
create function horsegpt.dm_thread_info(p_thread uuid)
  returns table (thread_id uuid, kind text, title text, group_id uuid, team_id uuid, page_id uuid, member_count integer,
                 muted boolean, pinned boolean, archived boolean)
  language sql stable security definer set search_path = ''
as $$
  select t.id, t.kind,
         case t.kind when 'group' then (select g.name from horsegpt.groups g where g.id = t.group_id)
                     when 'team' then (select p.name from horsegpt.profiles p where p.id = t.team_id)
                     else t.title end,
         t.group_id, t.team_id, t.page_id,
         case t.kind when 'group' then (select count(*)::int from horsegpt.group_members gm
                                        where gm.group_id = t.group_id and gm.status = 'active')
                     when 'team' then (select count(*)::int + 1 from horsegpt.org_members om
                                       where om.profile_id = t.team_id and om.status = 'active')
                     else (select count(*)::int from horsegpt_lockbox.dm_members m where m.thread_id = t.id) end,
         coalesce(me.muted_until > now(), false), coalesce(me.pinned, false), coalesce(me.archived, false)
  from horsegpt_lockbox.dm_threads t
  left join horsegpt_lockbox.dm_members me on me.thread_id = t.id and me.link_id = horsegpt_lockbox.my_link()
  where t.id = p_thread and horsegpt.dm_thread_access(t.id);
$$;
alter function horsegpt.dm_thread_info(uuid) owner to postgres;
revoke all on function horsegpt.dm_thread_info(uuid) from public, anon;
grant execute on function horsegpt.dm_thread_info(uuid) to authenticated, service_role;

-- The 1:1 header card is for direct threads only.
CREATE OR REPLACE FUNCTION "horsegpt"."dm_thread_card"("p_thread" "uuid") RETURNS TABLE("thread_id" "uuid", "other_id" "uuid", "other_name" "text", "other_member_no" bigint, "i_follow" boolean, "follows_me" boolean, "blocked" boolean, "can_message" "text", "other_read_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select t.id, o.uid, coalesce(horsegpt.display_name(o.uid), 'Member'), horsegpt.member_no_of(o.uid),
         horsegpt.follows_member((select auth.uid()), o.uid), horsegpt.follows_member(o.uid, (select auth.uid())),
         horsegpt.blocked_by_me(o.uid), horsegpt.dm_can_message(o.uid),
         case when not horsegpt.blocked_either(o.uid) then o.last_read_at end
  from horsegpt_lockbox.dm_threads t
  join horsegpt_lockbox.dm_members me on me.thread_id = t.id and me.link_id = horsegpt_lockbox.my_link()
  cross join lateral (select horsegpt.user_of_link(m.link_id) uid, m.last_read_at from horsegpt_lockbox.dm_members m
                      where m.thread_id = t.id and m.link_id <> me.link_id limit 1) o
  where t.id = p_thread and t.kind = 'direct' and horsegpt.is_member();
$$;



-- 4. The one chat for a group or a team.
create function horsegpt.dm_group_open(p_group uuid) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_t uuid;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.in_group(p_group) then raise exception 'HG_NOT_MEMBER: join the group to chat' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.dm_threads (kind, group_id) values ('group', p_group)
  on conflict (group_id) where kind = 'group' do nothing;
  select t.id into v_t from horsegpt_lockbox.dm_threads t where t.kind = 'group' and t.group_id = p_group;
  insert into horsegpt_lockbox.dm_members (thread_id, link_id, role)
  values (v_t, v_me, case horsegpt.group_role(p_group) when 'owner' then 'owner' when 'admin' then 'admin' else 'member' end)
  on conflict (thread_id, link_id) do nothing;
  return v_t;
end $$;
alter function horsegpt.dm_group_open(uuid) owner to postgres;
revoke all on function horsegpt.dm_group_open(uuid) from public, anon;
grant execute on function horsegpt.dm_group_open(uuid) to authenticated, service_role;

create function horsegpt.dm_team_open(p_page uuid) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_t uuid;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_team_member(p_page) then raise exception 'HG_NOT_MEMBER: only the team can use this chat' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.dm_threads (kind, team_id) values ('team', p_page)
  on conflict (team_id) where kind = 'team' do nothing;
  select t.id into v_t from horsegpt_lockbox.dm_threads t where t.kind = 'team' and t.team_id = p_page;
  insert into horsegpt_lockbox.dm_members (thread_id, link_id, role)
  values (v_t, v_me, case when horsegpt.is_team_admin(p_page) then 'admin' else 'member' end)
  on conflict (thread_id, link_id) do nothing;
  return v_t;
end $$;
alter function horsegpt.dm_team_open(uuid) owner to postgres;
revoke all on function horsegpt.dm_team_open(uuid) from public, anon;
grant execute on function horsegpt.dm_team_open(uuid) to authenticated, service_role;

-- 5. Inbox with tabs: chats (direct), groups (group and team), requests, archived.
create function horsegpt.dm_inbox_ex(p_box text default 'chats')
  returns table (thread_id uuid, kind text, title text, other_user uuid, other_name text, group_id uuid, team_id uuid,
                 page_id uuid, last_message_at timestamptz, preview text, unread integer, last_from_me boolean,
                 other_read_at timestamptz, state text, muted boolean, pinned boolean, archived boolean)
  language sql stable security definer set search_path = ''
as $$
  select t.id, t.kind,
         case t.kind when 'group' then (select g.name from horsegpt.groups g where g.id = t.group_id)
                     when 'team' then (select p.name from horsegpt.profiles p where p.id = t.team_id)
                     else coalesce(t.title, horsegpt.display_name(o.uid)) end,
         o.uid, horsegpt.display_name(o.uid), t.group_id, t.team_id, t.page_id, t.last_message_at,
         (select left(coalesce(d.body, '[attachment]'), 120) from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and (d.hidden_at is null or d.sender_link = me.link_id) order by d.created_at desc limit 1),
         (select count(*)::int from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and d.sender_link <> me.link_id and d.hidden_at is null
            and d.created_at > coalesce(me.last_read_at, '-infinity'::timestamptz)),
         (select d.sender_link = me.link_id from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and (d.hidden_at is null or d.sender_link = me.link_id) order by d.created_at desc limit 1),
         o.read_at, me.state, coalesce(me.muted_until > now(), false), me.pinned, me.archived
  from horsegpt_lockbox.dm_members me
  join horsegpt_lockbox.dm_threads t on t.id = me.thread_id
  left join lateral (select horsegpt.user_of_link(m.link_id) uid, m.last_read_at read_at from horsegpt_lockbox.dm_members m
                     where t.kind = 'direct' and m.thread_id = t.id and m.link_id <> me.link_id limit 1) o on true
  where me.link_id = horsegpt_lockbox.my_link()
    and horsegpt.dm_thread_access(t.id)
    and (o.uid is null or not horsegpt.blocked_by_me(o.uid))
    and case coalesce(p_box, 'chats')
          when 'requests' then t.kind = 'direct' and me.state = 'request'
          when 'archived' then me.archived and me.state = 'accepted'
          when 'groups' then t.kind <> 'direct' and not me.archived
          else t.kind = 'direct' and me.state = 'accepted' and not me.archived end
  order by me.pinned desc, t.last_message_at desc limit 200;
$$;
alter function horsegpt.dm_inbox_ex(text) owner to postgres;
revoke all on function horsegpt.dm_inbox_ex(text) from public, anon;
grant execute on function horsegpt.dm_inbox_ex(text) to authenticated, service_role;

-- 6. Messages with sender names (group chats show who wrote what). Page size follows messages_thread_page.
create function horsegpt.dm_messages_ex(p_thread uuid, p_before timestamptz default null, p_limit integer default null)
  returns table (id uuid, sender uuid, sender_name text, mine boolean, body text, attachments jsonb, card jsonb,
                 created_at timestamptz, hidden boolean, client_id uuid, transcript text)
  language sql stable security definer set search_path = ''
as $$
  select d.id, horsegpt.user_of_link(d.sender_link), horsegpt.safe_name(horsegpt.user_of_link(d.sender_link)),
         d.sender_link = horsegpt_lockbox.my_link(), d.body, d.attachments, d.card, d.created_at, d.hidden_at is not null,
         case when d.sender_link = horsegpt_lockbox.my_link() then d.client_id end, d.transcript
  from horsegpt_lockbox.dm_messages d
  where d.thread_id = p_thread
    and horsegpt.dm_thread_access(p_thread)
    and (d.sender_link = horsegpt_lockbox.my_link() or not horsegpt.blocked_either(horsegpt.user_of_link(d.sender_link)))
    and (d.hidden_at is null or d.sender_link = horsegpt_lockbox.my_link())
    and d.created_at < coalesce(p_before, 'infinity'::timestamptz)
  order by d.created_at desc
  limit (select greatest(1, least(coalesce(p_limit, s), s)) from (select horsegpt.setting_int('messages_thread_page') s) x);
$$;
alter function horsegpt.dm_messages_ex(uuid, timestamptz, integer) owner to postgres;
revoke all on function horsegpt.dm_messages_ex(uuid, timestamptz, integer) from public, anon;
grant execute on function horsegpt.dm_messages_ex(uuid, timestamptz, integer) to authenticated, service_role;

-- 7. One send for every kind, with the phone-made id (a repeat returns the first message's id).
create function horsegpt.dm_send_ex(p_thread uuid, p_body text, p_attachments jsonb default '[]'::jsonb,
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
    if exists (select 1 from jsonb_array_elements(coalesce(p_attachments, '[]'::jsonb)) a
               where coalesce(a ->> 'path', '') not like p_thread::text || '/' || v_uid::text || '/%'
                  or coalesce(a ->> 'kind', '') not in ('photo', 'video', 'file')) then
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
alter function horsegpt.dm_send_ex(uuid, text, jsonb, jsonb, uuid) owner to postgres;
revoke all on function horsegpt.dm_send_ex(uuid, text, jsonb, jsonb, uuid) from public, anon;
grant execute on function horsegpt.dm_send_ex(uuid, text, jsonb, jsonb, uuid) to authenticated, service_role;

-- dm_send keeps its shape; a group or team thread goes through dm_send_ex.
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

-- 8. Each member's own settings for a thread.
create function horsegpt.dm_member_prefs_set(p_thread uuid, p_muted_until timestamptz, p_pinned boolean, p_archived boolean)
  returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if horsegpt_lockbox.my_link() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  update horsegpt_lockbox.dm_members
     set muted_until = p_muted_until, pinned = coalesce(p_pinned, pinned), archived = coalesce(p_archived, archived)
   where thread_id = p_thread and link_id = horsegpt_lockbox.my_link();
  if not found then raise exception 'Thread not found' using errcode = '42501'; end if;
end $$;
alter function horsegpt.dm_member_prefs_set(uuid, timestamptz, boolean, boolean) owner to postgres;
revoke all on function horsegpt.dm_member_prefs_set(uuid, timestamptz, boolean, boolean) from public, anon;
grant execute on function horsegpt.dm_member_prefs_set(uuid, timestamptz, boolean, boolean) to authenticated, service_role;

do $$
declare b record;
begin
  select * into b from _m3_before;
  if b.threads <> (select count(*) from horsegpt_lockbox.dm_threads)
     or b.messages <> (select count(*) from horsegpt_lockbox.dm_messages) then
    raise exception 'M3 check failed: message counts changed';
  end if;
end $$;
