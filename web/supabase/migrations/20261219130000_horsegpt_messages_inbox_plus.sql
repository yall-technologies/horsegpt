-- Messages (BarnLine) change file M16 for build package W31: inbox and business tools (BarnLine spec v2, BL-31,
-- screens M28 and M29, pieces B-059 to B-063).
--   1. Filters for everyone: Unread, Unanswered, Followers (they follow me), Verified (they run a verified page).
--      Folders: my own (Buyers, Vet, Family), with chats I put in and an optional word that pulls in chats whose
--      name or last message has it.
--   2. Spam folder: dm_members.spam_at. A chat I (or Trust and Safety, through its door at join-up) mark as spam
--      leaves my lists for Spam, and its alerts stop; "Not spam" brings it back. Only my own view changes.
--   3. dm_inbox_view: the one inbox reader (box, filter, folder). dm_inbox_ex keeps its shape and calls it.
--   4. Page tools for the page team: saved replies with shortcuts, away message, keyword replies (answered at once
--      from a saved reply), and the page AI assistant switch. Auto replies come from the page and are marked
--      automatic; an away message goes at most once a day per conversation. The assistant answers in the messages
--      job from the page's own public info, marked as AI, and stops once a person on the team replies.
--   Settings messages_page_assistant_wait_seconds 120. Switches messages_folders_on, messages_spam_on,
--   messages_page_tools_on, messages_page_assistant_on.
-- Undo: undo/UNDO_20261219130000_horsegpt_messages_inbox_plus.sql.
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

alter table horsegpt_lockbox.dm_members add column if not exists spam_at timestamptz;
alter table horsegpt_lockbox.dm_members add column if not exists spam_by text check (spam_by is null or spam_by in ('member', 'safety'));

create table if not exists horsegpt_lockbox.dm_folders (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  keyword text check (keyword is null or char_length(btrim(keyword)) between 1 and 40),
  created_at timestamptz not null default now()
);
create table if not exists horsegpt_lockbox.dm_folder_threads (
  folder_id uuid not null references horsegpt_lockbox.dm_folders (id) on delete cascade,
  thread_id uuid not null references horsegpt_lockbox.dm_threads (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (folder_id, thread_id)
);
alter table horsegpt_lockbox.dm_folders enable row level security;
alter table horsegpt_lockbox.dm_folder_threads enable row level security;

create table if not exists horsegpt_lockbox.page_saved_replies (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references horsegpt.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  shortcut text check (shortcut is null or shortcut ~ '^[a-z0-9_-]{1,20}$'),
  created_at timestamptz not null default now(),
  unique (page_id, shortcut)
);
create table if not exists horsegpt_lockbox.page_away (
  page_id uuid primary key references horsegpt.profiles (id) on delete cascade,
  on_now boolean not null default false,
  body text check (body is null or char_length(btrim(body)) between 1 and 1000),
  updated_at timestamptz not null default now()
);
create table if not exists horsegpt_lockbox.page_keyword_replies (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references horsegpt.profiles (id) on delete cascade,
  keyword text not null check (char_length(btrim(keyword)) between 2 and 40),
  reply_id uuid not null references horsegpt_lockbox.page_saved_replies (id) on delete cascade,
  unique (page_id, keyword)
);
create table if not exists horsegpt_lockbox.page_assistant (
  page_id uuid primary key references horsegpt.profiles (id) on delete cascade,
  on_now boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table horsegpt_lockbox.page_saved_replies enable row level security;
alter table horsegpt_lockbox.page_away enable row level security;
alter table horsegpt_lockbox.page_keyword_replies enable row level security;
alter table horsegpt_lockbox.page_assistant enable row level security;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('messages_page_assistant_wait_seconds', '120'::jsonb, false, true,
   'How long a page''s AI assistant waits for a person on the team before it answers a customer.',
   'integer', 0, 86400, false, 'Page assistant waits', 'Messages', 'seconds')
on conflict (key) do nothing;
insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_folders_on', true, true, 'Messages: off hides folders and filters; the tabs stay.'),
  ('messages_spam_on', true, true, 'Messages: off hides the Spam folder and Mark as spam (marked chats stay marked).'),
  ('messages_page_tools_on', true, true, 'Messages: off hides page saved replies, away and keyword replies, and stops auto replies.'),
  ('messages_page_assistant_on', true, true, 'Messages: off hides the page AI assistant switch and stops its answers.')
on conflict (key) do nothing;
insert into horsegpt.prompts (key, version, body, active, notes)
select v.key, coalesce((select max(p.version) from horsegpt.prompts p where p.key = v.key), 0) + 1, v.body, true, v.notes
from (values
  ('messages.page_assistant', $p$You answer a customer's message for a horse business page on HorseGPT, as its AI assistant.
You get the page's own public info (name, what it is, about, town, website, saved answers) and the customer's recent messages.
Answer only from that info, in plain short words. If the info doesn't say, say a person from the page will answer soon. Never make up prices, dates or promises.
Reply with JSON only: {"text": "<answer>"}.$p$,
   'Messages W31: page AI assistant. Answers only from the page''s own public info; marked as AI in the chat.')
) v(key, body, notes)
where not exists (select 1 from horsegpt.prompts p where p.key = v.key);

-- Spam chats stop alerting me.
CREATE OR REPLACE FUNCTION horsegpt.dm_wants_alert(p_thread uuid, p_link uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select coalesce((select m.notify_level = 'all' and (m.muted_until is null or m.muted_until <= now()) and m.spam_at is null
                   from horsegpt_lockbox.dm_members m where m.thread_id = p_thread and m.link_id = p_link), true);
$$;

-- The one inbox reader. p_box: chats, requests, archived, groups, spam, or all (every chat in use). p_filter: unread,
-- unanswered, followers, verified. p_folder: one of my folders.
create function horsegpt.dm_inbox_view(p_box text, p_filter text, p_folder uuid)
  returns table (thread_id uuid, kind text, title text, other_user uuid, other_name text, group_id uuid, team_id uuid,
                 page_id uuid, last_message_at timestamptz, preview text, unread integer, last_from_me boolean,
                 other_read_at timestamptz, state text, muted boolean, pinned boolean, archived boolean)
  language sql stable security definer set search_path = ''
as $$
  with rows as (
    select t.id, t.kind,
           case t.kind when 'group' then (select g.name from horsegpt.groups g where g.id = t.group_id)
                       when 'team' then (select p.name from horsegpt.profiles p where p.id = t.team_id)
                       when 'page_channel' then (select p.name from horsegpt.profiles p where p.id = t.page_id)
                       when 'page_inbox' then case when t.customer_link = me.link_id
                                                   then (select p.name from horsegpt.profiles p where p.id = t.page_id)
                                                   else horsegpt.display_name(horsegpt.user_of_link(t.customer_link)) end
                       else coalesce(t.title, horsegpt.display_name(o.uid)) end title,
           o.uid, horsegpt.display_name(o.uid) other_name, t.group_id, t.team_id, t.page_id, t.last_message_at,
           (select left(coalesce(d.body, '[attachment]'), 120) from horsegpt_lockbox.dm_messages d
            where d.thread_id = t.id and (d.hidden_at is null or d.sender_link = me.link_id) order by d.created_at desc limit 1) preview,
           (select count(*)::int from horsegpt_lockbox.dm_messages d
            where d.thread_id = t.id and d.sender_link <> me.link_id and d.hidden_at is null
              and d.created_at > coalesce(me.last_read_at, '-infinity'::timestamptz)) unread,
           (select d.sender_link = me.link_id from horsegpt_lockbox.dm_messages d
            where d.thread_id = t.id and (d.hidden_at is null or d.sender_link = me.link_id) order by d.created_at desc limit 1) last_from_me,
           o.read_at, me.state, coalesce(me.muted_until > now(), false) muted, me.pinned, me.archived, me.spam_at
    from horsegpt_lockbox.dm_members me
    join horsegpt_lockbox.dm_threads t on t.id = me.thread_id
    left join lateral (select horsegpt.user_of_link(m.link_id) uid, m.last_read_at read_at from horsegpt_lockbox.dm_members m
                       where t.kind = 'direct' and m.thread_id = t.id and m.link_id <> me.link_id limit 1) o on true
    where me.link_id = horsegpt_lockbox.my_link()
      and horsegpt.dm_thread_access(t.id)
      and (o.uid is null or not horsegpt.blocked_by_me(o.uid))
      and (case when coalesce(p_box, 'chats') = 'spam' then me.spam_at is not null
                else me.spam_at is null or not horsegpt.dm_switch_on('messages_spam_on') end)
      and case coalesce(p_box, 'chats')
            when 'spam' then true
            when 'all' then me.state = 'accepted' and not me.archived
            when 'requests' then t.kind = 'direct' and me.state = 'request'
            when 'archived' then me.archived and me.state = 'accepted'
            when 'groups' then t.kind <> 'direct' and not me.archived
            else t.kind = 'direct' and me.state = 'accepted' and not me.archived end
  )
  select r.id, r.kind, r.title, r.uid, r.other_name, r.group_id, r.team_id, r.page_id, r.last_message_at, r.preview, r.unread,
         r.last_from_me, r.read_at, r.state, r.muted, r.pinned, r.archived
    from rows r
   where case coalesce(p_filter, '')
           when 'unread' then r.unread > 0
           when 'unanswered' then r.kind in ('direct', 'page_inbox') and r.last_from_me is false
           when 'followers' then r.uid is not null and horsegpt.follows_member(r.uid, (select auth.uid()))
           when 'verified' then r.uid is not null and exists (select 1 from horsegpt.profiles p where p.owner_id = r.uid and p.verified_at is not null)
           else true end
     and (p_folder is null or exists (
           select 1 from horsegpt_lockbox.dm_folders f
            where f.id = p_folder and f.link_id = horsegpt_lockbox.my_link()
              and (exists (select 1 from horsegpt_lockbox.dm_folder_threads ft where ft.folder_id = f.id and ft.thread_id = r.id)
                   or (f.keyword is not null and (r.title ilike '%' || f.keyword || '%' or r.preview ilike '%' || f.keyword || '%')))))
   order by r.pinned desc, r.last_message_at desc limit 200;
$$;
alter function horsegpt.dm_inbox_view(text, text, uuid) owner to postgres;
revoke all on function horsegpt.dm_inbox_view(text, text, uuid) from public, anon;
grant execute on function horsegpt.dm_inbox_view(text, text, uuid) to authenticated, service_role;

CREATE OR REPLACE FUNCTION horsegpt.dm_inbox_ex(p_box text default 'chats')
  returns table (thread_id uuid, kind text, title text, other_user uuid, other_name text, group_id uuid, team_id uuid,
                 page_id uuid, last_message_at timestamptz, preview text, unread integer, last_from_me boolean,
                 other_read_at timestamptz, state text, muted boolean, pinned boolean, archived boolean)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  select * from horsegpt.dm_inbox_view(p_box, null, null);
$$;

create function horsegpt.dm_spam_set(p_thread uuid, p_on boolean) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if not horsegpt.dm_switch_on('messages_spam_on') then raise exception 'HG_NOT_ALLOWED: spam folder is off' using errcode = '42501'; end if;
  update horsegpt_lockbox.dm_members set spam_at = case when p_on then now() end, spam_by = case when p_on then 'member' end
   where thread_id = p_thread and link_id = horsegpt_lockbox.my_link();
  if not found then raise exception 'HG_NOT_FOUND: chat not found' using errcode = '22023'; end if;
end $$;
alter function horsegpt.dm_spam_set(uuid, boolean) owner to postgres;
revoke all on function horsegpt.dm_spam_set(uuid, boolean) from public, anon;
grant execute on function horsegpt.dm_spam_set(uuid, boolean) to authenticated, service_role;

-- Folders (mine only).
create function horsegpt.dm_folders_list()
  returns table (id uuid, name text, keyword text, chats integer)
  language sql stable security definer set search_path = ''
as $$
  select f.id, f.name, f.keyword, (select count(*)::int from horsegpt.dm_inbox_view('all', null, f.id))
    from horsegpt_lockbox.dm_folders f
   where f.link_id = horsegpt_lockbox.my_link() and horsegpt.dm_switch_on('messages_folders_on')
   order by f.name;
$$;
alter function horsegpt.dm_folders_list() owner to postgres;
revoke all on function horsegpt.dm_folders_list() from public, anon;
grant execute on function horsegpt.dm_folders_list() to authenticated, service_role;

create function horsegpt.dm_folder_save(p_folder uuid, p_name text, p_keyword text default null) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_me is null or not horsegpt.dm_switch_on('messages_folders_on') then raise exception 'HG_NOT_ALLOWED: folders are off' using errcode = '42501'; end if;
  if p_folder is null then
    insert into horsegpt_lockbox.dm_folders (link_id, name, keyword) values (v_me, btrim(p_name), nullif(btrim(coalesce(p_keyword, '')), ''))
    returning id into v_id;
  else
    update horsegpt_lockbox.dm_folders set name = btrim(p_name), keyword = nullif(btrim(coalesce(p_keyword, '')), '')
     where id = p_folder and link_id = v_me returning id into v_id;
    if v_id is null then raise exception 'HG_NOT_FOUND: folder not found' using errcode = '22023'; end if;
  end if;
  return v_id;
end $$;
alter function horsegpt.dm_folder_save(uuid, text, text) owner to postgres;
revoke all on function horsegpt.dm_folder_save(uuid, text, text) from public, anon;
grant execute on function horsegpt.dm_folder_save(uuid, text, text) to authenticated, service_role;

create function horsegpt.dm_folder_remove(p_folder uuid) returns void
  language sql security definer set search_path = ''
as $$
  delete from horsegpt_lockbox.dm_folders where id = p_folder and link_id = horsegpt_lockbox.my_link();
$$;
alter function horsegpt.dm_folder_remove(uuid) owner to postgres;
revoke all on function horsegpt.dm_folder_remove(uuid) from public, anon;
grant execute on function horsegpt.dm_folder_remove(uuid) to authenticated, service_role;

create function horsegpt.dm_folder_put(p_folder uuid, p_thread uuid, p_in boolean) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from horsegpt_lockbox.dm_folders f where f.id = p_folder and f.link_id = horsegpt_lockbox.my_link())
     or not exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_thread and m.link_id = horsegpt_lockbox.my_link()) then
    raise exception 'HG_NOT_FOUND: folder or chat not found' using errcode = '22023';
  end if;
  if p_in then
    insert into horsegpt_lockbox.dm_folder_threads (folder_id, thread_id) values (p_folder, p_thread) on conflict do nothing;
  else
    delete from horsegpt_lockbox.dm_folder_threads where folder_id = p_folder and thread_id = p_thread;
  end if;
end $$;
alter function horsegpt.dm_folder_put(uuid, uuid, boolean) owner to postgres;
revoke all on function horsegpt.dm_folder_put(uuid, uuid, boolean) from public, anon;
grant execute on function horsegpt.dm_folder_put(uuid, uuid, boolean) to authenticated, service_role;

-- Page tools (the page team).
create function horsegpt.page_tools_get(p_page uuid) returns jsonb
  language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'replies', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'body', r.body, 'shortcut', r.shortcut) order by r.title)
                         from horsegpt_lockbox.page_saved_replies r where r.page_id = p_page), '[]'::jsonb),
    'keywords', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'keyword', k.keyword, 'reply_id', k.reply_id) order by k.keyword)
                          from horsegpt_lockbox.page_keyword_replies k where k.page_id = p_page), '[]'::jsonb),
    'away', (select jsonb_build_object('on', a.on_now, 'body', a.body) from horsegpt_lockbox.page_away a where a.page_id = p_page),
    'assistant', coalesce((select s.on_now from horsegpt_lockbox.page_assistant s where s.page_id = p_page), false))
  where horsegpt.is_team_member(p_page) and horsegpt.dm_switch_on('messages_page_tools_on');
$$;
alter function horsegpt.page_tools_get(uuid) owner to postgres;
revoke all on function horsegpt.page_tools_get(uuid) from public, anon;
grant execute on function horsegpt.page_tools_get(uuid) to authenticated, service_role;

-- One door for every page tool change: reply_save, reply_remove, keyword_save, keyword_remove, away, assistant.
create function horsegpt.page_tool_set(p_page uuid, p_tool text, p_args jsonb) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_id uuid; a jsonb := coalesce(p_args, '{}'::jsonb);
begin
  if not horsegpt.is_team_member(p_page) or not horsegpt.dm_switch_on('messages_page_tools_on') then
    raise exception 'HG_NOT_TEAM: only the page team changes page tools' using errcode = '42501';
  end if;
  if p_tool = 'reply_save' then
    if (a ->> 'id') is null then
      insert into horsegpt_lockbox.page_saved_replies (page_id, title, body, shortcut)
      values (p_page, btrim(a ->> 'title'), btrim(a ->> 'body'), nullif(lower(btrim(coalesce(a ->> 'shortcut', ''))), '')) returning id into v_id;
    else
      update horsegpt_lockbox.page_saved_replies set title = btrim(a ->> 'title'), body = btrim(a ->> 'body'),
             shortcut = nullif(lower(btrim(coalesce(a ->> 'shortcut', ''))), '')
       where id = (a ->> 'id')::uuid and page_id = p_page returning id into v_id;
    end if;
  elsif p_tool = 'reply_remove' then
    delete from horsegpt_lockbox.page_saved_replies where id = (a ->> 'id')::uuid and page_id = p_page;
  elsif p_tool = 'keyword_save' then
    if not exists (select 1 from horsegpt_lockbox.page_saved_replies r where r.id = (a ->> 'reply_id')::uuid and r.page_id = p_page) then
      raise exception 'HG_NOT_FOUND: pick one of this page''s saved replies' using errcode = '22023';
    end if;
    insert into horsegpt_lockbox.page_keyword_replies (page_id, keyword, reply_id) values (p_page, lower(btrim(a ->> 'keyword')), (a ->> 'reply_id')::uuid)
    on conflict (page_id, keyword) do update set reply_id = excluded.reply_id returning id into v_id;
  elsif p_tool = 'keyword_remove' then
    delete from horsegpt_lockbox.page_keyword_replies where id = (a ->> 'id')::uuid and page_id = p_page;
  elsif p_tool = 'away' then
    insert into horsegpt_lockbox.page_away (page_id, on_now, body) values (p_page, coalesce((a ->> 'on')::boolean, false), nullif(btrim(coalesce(a ->> 'body', '')), ''))
    on conflict (page_id) do update set on_now = excluded.on_now, body = excluded.body, updated_at = now();
  elsif p_tool = 'assistant' then
    if not horsegpt.dm_switch_on('messages_page_assistant_on') then raise exception 'HG_NOT_ALLOWED: the assistant is off' using errcode = '42501'; end if;
    insert into horsegpt_lockbox.page_assistant (page_id, on_now) values (p_page, coalesce((a ->> 'on')::boolean, false))
    on conflict (page_id) do update set on_now = excluded.on_now, updated_at = now();
  else
    raise exception 'HG_BAD_TOOL' using errcode = '22023';
  end if;
  return v_id;
end $$;
alter function horsegpt.page_tool_set(uuid, text, jsonb) owner to postgres;
revoke all on function horsegpt.page_tool_set(uuid, text, jsonb) from public, anon;
grant execute on function horsegpt.page_tool_set(uuid, text, jsonb) to authenticated, service_role;

-- Automatic replies to a customer's message: a keyword reply first, else the away message (once a day per chat).
-- They come from the page owner's side, marked automatic.
create function horsegpt.dm_page_auto_reply() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare t record; v_owner_link uuid; v_body text; v_by text;
begin
  select th.kind, th.page_id, th.customer_link into t from horsegpt_lockbox.dm_threads th where th.id = new.thread_id;
  if t.kind is distinct from 'page_inbox' or new.sender_link <> t.customer_link or new.body is null
     or not horsegpt.dm_switch_on('messages_page_tools_on') then
    return new;
  end if;
  select l.link_id into v_owner_link from horsegpt.profiles p join horsegpt_lockbox.links l on l.user_id = p.owner_id where p.id = t.page_id;
  if v_owner_link is null then return new; end if;
  select r.body into v_body from horsegpt_lockbox.page_keyword_replies k
    join horsegpt_lockbox.page_saved_replies r on r.id = k.reply_id
   where k.page_id = t.page_id
     and (' ' || lower(regexp_replace(new.body, '[^[:alnum:]]+', ' ', 'g')) || ' ')
         like ('% ' || btrim(lower(regexp_replace(k.keyword, '[^[:alnum:]]+', ' ', 'g'))) || ' %')
   order by char_length(k.keyword) desc limit 1;
  v_by := 'keyword';
  if v_body is null then
    select a.body into v_body from horsegpt_lockbox.page_away a where a.page_id = t.page_id and a.on_now and a.body is not null
       and not exists (select 1 from horsegpt_lockbox.dm_messages d where d.thread_id = new.thread_id
                        and d.card ->> 'kind' = 'auto' and d.card ->> 'by' = 'away' and d.created_at > now() - interval '1 day');
    v_by := 'away';
  end if;
  if v_body is null then return new; end if;
  insert into horsegpt_lockbox.dm_members (thread_id, link_id, role) values (new.thread_id, v_owner_link, 'admin')
  on conflict (thread_id, link_id) do nothing;
  insert into horsegpt_lockbox.dm_messages (thread_id, sender_link, body, attachments, card)
  values (new.thread_id, v_owner_link, v_body, '[]'::jsonb, jsonb_build_object('kind', 'auto', 'by', v_by));
  return new;
end $$;
alter function horsegpt.dm_page_auto_reply() owner to postgres;
revoke all on function horsegpt.dm_page_auto_reply() from public, anon, authenticated;
create trigger dm_page_auto_reply after insert on horsegpt_lockbox.dm_messages
  for each row execute function horsegpt.dm_page_auto_reply();

-- The page assistant's waiting customers (messages job): last word from the customer, older than the wait, no person
-- on the team has answered since, assistant on. Service only.
create function horsegpt.dm_assistant_pending()
  returns table (thread_id uuid, page_id uuid, page_name text, page_kind text, page_about text, page_place text, page_website text,
                 replies jsonb, recent jsonb)
  language sql stable security definer set search_path = ''
as $$
  select t.id, p.id, p.name, p.kind, p.about, concat_ws(', ', p.city, p.state), p.website,
         coalesce((select jsonb_agg(jsonb_build_object('title', r.title, 'body', r.body)) from horsegpt_lockbox.page_saved_replies r where r.page_id = p.id), '[]'::jsonb),
         (select jsonb_agg(x.body order by x.created_at) from (
            select d.body, d.created_at from horsegpt_lockbox.dm_messages d
             where d.thread_id = t.id and d.sender_link = t.customer_link and d.body is not null and d.hidden_at is null
             order by d.created_at desc limit 5) x)
    from horsegpt_lockbox.dm_threads t
    join horsegpt.profiles p on p.id = t.page_id
    join horsegpt_lockbox.page_assistant s on s.page_id = p.id and s.on_now
   where t.kind = 'page_inbox' and horsegpt.dm_switch_on('messages_page_assistant_on') and horsegpt.dm_switch_on('messages_page_tools_on')
     and (select d.sender_link from horsegpt_lockbox.dm_messages d where d.thread_id = t.id and d.hidden_at is null
             and coalesce(d.card ->> 'by', '') <> 'away'
           order by d.created_at desc limit 1) = t.customer_link
     and t.last_message_at < now() - make_interval(secs => horsegpt.setting_int('messages_page_assistant_wait_seconds'))
   limit 50;
$$;
alter function horsegpt.dm_assistant_pending() owner to postgres;
revoke all on function horsegpt.dm_assistant_pending() from public, anon, authenticated;
grant execute on function horsegpt.dm_assistant_pending() to service_role;

create function horsegpt.dm_assistant_post(p_thread uuid, p_body text) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_owner_link uuid; v_id uuid;
begin
  select l.link_id into v_owner_link from horsegpt_lockbox.dm_threads t join horsegpt.profiles p on p.id = t.page_id
    join horsegpt_lockbox.links l on l.user_id = p.owner_id where t.id = p_thread and t.kind = 'page_inbox';
  if v_owner_link is null or nullif(btrim(coalesce(p_body, '')), '') is null then return null; end if;
  insert into horsegpt_lockbox.dm_members (thread_id, link_id, role) values (p_thread, v_owner_link, 'admin')
  on conflict (thread_id, link_id) do nothing;
  insert into horsegpt_lockbox.dm_messages (thread_id, sender_link, body, attachments, card)
  values (p_thread, v_owner_link, left(btrim(p_body), 2000), '[]'::jsonb, jsonb_build_object('kind', 'auto', 'by', 'assistant'))
  returning id into v_id;
  update horsegpt_lockbox.dm_threads set last_message_at = now() where id = p_thread;
  perform horsegpt.notify(horsegpt.user_of_link(t.customer_link), 'messages', 'new_message', 'New message', null,
                          '/messages/' || p_thread, null, 'thread', p_thread)
     from horsegpt_lockbox.dm_threads t where t.id = p_thread;
  return v_id;
end $$;
alter function horsegpt.dm_assistant_post(uuid, text) owner to postgres;
revoke all on function horsegpt.dm_assistant_post(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.dm_assistant_post(uuid, text) to service_role;
