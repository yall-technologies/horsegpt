-- One set of extras for every chat (private, page, group, barn): replies, reactions, pins, polls, scheduled sends, page replies and a parent's rules.
-- The words themselves stay in the three tables they already live in. Adds tables, three empty columns and helper functions; changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261226170100_horsegpt_messages_tables.sql
alter table horsegpt_lockbox.dm_threads add column if not exists page_id uuid references horsegpt.profiles (id) on delete set null;
-- Who answered for the page when this chat began. The chat is open only while that person still owns the page.
alter table horsegpt_lockbox.dm_threads add column if not exists page_link uuid references horsegpt_lockbox.links (link_id) on delete set null;
create index if not exists dm_threads_page_link_idx on horsegpt_lockbox.dm_threads (page_link) where page_link is not null;
-- Staff can hide a barn message after a report, the same way as a group message.
alter table horsegpt.barn_messages add column if not exists hidden_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'horsegpt' and policyname = 'barn_messages_hidden') then
    create policy barn_messages_hidden on horsegpt.barn_messages as restrictive for select to authenticated using (hidden_at is null or sender_id = (select auth.uid()));
  end if;
end $$;
create index if not exists dm_threads_page_idx on horsegpt_lockbox.dm_threads (page_id) where page_id is not null;

create table if not exists horsegpt_lockbox.msg_state (
  id uuid primary key default gen_random_uuid(),
  chat uuid not null,
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  pinned_at timestamptz,
  archived_at timestamptz,
  muted_until timestamptz,
  marked_unread boolean not null default false,
  alerts text not null default 'all' check (alerts in ('all', 'mentions', 'none')),
  nickname text check (char_length(nickname) between 1 and 60),
  last_read_at timestamptz,
  typing_at timestamptz,
  cleared_at timestamptz,
  unique (chat, link_id)
);
create index if not exists msg_state_link_idx on horsegpt_lockbox.msg_state (link_id);

create table if not exists horsegpt_lockbox.msg_extras (
  message_id uuid primary key,
  chat uuid not null,
  sender_link uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  client_id uuid,
  reply_to uuid,
  attachments jsonb not null default '[]'::jsonb check (jsonb_typeof(attachments) = 'array'),
  card jsonb check (card is null or pg_column_size(card) <= 4000),
  mentions uuid[] not null default '{}',
  mentions_all boolean not null default false,
  no_text boolean not null default false,
  automatic boolean not null default false,
  edited_at timestamptz,
  pinned_at timestamptz,
  pinned_by uuid,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (sender_link, client_id)
);
create index if not exists msg_extras_chat_idx on horsegpt_lockbox.msg_extras (chat, created_at desc);

create table if not exists horsegpt_lockbox.msg_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null,
  chat uuid not null,
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  kind text not null check (kind in ('like', 'love', 'yes', 'win', 'watching', 'no')),
  created_at timestamptz not null default now(),
  unique (message_id, link_id)
);
create index if not exists msg_reactions_link_idx on horsegpt_lockbox.msg_reactions (link_id);

create table if not exists horsegpt_lockbox.msg_edits (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null,
  body text not null,
  replaced_at timestamptz not null default now()
);
create index if not exists msg_edits_message_idx on horsegpt_lockbox.msg_edits (message_id, replaced_at);

create table if not exists horsegpt_lockbox.msg_saved (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  message_id uuid not null,
  chat uuid not null,
  created_at timestamptz not null default now(),
  unique (link_id, message_id)
);

-- The kept copy of a deleted message (20261225139908) also holds what it said before it was changed.
alter table horsegpt_lockbox.msg_removed add column if not exists earlier jsonb not null default '[]'::jsonb;

create table if not exists horsegpt_lockbox.msg_later (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  chat uuid not null,
  kind text not null check (kind in ('send', 'remind')),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  message_id uuid,
  due_at timestamptz not null,
  repeats text not null default 'none' check (repeats in ('none', 'daily', 'weekly', 'monthly')),
  status text not null default 'waiting' check (status in ('waiting', 'done', 'failed', 'cancelled')),
  why text,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists msg_later_due_idx on horsegpt_lockbox.msg_later (due_at) where status = 'waiting';
create index if not exists msg_later_link_idx on horsegpt_lockbox.msg_later (link_id, due_at);
-- One row: when the site's timed jobs last sent what was due. The screens say from this whether a message goes out on time or waits for someone to open Messages.
create table if not exists horsegpt_lockbox.msg_later_timer (
  id uuid primary key default gen_random_uuid(),
  only_one boolean not null default true unique check (only_one),
  ran_at timestamptz
);
comment on table horsegpt_lockbox.msg_later_timer is 'When the timed jobs last sent the messages set for later. No member data.';
insert into horsegpt_lockbox.msg_later_timer default values on conflict (only_one) do nothing;

create table if not exists horsegpt_lockbox.msg_votes (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null,
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  choice integer not null check (choice between 0 and 19),
  created_at timestamptz not null default now(),
  unique (message_id, link_id, choice)
);
create index if not exists msg_votes_link_idx on horsegpt_lockbox.msg_votes (link_id);

create table if not exists horsegpt_lockbox.msg_prefs (
  link_id uuid primary key references horsegpt_lockbox.links (link_id) on delete cascade,
  receipts boolean not null default true,
  presence boolean not null default true,
  who text not null default 'everyone' check (who in ('everyone', 'people_i_know')),
  updates_seen_at timestamptz,
  last_seen_at timestamptz
);

-- When anything in a chat last changed, so an open chat asks one small question instead of loading everything again.
create table if not exists horsegpt_lockbox.msg_beat (
  chat uuid primary key,
  changed_at timestamptz not null default now()
);

-- What a linked parent decided about a child's messages. No row means messages are on, as today.
create table if not exists horsegpt_lockbox.minor_message_rules (
  minor_link uuid primary key references horsegpt_lockbox.links (link_id) on delete cascade,
  private_off boolean not null default false,
  groups_off boolean not null default false,
  set_by uuid references horsegpt_lockbox.links (link_id) on delete set null,
  set_at timestamptz not null default now()
);
create index if not exists minor_message_rules_by_idx on horsegpt_lockbox.minor_message_rules (set_by);

-- A child who leaves a group or barn chat, or is taken out: when that was, so the parent keeps reading what was said until then.
create table if not exists horsegpt_lockbox.minor_chats_left (
  id uuid primary key default gen_random_uuid(),
  minor_link uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  chat uuid not null,
  kind text not null check (kind in ('group', 'barn')),
  title text not null,
  left_at timestamptz not null default now(),
  unique (minor_link, chat)
);
create index if not exists minor_chats_left_chat_idx on horsegpt_lockbox.minor_chats_left (chat);
alter table horsegpt_lockbox.minor_chats_left enable row level security;
alter table horsegpt_lockbox.minor_chats_left force row level security;
revoke all on horsegpt_lockbox.minor_chats_left from public, anon, authenticated;

create table if not exists horsegpt_lockbox.page_reply_setup (
  page_id uuid primary key references horsegpt.profiles (id) on delete cascade,
  hello text check (char_length(hello) between 1 and 1000),
  away_on boolean not null default false,
  away text check (char_length(away) between 1 and 1000),
  changed_at timestamptz not null default now()
);

create table if not exists horsegpt_lockbox.page_replies (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references horsegpt.profiles (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 60),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  words text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists page_replies_page_idx on horsegpt_lockbox.page_replies (page_id);

create table if not exists horsegpt_lockbox.page_message_updates (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references horsegpt.profiles (id) on delete cascade,
  author_link uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists page_message_updates_page_idx on horsegpt_lockbox.page_message_updates (page_id, created_at desc);
create index if not exists page_message_updates_author_idx on horsegpt_lockbox.page_message_updates (author_link);

-- Locked box: no member reads or writes these tables directly, only through the functions, which check who is asking.
alter table horsegpt_lockbox.msg_state enable row level security;
alter table horsegpt_lockbox.msg_state force row level security;
alter table horsegpt_lockbox.msg_extras enable row level security;
alter table horsegpt_lockbox.msg_extras force row level security;
alter table horsegpt_lockbox.msg_reactions enable row level security;
alter table horsegpt_lockbox.msg_reactions force row level security;
alter table horsegpt_lockbox.msg_edits enable row level security;
alter table horsegpt_lockbox.msg_edits force row level security;
alter table horsegpt_lockbox.msg_saved enable row level security;
alter table horsegpt_lockbox.msg_saved force row level security;
alter table horsegpt_lockbox.msg_later enable row level security;
alter table horsegpt_lockbox.msg_later force row level security;
alter table horsegpt_lockbox.msg_later_timer enable row level security;
alter table horsegpt_lockbox.msg_later_timer force row level security;
alter table horsegpt_lockbox.msg_votes enable row level security;
alter table horsegpt_lockbox.msg_votes force row level security;
alter table horsegpt_lockbox.msg_prefs enable row level security;
alter table horsegpt_lockbox.msg_prefs force row level security;
alter table horsegpt_lockbox.msg_beat enable row level security;
alter table horsegpt_lockbox.msg_beat force row level security;
alter table horsegpt_lockbox.minor_message_rules enable row level security;
alter table horsegpt_lockbox.minor_message_rules force row level security;
alter table horsegpt_lockbox.page_reply_setup enable row level security;
alter table horsegpt_lockbox.page_reply_setup force row level security;
alter table horsegpt_lockbox.page_replies enable row level security;
alter table horsegpt_lockbox.page_replies force row level security;
alter table horsegpt_lockbox.page_message_updates enable row level security;
alter table horsegpt_lockbox.page_message_updates force row level security;
revoke all on horsegpt_lockbox.msg_state,
  horsegpt_lockbox.msg_extras,
  horsegpt_lockbox.msg_reactions,
  horsegpt_lockbox.msg_edits,
  horsegpt_lockbox.msg_saved,
  horsegpt_lockbox.msg_later,
  horsegpt_lockbox.msg_later_timer,
  horsegpt_lockbox.msg_votes,
  horsegpt_lockbox.msg_prefs,
  horsegpt_lockbox.msg_beat,
  horsegpt_lockbox.minor_message_rules,
  horsegpt_lockbox.page_reply_setup,
  horsegpt_lockbox.page_replies,
  horsegpt_lockbox.page_message_updates from public, anon, authenticated;

create or replace function horsegpt._msg_link(p_user uuid) returns uuid language sql stable security definer set search_path = '' as $$
  select l.link_id from horsegpt_lockbox.links l where l.user_id = p_user;
$$;

-- Which kind of chat an id is for this member: private, page, group or barn. Nothing when it isn't theirs.
create or replace function horsegpt._msg_kind(p_user uuid, p_chat uuid) returns text language sql stable security definer set search_path = '' as $$
  select case
    when not horsegpt.account_active(p_user) then null
    when d.id is not null then case when d.page_id is null and d.page_link is null then 'direct' else 'page' end
    when exists (select 1 from horsegpt.group_members g where g.group_id = p_chat and g.user_id = p_user and g.status = 'active') then 'group'
    when horsegpt._barn_access(p_user, p_chat, 'team') then 'barn' end
  from (select 1) one
  left join lateral (select t.id, t.page_id, t.page_link from horsegpt_lockbox.dm_threads t
     join horsegpt_lockbox.dm_members m on m.thread_id = t.id and m.link_id = horsegpt._msg_link(p_user)
    where t.id = p_chat) d on true;
$$;

-- The signed-in member's own answer to the same question.
create or replace function horsegpt.msg_kind(p_chat uuid) returns text language sql stable security definer set search_path = '' as $$
  select horsegpt._msg_kind((select auth.uid()), p_chat);
$$;

create or replace function horsegpt._msg_people(p_chat uuid) returns setof uuid language sql stable security definer set search_path = '' as $$
  select u.id from (
    select l.user_id as id from horsegpt_lockbox.dm_members m join horsegpt_lockbox.links l on l.link_id = m.link_id where m.thread_id = p_chat
    union select g.user_id from horsegpt.group_members g where g.group_id = p_chat and g.status = 'active'
    union select b.user_id from horsegpt.barn_members b where b.barn_id = p_chat and horsegpt._barn_access(b.user_id, p_chat, 'team')
    union select p.owner_id from horsegpt.profiles p where p.id = p_chat and p.kind in ('farm', 'business')) u
  where horsegpt.account_active(u.id);
$$;

create or replace function horsegpt._msg_touch(p_chat uuid) returns void language sql security definer set search_path = '' as $$
  insert into horsegpt_lockbox.msg_beat (chat, changed_at) values (p_chat, clock_timestamp())
  on conflict (chat) do update set changed_at = excluded.changed_at;
$$;

-- A parent turned this kind of message off for one of the two; the parent's own chat with the child always stays open.
create or replace function horsegpt._msg_parent_off(p_a uuid, p_b uuid, p_group boolean) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt_lockbox.minor_message_rules r join horsegpt_lockbox.links l on l.link_id = r.minor_link
    where l.user_id in (p_a, p_b) and horsegpt.is_minor_account(l.user_id)
      and case when p_group then l.user_id = p_a and r.groups_off
               else r.private_off and not horsegpt.is_linked_parent(case when l.user_id = p_a then p_b else p_a end, l.user_id) end);
$$;

-- May this member write in this chat right now? 'ok' or the reason. The same safety rules as the older send functions, for a named member,
-- so a message set for later is checked again at the moment it goes out.
create or replace function horsegpt._msg_may(p_from uuid, p_chat uuid) returns text language plpgsql stable security definer set search_path = '' as $$
declare v_kind text := horsegpt._msg_kind(p_from, p_chat); v_other uuid; v_state text; v_size int; v_open boolean;
begin
  if v_kind is null then return 'not_member'; end if;
  if v_kind in ('direct', 'page') then
    if v_kind = 'page' and not exists (select 1 from horsegpt_lockbox.dm_threads t join horsegpt.profiles p on p.id = t.page_id
         where t.id = p_chat and t.page_link = horsegpt._msg_link(p.owner_id)) then return 'page_moved'; end if;
    select horsegpt.user_of_link(m.link_id), m.state into v_other, v_state from horsegpt_lockbox.dm_members m
     where m.thread_id = p_chat and m.link_id <> horsegpt._msg_link(p_from) limit 1;
    if v_other is null or not horsegpt.account_active(v_other) or v_state = 'declined'
       or exists (select 1 from horsegpt.blocks b where (b.blocker, b.blocked) in ((p_from, v_other), (v_other, p_from))) then
      return 'unavailable';
    end if;
    if horsegpt._msg_parent_off(p_from, v_other, false) then return 'parent_off'; end if;
    if horsegpt.youth_message_rule(p_from, v_other) <> 'ok' then return 'youth_rule'; end if;
    if v_state = 'request' and (select count(*) from horsegpt_lockbox.dm_messages d where d.thread_id = p_chat
         and d.sender_link = horsegpt._msg_link(p_from)) >= horsegpt.setting_int('request_messages_max', 3) then return 'request_wait'; end if;
    return 'ok';
  end if;
  if horsegpt._msg_parent_off(p_from, null, true) then return 'parent_off'; end if;
  select count(*), coalesce(bool_and(horsegpt.youth_message_rule(p_from, x.id) = 'ok'), true) into v_size, v_open
    from (select p.id from horsegpt._msg_people(p_chat) as p (id) where p.id <> p_from
           limit greatest(horsegpt.setting_int('parent_rule_chat_people', 2), 2)) x;
  return case when v_size < greatest(horsegpt.setting_int('parent_rule_chat_people', 2), 2) and not v_open then 'youth_rule' else 'ok' end;
end $$;

-- The messages of one chat this member may see, newest first. Every screen reads through here, so blocks, hidden messages, the parent rule
-- and a cleared history hold everywhere the same way.
create or replace function horsegpt._msg_slice(p_chat uuid, p_kind text, p_before timestamptz, p_after timestamptz, p_limit int,
  p_q text default null, p_files boolean default false)
returns table (id uuid, sender uuid, mine boolean, body text, attachments jsonb, card jsonb, created_at timestamptz, hidden boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link(); v_before timestamptz := coalesce(p_before, 'infinity');
  v_after timestamptz; v_like text := '%' || replace(replace(replace(p_q, '!', '!!'), '%', '!%'), '_', '!_') || '%';
begin
  select greatest(coalesce(p_after, '-infinity'), coalesce(s.cleared_at, '-infinity')) into v_after
    from (select 1) one left join horsegpt_lockbox.msg_state s on s.chat = p_chat and s.link_id = v_link;
  if p_kind in ('direct', 'page') then
    return query select d.id, horsegpt.user_of_link(d.sender_link), d.sender_link = v_link, d.body,
        case when d.attachments = '[]'::jsonb then coalesce(x.attachments, '[]'::jsonb) else d.attachments end, coalesce(x.card, d.card), d.created_at, d.hidden_at is not null
      from horsegpt_lockbox.dm_messages d left join horsegpt_lockbox.msg_extras x on x.message_id = d.id
     where d.thread_id = p_chat and x.deleted_at is null and (d.hidden_at is null or d.sender_link = v_link)
       and d.created_at < v_before and d.created_at > v_after and (p_q is null or (d.body ilike v_like escape '!' and x.no_text is not true))
       and (not p_files or d.attachments <> '[]'::jsonb or x.attachments <> '[]'::jsonb)
     order by d.created_at desc limit p_limit;
  elsif p_kind = 'group' then
    return query select d.id, horsegpt.user_of_link(d.sender_link), d.sender_link = v_link, d.body, coalesce(x.attachments, '[]'::jsonb), x.card, d.created_at, d.hidden_at is not null
      from horsegpt_lockbox.group_messages d left join horsegpt_lockbox.msg_extras x on x.message_id = d.id
     where d.group_id = p_chat and x.deleted_at is null and (d.hidden_at is null or d.sender_link = v_link)
       and d.created_at < v_before and d.created_at > v_after and (p_q is null or (d.body ilike v_like escape '!' and x.no_text is not true))
       and (not p_files or x.attachments <> '[]'::jsonb)
       and (d.sender_link = v_link or (horsegpt.account_active(horsegpt.user_of_link(d.sender_link))
         and not horsegpt.blocked_either(horsegpt.user_of_link(d.sender_link)) and horsegpt.group_shows(p_chat, horsegpt.user_of_link(d.sender_link))))
     order by d.created_at desc limit p_limit;
  elsif p_kind = 'barn' then
    return query select d.id, d.sender_id, d.sender_id = v_me, d.body, coalesce(x.attachments, '[]'::jsonb), x.card, d.created_at, d.hidden_at is not null
      from horsegpt.barn_messages d left join horsegpt_lockbox.msg_extras x on x.message_id = d.id
     where d.barn_id = p_chat and d.to_user_id is null and (d.hidden_at is null or d.sender_id = v_me)
       and d.created_at < v_before and d.created_at > v_after and (p_q is null or (d.body ilike v_like escape '!' and x.no_text is not true))
       and (not p_files or x.attachments <> '[]'::jsonb)
       and (d.sender_id = v_me or (horsegpt.account_active(d.sender_id) and not horsegpt.blocked_either(d.sender_id) and horsegpt.barn_chat_shows(p_chat, d.sender_id)))
     order by d.created_at desc limit p_limit;
  end if;
end $$;

-- The name beside a message: the page's name for the person who answers for a page, so a chat with a page never shows who runs it.
create or replace function horsegpt._msg_name(p_chat uuid, p_user uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select coalesce(p.name, 'Closed page') from horsegpt_lockbox.dm_threads t left join horsegpt.profiles p on p.id = t.page_id
                    where t.id = p_chat and t.page_link = horsegpt._msg_link(p_user)), horsegpt.safe_name(p_user));
$$;

-- One message by its id, with the chat it is in. Internal: callers check the chat first.
create or replace function horsegpt._msg_one(p_id uuid)
returns table (chat uuid, store text, sender uuid, sender_link uuid, body text, created_at timestamptz, hidden boolean, reported boolean)
language sql stable security definer set search_path = '' as $$
  select q.chat, q.store, q.sender, q.sender_link, q.body, q.created_at, q.hidden or x.deleted_at is not null,
         exists (select 1 from horsegpt.reports r where r.target_id = p_id and r.target_kind in ('message', 'group_message') and r.status = 'open')
  from (select d.thread_id as chat, 'dm'::text as store, horsegpt.user_of_link(d.sender_link) as sender, d.sender_link, d.body, d.created_at, d.hidden_at is not null as hidden
          from horsegpt_lockbox.dm_messages d where d.id = p_id
        union all select g.group_id, 'group', horsegpt.user_of_link(g.sender_link), g.sender_link, g.body, g.created_at, g.hidden_at is not null
          from horsegpt_lockbox.group_messages g where g.id = p_id
        union all select b.barn_id, 'barn', b.sender_id, horsegpt._msg_link(b.sender_id), b.body, b.created_at, b.hidden_at is not null
          from horsegpt.barn_messages b where b.id = p_id and b.to_user_id is null) q
  left join horsegpt_lockbox.msg_extras x on x.message_id = p_id;
$$;

-- Can the signed-in member see this message? The same reader as the chat itself decides.
create or replace function horsegpt._msg_seen(p_id uuid) returns uuid language sql stable security definer set search_path = '' as $$
  select o.chat from horsegpt._msg_one(p_id) o
   where exists (select 1 from horsegpt._msg_slice(o.chat, horsegpt.msg_kind(o.chat), o.created_at + interval '1 microsecond',
                                                   o.created_at - interval '1 microsecond', 50) s where s.id = p_id);
$$;

-- Files in a chat live in the folder named after the chat. Private chats keep their own rule; this adds groups, barns and a linked parent.
create or replace function horsegpt.msg_folder_ok(p_folder text) returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return horsegpt.msg_kind(p_folder::uuid) is not null;
exception when others then return false;
end $$;
create or replace function horsegpt.msg_folder_parent(p_folder text) returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (select 1 from horsegpt_lockbox.guardian_links g join horsegpt_lockbox.links l on l.link_id = g.minor_link
    where g.guardian_link = horsegpt_lockbox.my_link() and g.approved_at is not null and g.ended_at is null
      and horsegpt.is_minor_account(l.user_id) and exists (select 1 from horsegpt._parent_chats(l.user_id) c where c.chat = p_folder::uuid and c.until = 'infinity'));
exception when others then return false;
end $$;
-- A sent file belongs to its message: which messages of its chat hold it, and when they were sent. The folder is the chat's own name.
create or replace function horsegpt._msg_file_at(p_name text) returns timestamptz language plpgsql stable security definer set search_path = '' as $$
declare v_chat uuid := split_part(p_name, '/', 1)::uuid; v_has jsonb := jsonb_build_array(jsonb_build_object('path', p_name));
begin
  return (select min(q.at) from (
    select d.created_at as at from horsegpt_lockbox.dm_messages d where d.thread_id = v_chat and d.attachments @> v_has
    union all select o.created_at from horsegpt_lockbox.msg_extras x cross join lateral horsegpt._msg_one(x.message_id) o where x.chat = v_chat and x.attachments @> v_has
    union all select r.created_at from horsegpt_lockbox.msg_removed r where r.chat = v_chat and r.attachments @> v_has) q);
exception when others then return null;
end $$;
create or replace function horsegpt.msg_file_free(p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt._msg_file_at(p_name) is null;
$$;
-- After a child is taken out of a chat, the parent still opens the files sent before that, one by one.
create or replace function horsegpt.msg_file_parent(p_name text) returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (select 1 from horsegpt_lockbox.guardian_links g join horsegpt_lockbox.links l on l.link_id = g.minor_link cross join lateral horsegpt._parent_chats(l.user_id) c
    where g.guardian_link = horsegpt_lockbox.my_link() and g.approved_at is not null and g.ended_at is null and horsegpt.is_minor_account(l.user_id)
      and c.chat = split_part(p_name, '/', 1)::uuid and horsegpt._msg_file_at(p_name) <= c.until);
exception when others then return false;
end $$;
-- A file follows its message: it opens for whoever put it there and for the people who see a message that holds it, by the same reader as the chat.
create or replace function horsegpt.msg_file_open(p_name text) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_chat uuid; v_has jsonb := jsonb_build_array(jsonb_build_object('path', p_name));
begin
  if split_part(p_name, '/', 2) = (select auth.uid())::text then return true; end if;
  v_chat := split_part(p_name, '/', 1)::uuid;
  return exists (select 1 from (
      select d.id from horsegpt_lockbox.dm_messages d where d.thread_id = v_chat and d.attachments @> v_has
      union select x.message_id from horsegpt_lockbox.msg_extras x where x.chat = v_chat and x.attachments @> v_has) m
    where horsegpt._msg_seen(m.id) = v_chat);
exception when others then return false;
end $$;
-- A file goes up only where its owner may write.
create or replace function horsegpt.msg_folder_write(p_folder text) returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return horsegpt._msg_may((select auth.uid()), p_folder::uuid) in ('ok', 'request_wait');
exception when others then return false;
end $$;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'horsegpt_msg_media_insert') then
    create policy horsegpt_msg_media_insert on storage.objects for insert to authenticated with check (bucket_id = 'dm-media'
      and (storage.foldername(name))[2] = (select auth.uid())::text and horsegpt.msg_folder_ok((storage.foldername(name))[1]));
    create policy horsegpt_msg_media_select on storage.objects for select to authenticated using (bucket_id = 'dm-media'
      and horsegpt.msg_folder_ok((storage.foldername(name))[1]));
    create policy horsegpt_msg_media_parent on storage.objects for select to authenticated using (bucket_id = 'dm-media'
      and (horsegpt.msg_folder_parent((storage.foldername(name))[1]) or horsegpt.msg_file_parent(name)));
    create policy horsegpt_msg_media_kept on storage.objects as restrictive for delete to authenticated using (bucket_id <> 'dm-media' or horsegpt.msg_file_free(name));
    create policy horsegpt_msg_media_follows on storage.objects as restrictive for select to authenticated using (bucket_id <> 'dm-media'
      or horsegpt.msg_file_open(name) or horsegpt.msg_folder_parent((storage.foldername(name))[1]) or horsegpt.msg_file_parent(name));
    create policy horsegpt_msg_media_write on storage.objects as restrictive for insert to authenticated with check (bucket_id <> 'dm-media'
      or horsegpt.msg_folder_write((storage.foldername(name))[1]));
  end if;
end $$;
update storage.buckets set allowed_mime_types = array(select distinct m from unnest(allowed_mime_types
  || array['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/x-m4a']) m order by m) where id = 'dm-media';

revoke all on function horsegpt._msg_link(uuid), horsegpt._msg_kind(uuid, uuid), horsegpt.msg_kind(uuid), horsegpt._msg_people(uuid), horsegpt._msg_touch(uuid), horsegpt._msg_parent_off(uuid, uuid, boolean), horsegpt._msg_may(uuid, uuid), horsegpt._msg_slice(uuid, text, timestamptz, timestamptz, int, text, boolean), horsegpt._msg_name(uuid, uuid), horsegpt._msg_one(uuid), horsegpt._msg_seen(uuid), horsegpt.msg_folder_ok(text), horsegpt.msg_folder_parent(text), horsegpt._msg_file_at(text), horsegpt.msg_file_free(text), horsegpt.msg_file_parent(text), horsegpt.msg_file_open(text), horsegpt.msg_folder_write(text) from public, anon, authenticated;
grant execute on function horsegpt.msg_kind(uuid), horsegpt.msg_folder_ok(text), horsegpt.msg_folder_parent(text), horsegpt.msg_file_free(text), horsegpt.msg_file_parent(text), horsegpt.msg_file_open(text), horsegpt.msg_folder_write(text) to authenticated;
