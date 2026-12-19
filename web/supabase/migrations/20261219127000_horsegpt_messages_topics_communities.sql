-- Messages (BarnLine) change file M13b for build package W28: topics inside big group chats, and Community homes
-- (BarnLine spec v2, screens M24 and M25, pieces B-047 and B-048).
--   1. dm_topics: tabs inside a group or team chat (Hauling, For sale, Results), with tags. Any member starts one;
--      the starter or a chat admin closes or reopens it. Older topics (no post for messages_topic_older_days) sink
--      into their own section. Posts in a topic carry dm_messages.topic_id; the main stream shows only posts with no
--      topic (it is the General tab), so nothing is lost when topics are switched off: they show as one stream again.
--   2. dm_messages_view: the one reader behind a conversation page, a side thread and a topic.
--      dm_thread_messages keeps its shape and now calls it.
--   3. communities + community_groups: a club, association or show circuit links its groups and (optionally) a page
--      whose update channel is the announcements. Public by default like groups: any member sees a community and the
--      groups in it that they may see (horsegpt.group_visible). The starter runs it; a group joins when its owner or
--      admin adds it.
--   Setting messages_topic_older_days 30. Switches messages_topics_on, messages_communities_on.
-- Undo: undo/UNDO_20261219127000_horsegpt_messages_topics_communities.sql.
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

create table if not exists horsegpt_lockbox.dm_topics (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references horsegpt_lockbox.dm_threads (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  created_by uuid references horsegpt_lockbox.links (link_id) on delete set null,
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_by uuid references horsegpt_lockbox.links (link_id) on delete set null
);
create index if not exists dm_topics_thread on horsegpt_lockbox.dm_topics (thread_id, last_at desc);
alter table horsegpt_lockbox.dm_topics enable row level security;

alter table horsegpt_lockbox.dm_messages
  add column if not exists topic_id uuid references horsegpt_lockbox.dm_topics (id) on delete set null;
create index if not exists dm_messages_topic on horsegpt_lockbox.dm_messages (topic_id, created_at desc) where topic_id is not null;

create table if not exists horsegpt.chat_communities (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  about text check (about is null or char_length(about) <= 1000),
  page_id uuid references horsegpt.profiles (id) on delete set null,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  hidden_at timestamptz
);
create table if not exists horsegpt.community_groups (
  community_id uuid not null references horsegpt.chat_communities (id) on delete cascade,
  group_id uuid not null references horsegpt.groups (id) on delete cascade,
  added_by uuid references auth.users (id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (community_id, group_id)
);
create index if not exists community_groups_group on horsegpt.community_groups (group_id);
alter table horsegpt.chat_communities enable row level security;
alter table horsegpt.community_groups enable row level security;
create policy communities_select on horsegpt.chat_communities for select to authenticated
  using (horsegpt.is_member() and (hidden_at is null or owner_id = (select auth.uid()) or horsegpt.is_admin()));
create policy community_groups_select on horsegpt.community_groups for select to authenticated
  using (horsegpt.group_visible(group_id));
grant select on horsegpt.chat_communities, horsegpt.community_groups to authenticated;
grant all on horsegpt.chat_communities, horsegpt.community_groups to service_role;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('messages_topic_older_days', '30'::jsonb, false, true, 'A topic with no new post for this many days moves to Older topics.',
   'integer', 1, 365, false, 'Older topics after', 'Messages', 'days')
on conflict (key) do nothing;
insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_topics_on', true, true, 'Messages: off shows big group chats as one stream again (topic posts stay).'),
  ('messages_communities_on', true, true, 'Messages: off hides Community homes; their groups show on their own.')
on conflict (key) do nothing;

-- The one reader for a conversation page, a side thread (p_root) or a topic (p_topic). With neither, the General
-- stream: top-level posts that are in no topic.
create function horsegpt.dm_messages_view(p_thread uuid, p_before timestamptz, p_limit integer, p_root uuid, p_topic uuid)
  returns table (id uuid, sender uuid, sender_name text, mine boolean, body text, attachments jsonb, card jsonb,
                 created_at timestamptz, hidden boolean, client_id uuid, transcript text, edited boolean, format text,
                 reply_to uuid, reply_name text, reply_body text, reactions jsonb, pinned boolean, saved boolean,
                 thread_replies integer)
  language sql stable security definer set search_path = ''
as $$
  with me as (select horsegpt_lockbox.my_link() l),
  page as (
    select d.* from horsegpt_lockbox.dm_messages d, me
    where d.thread_id = p_thread and horsegpt.dm_thread_access(p_thread)
      and (d.sender_link = me.l or not horsegpt.blocked_either(horsegpt.user_of_link(d.sender_link)))
      and (d.hidden_at is null or d.sender_link = me.l)
      and d.created_at < coalesce(p_before, 'infinity'::timestamptz)
      and (case when p_root is null then d.thread_root_id is null else d.thread_root_id = p_root or d.id = p_root end)
      and (p_root is not null or d.topic_id is not distinct from p_topic
           or (p_topic is null and not horsegpt.dm_switch_on('messages_topics_on')))
    order by d.created_at desc
    limit (select greatest(1, least(coalesce(p_limit, s), s)) from (select horsegpt.setting_int('messages_thread_page') s) x))
  select d.id, horsegpt.user_of_link(d.sender_link), horsegpt.safe_name(horsegpt.user_of_link(d.sender_link)),
         d.sender_link = me.l, d.body, d.attachments, d.card, d.created_at, d.hidden_at is not null,
         case when d.sender_link = me.l then d.client_id end, d.transcript, d.edited_at is not null, d.format, d.reply_to_id,
         case when horsegpt.dm_message_ok(d.reply_to_id) is not null
              then horsegpt.safe_name(horsegpt.user_of_link(r.sender_link)) end,
         case when horsegpt.dm_message_ok(d.reply_to_id) is not null then left(coalesce(r.body, r.transcript, ''), 120) end,
         coalesce((select jsonb_agg(jsonb_build_object('emoji', g.emoji, 'count', g.n, 'mine', g.mine) order by g.n desc, g.emoji)
                   from (select a.emoji, count(*) n, bool_or(a.link_id = me.l) mine
                         from horsegpt_lockbox.dm_reactions a where a.message_id = d.id group by a.emoji) g), '[]'::jsonb),
         d.pinned_at is not null,
         exists (select 1 from horsegpt_lockbox.dm_saved s where s.message_id = d.id and s.link_id = me.l),
         (select count(*)::int from horsegpt_lockbox.dm_messages t
          where t.thread_root_id = d.id and t.hidden_at is null and p_root is null)
  from page d cross join me
  left join horsegpt_lockbox.dm_messages r on r.id = d.reply_to_id
  order by d.created_at desc;
$$;
alter function horsegpt.dm_messages_view(uuid, timestamptz, integer, uuid, uuid) owner to postgres;
revoke all on function horsegpt.dm_messages_view(uuid, timestamptz, integer, uuid, uuid) from public, anon;
grant execute on function horsegpt.dm_messages_view(uuid, timestamptz, integer, uuid, uuid) to authenticated, service_role;

CREATE OR REPLACE FUNCTION horsegpt.dm_thread_messages(p_thread uuid, p_before timestamptz default null,
                                                       p_limit integer default null, p_root uuid default null)
  returns table (id uuid, sender uuid, sender_name text, mine boolean, body text, attachments jsonb, card jsonb,
                 created_at timestamptz, hidden boolean, client_id uuid, transcript text, edited boolean, format text,
                 reply_to uuid, reply_name text, reply_body text, reactions jsonb, pinned boolean, saved boolean,
                 thread_replies integer)
  language sql stable security definer set search_path = ''
as $$
  select * from horsegpt.dm_messages_view(p_thread, p_before, p_limit, p_root, null);
$$;

-- Topics: group and team chats only; topics switch on.
create function horsegpt.dm_topics_ok(p_thread uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select horsegpt.dm_switch_on('messages_topics_on') and horsegpt.dm_thread_access(p_thread)
     and exists (select 1 from horsegpt_lockbox.dm_threads t where t.id = p_thread and t.kind in ('group', 'team'));
$$;
alter function horsegpt.dm_topics_ok(uuid) owner to postgres;
revoke all on function horsegpt.dm_topics_ok(uuid) from public, anon;
grant execute on function horsegpt.dm_topics_ok(uuid) to authenticated, service_role;

create function horsegpt.dm_topic_create(p_thread uuid, p_title text, p_tags text[] default '{}') returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_id uuid; v_tags text[];
begin
  if not horsegpt.dm_topics_ok(p_thread) then raise exception 'HG_NOT_ALLOWED: topics are for group and team chats you are in' using errcode = '42501'; end if;
  select coalesce(array_agg(distinct lower(left(btrim(x), 24))), '{}') into v_tags
    from unnest(coalesce(p_tags, '{}')) x where btrim(x) <> '';
  insert into horsegpt_lockbox.dm_topics (thread_id, title, tags, created_by)
  values (p_thread, btrim(p_title), v_tags, horsegpt_lockbox.my_link()) returning id into v_id;
  return v_id;
end $$;
alter function horsegpt.dm_topic_create(uuid, text, text[]) owner to postgres;
revoke all on function horsegpt.dm_topic_create(uuid, text, text[]) from public, anon;
grant execute on function horsegpt.dm_topic_create(uuid, text, text[]) to authenticated, service_role;

create function horsegpt.dm_topic_close(p_topic uuid, p_closed boolean) returns void
  language plpgsql security definer set search_path = ''
as $$
declare t horsegpt_lockbox.dm_topics%rowtype;
begin
  select * into t from horsegpt_lockbox.dm_topics where id = p_topic;
  if t.id is null or not horsegpt.dm_topics_ok(t.thread_id) then raise exception 'HG_NOT_FOUND: topic not found' using errcode = '22023'; end if;
  if t.created_by is distinct from horsegpt_lockbox.my_link() and not horsegpt.dm_is_chat_admin(t.thread_id) then
    raise exception 'HG_NOT_ALLOWED: the topic starter or a chat admin closes topics' using errcode = '42501';
  end if;
  update horsegpt_lockbox.dm_topics
     set closed_at = case when p_closed then now() end, closed_by = case when p_closed then horsegpt_lockbox.my_link() end
   where id = p_topic;
end $$;
alter function horsegpt.dm_topic_close(uuid, boolean) owner to postgres;
revoke all on function horsegpt.dm_topic_close(uuid, boolean) from public, anon;
grant execute on function horsegpt.dm_topic_close(uuid, boolean) to authenticated, service_role;

-- The topic tabs: posts, unread for me, closed, and whether it has sunk into Older topics.
create function horsegpt.dm_topics_list(p_thread uuid, p_tag text default null)
  returns table (id uuid, title text, tags text[], closed boolean, mine boolean, last_at timestamptz, posts integer,
                 unread integer, older boolean)
  language sql stable security definer set search_path = ''
as $$
  select t.id, t.title, t.tags, t.closed_at is not null, t.created_by = horsegpt_lockbox.my_link(), t.last_at,
         (select count(*)::int from horsegpt_lockbox.dm_messages d where d.topic_id = t.id and d.hidden_at is null),
         (select count(*)::int from horsegpt_lockbox.dm_messages d
           where d.topic_id = t.id and d.hidden_at is null and d.sender_link <> horsegpt_lockbox.my_link()
             and d.created_at > coalesce((select m.last_read_at from horsegpt_lockbox.dm_members m
                                          where m.thread_id = t.thread_id and m.link_id = horsegpt_lockbox.my_link()), '-infinity'::timestamptz)),
         t.last_at < now() - make_interval(days => horsegpt.setting_int('messages_topic_older_days'))
    from horsegpt_lockbox.dm_topics t
   where t.thread_id = p_thread and horsegpt.dm_topics_ok(p_thread)
     and (p_tag is null or lower(p_tag) = any (t.tags))
   order by t.closed_at is not null, t.last_at desc;
$$;
alter function horsegpt.dm_topics_list(uuid, text) owner to postgres;
revoke all on function horsegpt.dm_topics_list(uuid, text) from public, anon;
grant execute on function horsegpt.dm_topics_list(uuid, text) to authenticated, service_role;

create function horsegpt.dm_topic_messages(p_topic uuid, p_before timestamptz default null, p_limit integer default null)
  returns table (id uuid, sender uuid, sender_name text, mine boolean, body text, attachments jsonb, card jsonb,
                 created_at timestamptz, hidden boolean, client_id uuid, transcript text, edited boolean, format text,
                 reply_to uuid, reply_name text, reply_body text, reactions jsonb, pinned boolean, saved boolean,
                 thread_replies integer)
  language sql stable security definer set search_path = ''
as $$
  select v.* from horsegpt_lockbox.dm_topics t
  cross join lateral horsegpt.dm_messages_view(t.thread_id, p_before, p_limit, null, t.id) v
  where t.id = p_topic and horsegpt.dm_topics_ok(t.thread_id);
$$;
alter function horsegpt.dm_topic_messages(uuid, timestamptz, integer) owner to postgres;
revoke all on function horsegpt.dm_topic_messages(uuid, timestamptz, integer) from public, anon;
grant execute on function horsegpt.dm_topic_messages(uuid, timestamptz, integer) to authenticated, service_role;

-- Post in a topic: every rule of an ordinary send (dm_send_v2), then the post joins the topic. A closed topic refuses
-- (the send box keeps the words and says why).
create function horsegpt.dm_topic_post(p_topic uuid, p_body text, p_client_id uuid default null, p_format text default 'plain')
  returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare t horsegpt_lockbox.dm_topics%rowtype; v_id uuid;
begin
  select * into t from horsegpt_lockbox.dm_topics where id = p_topic;
  if t.id is null or not horsegpt.dm_topics_ok(t.thread_id) then raise exception 'HG_NOT_FOUND: topic not found' using errcode = '22023'; end if;
  if t.closed_at is not null then raise exception 'HG_TOPIC_CLOSED: this topic was closed' using errcode = '42501'; end if;
  v_id := horsegpt.dm_send_v2(t.thread_id, p_body, '[]'::jsonb, null, p_client_id, null, p_format, false);
  update horsegpt_lockbox.dm_messages set topic_id = p_topic
   where id = v_id and sender_link = horsegpt_lockbox.my_link() and topic_id is null;
  update horsegpt_lockbox.dm_topics set last_at = now() where id = p_topic;
  return v_id;
end $$;
alter function horsegpt.dm_topic_post(uuid, text, uuid, text) owner to postgres;
revoke all on function horsegpt.dm_topic_post(uuid, text, uuid, text) from public, anon;
grant execute on function horsegpt.dm_topic_post(uuid, text, uuid, text) to authenticated, service_role;

-- Communities.
create function horsegpt.community_create(p_name text, p_about text default null, p_page uuid default null) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if not horsegpt.dm_switch_on('messages_communities_on') or not horsegpt.is_member() then
    raise exception 'HG_NOT_ALLOWED: communities are off' using errcode = '42501';
  end if;
  if p_page is not null and not horsegpt.is_team_admin(p_page) then
    raise exception 'HG_NOT_ALLOWED: only the page''s team admins can make it the announcements' using errcode = '42501';
  end if;
  insert into horsegpt.chat_communities (name, about, page_id, owner_id)
  values (btrim(p_name), nullif(btrim(coalesce(p_about, '')), ''), p_page, (select auth.uid())) returning id into v_id;
  return v_id;
end $$;
alter function horsegpt.community_create(text, text, uuid) owner to postgres;
revoke all on function horsegpt.community_create(text, text, uuid) from public, anon;
grant execute on function horsegpt.community_create(text, text, uuid) to authenticated, service_role;

-- Add or take out a group: the community's starter, and the group's owner or admin, both have to be the caller.
create function horsegpt.community_group_set(p_community uuid, p_group uuid, p_in boolean) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from horsegpt.chat_communities c where c.id = p_community and c.owner_id = (select auth.uid()) and c.hidden_at is null) then
    raise exception 'HG_NOT_ALLOWED: only the community''s starter adds groups' using errcode = '42501';
  end if;
  if p_in then
    if coalesce(horsegpt.group_role(p_group), '') not in ('owner', 'admin') then
      raise exception 'HG_NOT_ALLOWED: add groups you own or run' using errcode = '42501';
    end if;
    insert into horsegpt.community_groups (community_id, group_id, added_by) values (p_community, p_group, (select auth.uid()))
    on conflict do nothing;
  else
    delete from horsegpt.community_groups where community_id = p_community and group_id = p_group;
  end if;
end $$;
alter function horsegpt.community_group_set(uuid, uuid, boolean) owner to postgres;
revoke all on function horsegpt.community_group_set(uuid, uuid, boolean) from public, anon;
grant execute on function horsegpt.community_group_set(uuid, uuid, boolean) to authenticated, service_role;

-- A Community home: announcements page, then each group I may see, with members, join rule and whether I'm in.
create function horsegpt.community_home(p_community uuid) returns jsonb
  language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'about', c.about, 'mine', c.owner_id = (select auth.uid()),
    'page', case when p.id is not null then jsonb_build_object('id', p.id, 'name', p.name) end,
    'groups', coalesce((select jsonb_agg(jsonb_build_object(
        'id', g.id, 'name', g.name, 'slug', g.slug, 'join_rule', g.join_rule, 'in_it', horsegpt.in_group(g.id),
        'members', (select count(*) from horsegpt.group_members m where m.group_id = g.id and m.status = 'active'))
        order by g.name)
      from horsegpt.community_groups cg join horsegpt.groups g on g.id = cg.group_id
      where cg.community_id = c.id and horsegpt.group_visible(g.id)), '[]'::jsonb))
  from horsegpt.chat_communities c
  left join horsegpt.profiles p on p.id = c.page_id
  where c.id = p_community and horsegpt.is_member() and horsegpt.dm_switch_on('messages_communities_on')
    and (c.hidden_at is null or c.owner_id = (select auth.uid()));
$$;
alter function horsegpt.community_home(uuid) owner to postgres;
revoke all on function horsegpt.community_home(uuid) from public, anon;
grant execute on function horsegpt.community_home(uuid) to authenticated, service_role;

-- Communities I started or that hold a group I'm in (the Messages list), and groups I may add (my own or run).
create function horsegpt.communities_mine()
  returns table (id uuid, name text, groups integer, mine boolean)
  language sql stable security definer set search_path = ''
as $$
  select c.id, c.name, (select count(*)::int from horsegpt.community_groups cg where cg.community_id = c.id),
         c.owner_id = (select auth.uid())
    from horsegpt.chat_communities c
   where horsegpt.dm_switch_on('messages_communities_on') and c.hidden_at is null
     and (c.owner_id = (select auth.uid())
          or exists (select 1 from horsegpt.community_groups cg where cg.community_id = c.id and horsegpt.in_group(cg.group_id)))
   order by c.name;
$$;
alter function horsegpt.communities_mine() owner to postgres;
revoke all on function horsegpt.communities_mine() from public, anon;
grant execute on function horsegpt.communities_mine() to authenticated, service_role;
