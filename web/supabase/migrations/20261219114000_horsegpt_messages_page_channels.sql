-- Messages (BarnLine) change file M5: page channels, page inbox and text opt-ins (BarnLine spec v2, screens M08 to M10,
-- DB change M5; build package W10).
--   1. dm_threads.customer_link (who started a page inbox conversation); one channel per page; one inbox conversation
--      per page and customer.
--   2. horsegpt_lockbox.text_optins (a follower says yes or stop to texts from one page; consent wording version kept)
--      and horsegpt_lockbox.page_updates (each update: in-app and text reach counts). No member access to either.
--   3. Settings rows: messages_text_consent_version, messages_text_consent_text, messages_text_sender (empty: no text
--      sender is set, so pages text "from my phone" only).
--   4. dm_thread_access also covers page_channel (the page team writes; followers read) and page_inbox (the customer
--      and the page team). A guard refuses channel posts from anyone but the team, and applies the minor rule to the
--      page inbox (it is a private conversation): a minor's inbox conversation needs the page owner to be the minor's
--      linked parent. Channel updates are like posts, so minors who follow a page read them.
--   5. Functions: dm_page_open, dm_page_inbox_open, page_inbox, page_channel_counts, page_update_send,
--      text_optin_set, text_optin_state, text_list (page owner only; leaves out opted-out members, do-not-contact
--      members, under-13 accounts and unconfirmed phones; every read logged). dm_inbox_ex and dm_thread_info name
--      page conversations by the page (or by the customer, for the team).
-- Undo: undo/UNDO_20261219114000_horsegpt_messages_page_channels.sql. Tables and the column stay (unused).
-- Built-in check: dm thread and message counts are the same before and after.
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

create temp table _m5_before as
select (select count(*) from horsegpt_lockbox.dm_threads) threads,
       (select count(*) from horsegpt_lockbox.dm_messages) messages;

-- 1. Who started a page inbox conversation.
alter table horsegpt_lockbox.dm_threads
  add column if not exists customer_link uuid references horsegpt_lockbox.links (link_id) on delete cascade;
alter table horsegpt_lockbox.dm_threads
  add constraint dm_threads_customer_check check ((kind = 'page_inbox') = (customer_link is not null));
create unique index if not exists dm_threads_one_page_channel on horsegpt_lockbox.dm_threads (page_id) where kind = 'page_channel';
create unique index if not exists dm_threads_one_page_inbox on horsegpt_lockbox.dm_threads (page_id, customer_link)
  where kind = 'page_inbox';

-- 2. Text opt-ins and update reach.
create table if not exists horsegpt_lockbox.text_optins (
  page_id uuid not null references horsegpt.profiles (id) on delete cascade,
  follower_link uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  opted_in_at timestamptz not null default now(),
  consent_text_version text not null check (char_length(consent_text_version) between 1 and 40),
  opted_out_at timestamptz,
  primary key (page_id, follower_link)
);
alter table horsegpt_lockbox.text_optins owner to postgres;
alter table horsegpt_lockbox.text_optins enable row level security;
alter table horsegpt_lockbox.text_optins force row level security;
revoke all on horsegpt_lockbox.text_optins from public, anon, authenticated;
grant all on horsegpt_lockbox.text_optins to service_role;

create table if not exists horsegpt_lockbox.page_updates (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references horsegpt.profiles (id) on delete cascade,
  sent_by uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  message_id uuid not null,
  in_app_count integer not null check (in_app_count >= 0),
  text_count integer not null check (text_count >= 0),
  sent_at timestamptz not null default now()
);
create index if not exists page_updates_page_idx on horsegpt_lockbox.page_updates (page_id, sent_at desc);
alter table horsegpt_lockbox.page_updates owner to postgres;
alter table horsegpt_lockbox.page_updates enable row level security;
alter table horsegpt_lockbox.page_updates force row level security;
revoke all on horsegpt_lockbox.page_updates from public, anon, authenticated;
grant all on horsegpt_lockbox.page_updates to service_role;

-- 3. Settings (edited in Admin Studio). The consent wording is on the Attorney list (TCPA) until cited.
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, max_length, nullable, label, category, unit) values
  ('messages_text_consent_version', '"2026-12-19"'::jsonb, false, true,
   'Version of the words a follower agrees to when they ask a page to text them. Change it when the words change.',
   'text', 40, false, 'Text consent version', 'Messages', null),
  ('messages_text_consent_text', '"Text me updates from this page at my verified phone number. Message and data rates may apply. I can tap Stop texts here, or reply STOP, at any time."'::jsonb,
   false, true, 'The words a follower agrees to before a page can text them.', 'text', 400, false, 'Text consent words', 'Messages', null),
  ('messages_text_sender', 'null'::jsonb, false, true,
   'HorseGPT''s text sender for page updates. Empty: no sender is set, so pages text from their own phone only.',
   'text', 80, true, 'Text sender', 'Messages', null)
on conflict (key) do nothing;

-- 4. Who may use a thread (replaces the M3 body: adds the page kinds).
CREATE OR REPLACE FUNCTION horsegpt.dm_thread_access(p_thread uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  select coalesce((
    select case t.kind
      when 'direct' then exists (select 1 from horsegpt_lockbox.dm_members m
                                 where m.thread_id = t.id and m.link_id = horsegpt_lockbox.my_link())
      when 'group' then horsegpt.in_group(t.group_id)
      when 'team' then horsegpt.is_team_member(t.team_id)
      when 'page_channel' then horsegpt.is_team_member(t.page_id)
        or (horsegpt.is_member()
            and exists (select 1 from horsegpt.follows f where f.follower = (select auth.uid())
                        and f.target_kind = 'profile' and f.target_id = t.page_id)
            and not horsegpt.blocked_either((select p.owner_id from horsegpt.profiles p where p.id = t.page_id)))
      when 'page_inbox' then t.customer_link = horsegpt_lockbox.my_link() or horsegpt.is_team_member(t.page_id)
      else false end
    from horsegpt_lockbox.dm_threads t where t.id = p_thread), false);
$$;

-- The minor rule for a page inbox conversation: it is private, so a minor customer needs the page owner to be their
-- linked parent. Returns 'ok' or 'youth_rule'.
create function horsegpt.dm_page_inbox_rule(p_page uuid, p_customer uuid) returns text
  language sql stable security definer set search_path = ''
as $$
  select case
    when horsegpt.dm_is_minor(p_customer)
         and not horsegpt.dm_is_linked_parent((select p.owner_id from horsegpt.profiles p where p.id = p_page), p_customer)
      then 'youth_rule'
    when horsegpt.dm_is_minor((select p.owner_id from horsegpt.profiles p where p.id = p_page))
         and not horsegpt.dm_is_linked_parent(p_customer, (select p.owner_id from horsegpt.profiles p where p.id = p_page))
      then 'youth_rule'
    else 'ok' end;
$$;
alter function horsegpt.dm_page_inbox_rule(uuid, uuid) owner to postgres;
revoke all on function horsegpt.dm_page_inbox_rule(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.dm_page_inbox_rule(uuid, uuid) to service_role;

create function horsegpt.guard_dm_page_threads() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare t record; v_why text;
begin
  select th.kind, th.page_id, th.customer_link into t from horsegpt_lockbox.dm_threads th where th.id = new.thread_id;
  if t.kind = 'page_channel' and not horsegpt.is_team_member(t.page_id) then
    raise exception 'HG_NOT_TEAM: only the page team posts updates; reply to the page instead' using errcode = '42501';
  end if;
  if t.kind = 'page_inbox' then
    v_why := horsegpt.dm_page_inbox_rule(t.page_id, horsegpt.user_of_link(t.customer_link));
    if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  end if;
  return new;
end $$;
alter function horsegpt.guard_dm_page_threads() owner to postgres;
revoke all on function horsegpt.guard_dm_page_threads() from public, anon, authenticated;
create trigger guard_dm_page_threads before insert on horsegpt_lockbox.dm_messages
  for each row execute function horsegpt.guard_dm_page_threads();

-- A customer's message reaches the page owner even before anyone on the team has answered.
create function horsegpt.dm_page_inbox_notify() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare t record; v_owner uuid;
begin
  select th.kind, th.page_id, th.customer_link into t from horsegpt_lockbox.dm_threads th where th.id = new.thread_id;
  if t.kind <> 'page_inbox' or new.sender_link <> t.customer_link then return new; end if;
  select p.owner_id into v_owner from horsegpt.profiles p where p.id = t.page_id;
  if not exists (select 1 from horsegpt_lockbox.dm_members m join horsegpt_lockbox.links l on l.link_id = m.link_id
                 where m.thread_id = new.thread_id and l.user_id = v_owner) then
    perform horsegpt.notify(v_owner, 'messages', 'page_inbox', 'New message to your page', null,
                            '/messages/' || new.thread_id, horsegpt.user_of_link(new.sender_link), 'thread', new.thread_id);
  end if;
  return new;
end $$;
alter function horsegpt.dm_page_inbox_notify() owner to postgres;
revoke all on function horsegpt.dm_page_inbox_notify() from public, anon, authenticated;
create trigger dm_page_inbox_notify after insert on horsegpt_lockbox.dm_messages
  for each row execute function horsegpt.dm_page_inbox_notify();

-- 5. Opening a page's channel (team or follower) and a customer's inbox conversation with a page.
create function horsegpt.dm_page_open(p_page uuid) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_t uuid;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.profiles p where p.id = p_page) then
    raise exception 'HG_NOT_FOUND: page not found' using errcode = '22023';
  end if;
  insert into horsegpt_lockbox.dm_threads (kind, page_id) values ('page_channel', p_page)
  on conflict (page_id) where kind = 'page_channel' do nothing;
  select t.id into v_t from horsegpt_lockbox.dm_threads t where t.kind = 'page_channel' and t.page_id = p_page;
  if not horsegpt.dm_thread_access(v_t) then
    raise exception 'HG_NOT_FOLLOWING: follow the page to read its updates' using errcode = '42501';
  end if;
  insert into horsegpt_lockbox.dm_members (thread_id, link_id, role)
  values (v_t, v_me, case when horsegpt.is_team_admin(p_page) then 'admin' else 'member' end)
  on conflict (thread_id, link_id) do nothing;
  return v_t;
end $$;
alter function horsegpt.dm_page_open(uuid) owner to postgres;
revoke all on function horsegpt.dm_page_open(uuid) from public, anon;
grant execute on function horsegpt.dm_page_open(uuid) to authenticated, service_role;

create function horsegpt.dm_page_inbox_open(p_page uuid) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_uid uuid := (select auth.uid()); v_owner uuid; v_t uuid; v_why text;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select p.owner_id into v_owner from horsegpt.profiles p where p.id = p_page;
  if v_owner is null then raise exception 'HG_NOT_FOUND: page not found' using errcode = '22023'; end if;
  if horsegpt.is_team_member(p_page) then raise exception 'HG_SELF: this is your own page' using errcode = '22023'; end if;
  if horsegpt.blocked_either(v_owner) then raise exception 'HG_DM_NOT_ALLOWED: unavailable' using errcode = '42501'; end if;
  v_why := horsegpt.dm_page_inbox_rule(p_page, v_uid);
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  insert into horsegpt_lockbox.dm_threads (kind, page_id, customer_link) values ('page_inbox', p_page, v_me)
  on conflict (page_id, customer_link) where kind = 'page_inbox' do nothing;
  select t.id into v_t from horsegpt_lockbox.dm_threads t
   where t.kind = 'page_inbox' and t.page_id = p_page and t.customer_link = v_me;
  insert into horsegpt_lockbox.dm_members (thread_id, link_id) values (v_t, v_me)
  on conflict (thread_id, link_id) do nothing;
  return v_t;
end $$;
alter function horsegpt.dm_page_inbox_open(uuid) owner to postgres;
revoke all on function horsegpt.dm_page_inbox_open(uuid) from public, anon;
grant execute on function horsegpt.dm_page_inbox_open(uuid) to authenticated, service_role;

-- The page team's shared customer inbox.
create function horsegpt.page_inbox(p_page uuid)
  returns table (thread_id uuid, customer_id uuid, customer_name text, last_message_at timestamptz, preview text, unread integer)
  language sql stable security definer set search_path = ''
as $$
  select t.id, horsegpt.user_of_link(t.customer_link), horsegpt.display_name(horsegpt.user_of_link(t.customer_link)),
         t.last_message_at,
         (select left(coalesce(d.body, '[attachment]'), 120) from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and d.hidden_at is null order by d.created_at desc limit 1),
         (select count(*)::int from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and d.sender_link = t.customer_link and d.hidden_at is null
            and d.created_at > coalesce((select me.last_read_at from horsegpt_lockbox.dm_members me
                                         where me.thread_id = t.id and me.link_id = horsegpt_lockbox.my_link()),
                                        '-infinity'::timestamptz))
  from horsegpt_lockbox.dm_threads t
  where t.kind = 'page_inbox' and t.page_id = p_page and horsegpt.is_team_member(p_page)
    and not horsegpt.blocked_by_me(horsegpt.user_of_link(t.customer_link))
  order by t.last_message_at desc limit 200;
$$;
alter function horsegpt.page_inbox(uuid) owner to postgres;
revoke all on function horsegpt.page_inbox(uuid) from public, anon;
grant execute on function horsegpt.page_inbox(uuid) to authenticated, service_role;

-- Followers who can be texted: opted in for this page, not stopped, not do-not-contact, 13 or older, confirmed phone.
create function horsegpt.page_text_recipients(p_page uuid) returns table (user_id uuid, name text, phone text)
  language plpgsql stable security definer set search_path = ''
as $$
begin
  return query
  select a.user_id, horsegpt.display_name(a.user_id), u.phone::text
  from horsegpt_lockbox.text_optins o
  join horsegpt_lockbox.links l on l.link_id = o.follower_link
  join horsegpt.accounts a on a.user_id = l.user_id and a.status = 'active'
  join auth.users u on u.id = a.user_id
  where o.page_id = p_page and o.opted_out_at is null
    and coalesce(a.age_group, '') <> 'under_13'
    and u.phone_confirmed_at is not null and u.phone is not null
    and exists (select 1 from horsegpt.follows f where f.follower = a.user_id and f.target_kind = 'profile' and f.target_id = p_page)
    and not exists (select 1 from horsegpt.contact_optouts c where c.user_id = a.user_id and c.all_businesses);
end $$;
alter function horsegpt.page_text_recipients(uuid) owner to postgres;
revoke all on function horsegpt.page_text_recipients(uuid) from public, anon, authenticated;
grant execute on function horsegpt.page_text_recipients(uuid) to service_role;

create function horsegpt.page_channel_counts(p_page uuid) returns table (followers integer, text_optins integer)
  language plpgsql stable security definer set search_path = ''
as $$
begin
  if not horsegpt.is_team_member(p_page) then raise exception 'HG_NOT_TEAM: only the page team' using errcode = '42501'; end if;
  return query
  select (select count(*)::int from horsegpt.follows f where f.target_kind = 'profile' and f.target_id = p_page),
         (select count(*)::int from horsegpt.page_text_recipients(p_page));
end $$;
alter function horsegpt.page_channel_counts(uuid) owner to postgres;
revoke all on function horsegpt.page_channel_counts(uuid) from public, anon;
grant execute on function horsegpt.page_channel_counts(uuid) to authenticated, service_role;

-- One update to every follower in the app, and the count that can be texted (texts go out from the owner's phone, or
-- through the text sender once one is set).
create function horsegpt.page_update_send(p_page uuid, p_body text, p_text boolean default false, p_client_id uuid default null)
  returns table (update_id uuid, message_id uuid, in_app_count integer, text_count integer)
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_uid uuid := (select auth.uid()); v_t uuid; v_msg uuid; v_n int := 0;
        v_texts int := 0; v_upd uuid; v_name text; r record;
begin
  if not horsegpt.is_team_member(p_page) then raise exception 'HG_NOT_TEAM: only the page team' using errcode = '42501'; end if;
  v_t := horsegpt.dm_page_open(p_page);
  if p_client_id is not null and exists (select 1 from horsegpt_lockbox.dm_messages d
                                         where d.sender_link = v_me and d.client_id = p_client_id) then
    select u.id, u.message_id, u.in_app_count, u.text_count into update_id, message_id, in_app_count, text_count
      from horsegpt_lockbox.page_updates u join horsegpt_lockbox.dm_messages d on d.id = u.message_id
     where d.sender_link = v_me and d.client_id = p_client_id;
    return next; return;
  end if;
  v_msg := horsegpt.dm_send_ex(v_t, p_body, '[]'::jsonb, null, p_client_id);
  select p.name into v_name from horsegpt.profiles p where p.id = p_page;
  for r in select f.follower from horsegpt.follows f
           where f.target_kind = 'profile' and f.target_id = p_page and horsegpt.account_active(f.follower) loop
    if not horsegpt.blocked_either(r.follower) then
      v_n := v_n + 1;
      if not exists (select 1 from horsegpt_lockbox.dm_members m join horsegpt_lockbox.links l on l.link_id = m.link_id
                     where m.thread_id = v_t and l.user_id = r.follower) then
        perform horsegpt.notify(r.follower, 'messages', 'page_update', 'New update from ' || coalesce(v_name, 'a page'),
                                null, '/messages/' || v_t, v_uid, 'thread', v_t);
      end if;
    end if;
  end loop;
  if coalesce(p_text, false) then select count(*)::int into v_texts from horsegpt.page_text_recipients(p_page); end if;
  insert into horsegpt_lockbox.page_updates (page_id, sent_by, message_id, in_app_count, text_count)
  values (p_page, v_me, v_msg, v_n, v_texts) returning id into v_upd;
  update_id := v_upd; message_id := v_msg; in_app_count := v_n; text_count := v_texts;
  return next;
end $$;
alter function horsegpt.page_update_send(uuid, text, boolean, uuid) owner to postgres;
revoke all on function horsegpt.page_update_send(uuid, text, boolean, uuid) from public, anon;
grant execute on function horsegpt.page_update_send(uuid, text, boolean, uuid) to authenticated, service_role;

-- Reach of each update, for the page team's Channel tab.
create function horsegpt.page_update_reach(p_page uuid)
  returns table (message_id uuid, in_app_count integer, text_count integer, sent_at timestamptz)
  language sql stable security definer set search_path = ''
as $$
  select u.message_id, u.in_app_count, u.text_count, u.sent_at from horsegpt_lockbox.page_updates u
  where u.page_id = p_page and horsegpt.is_team_member(p_page)
  order by u.sent_at desc limit 200;
$$;
alter function horsegpt.page_update_reach(uuid) owner to postgres;
revoke all on function horsegpt.page_update_reach(uuid) from public, anon;
grant execute on function horsegpt.page_update_reach(uuid) to authenticated, service_role;

-- A follower's yes or stop to texts from one page (logged; the consent wording version is kept with the yes).
create function horsegpt.text_optin_set(p_page uuid, p_on boolean) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_ver text;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_on then
    if not exists (select 1 from horsegpt.follows f where f.follower = (select auth.uid())
                   and f.target_kind = 'profile' and f.target_id = p_page) then
      raise exception 'HG_NOT_FOLLOWING: follow the page first' using errcode = '42501';
    end if;
    select s.value #>> '{}' into v_ver from horsegpt.system_settings s where s.key = 'messages_text_consent_version';
    insert into horsegpt_lockbox.text_optins (page_id, follower_link, consent_text_version)
    values (p_page, v_me, coalesce(v_ver, 'unknown'))
    on conflict (page_id, follower_link) do update
      set opted_in_at = now(), consent_text_version = excluded.consent_text_version, opted_out_at = null;
  else
    update horsegpt_lockbox.text_optins set opted_out_at = now()
     where page_id = p_page and follower_link = v_me and opted_out_at is null;
  end if;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, after)
  values ((select auth.uid()), 'messages.text_optin', 'profile', p_page::text, jsonb_build_object('on', coalesce(p_on, false)));
end $$;
alter function horsegpt.text_optin_set(uuid, boolean) owner to postgres;
revoke all on function horsegpt.text_optin_set(uuid, boolean) from public, anon;
grant execute on function horsegpt.text_optin_set(uuid, boolean) to authenticated, service_role;

create function horsegpt.text_optin_state(p_page uuid) returns table (texts_on boolean, consent_text text)
  language sql stable security definer set search_path = ''
as $$
  select coalesce((select o.opted_out_at is null from horsegpt_lockbox.text_optins o
                   where o.page_id = p_page and o.follower_link = horsegpt_lockbox.my_link()), false),
         (select s.value #>> '{}' from horsegpt.system_settings s where s.key = 'messages_text_consent_text')
  where horsegpt.is_member();
$$;
alter function horsegpt.text_optin_state(uuid) owner to postgres;
revoke all on function horsegpt.text_optin_state(uuid) from public, anon;
grant execute on function horsegpt.text_optin_state(uuid) to authenticated, service_role;

-- The page owner's list for "Text from my phone". Owner only; every read is logged (who, which page, how many).
create function horsegpt.text_list(p_page uuid) returns table (name text, phone text)
  language plpgsql security definer set search_path = ''
as $$
declare v_n int;
begin
  if not exists (select 1 from horsegpt.profiles p where p.id = p_page and p.owner_id = (select auth.uid()))
     or not horsegpt.is_member() then
    raise exception 'HG_NOT_OWNER: only the page owner can see the text list' using errcode = '42501';
  end if;
  select count(*)::int into v_n from horsegpt.page_text_recipients(p_page);
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, after)
  values ((select auth.uid()), 'messages.text_list', 'profile', p_page::text, jsonb_build_object('count', v_n));
  return query select x.name, x.phone from horsegpt.page_text_recipients(p_page) x order by x.name;
end $$;
alter function horsegpt.text_list(uuid) owner to postgres;
revoke all on function horsegpt.text_list(uuid) from public, anon;
grant execute on function horsegpt.text_list(uuid) to authenticated, service_role;

-- 6. Inbox and header name page conversations by the page (or, for the team, by the customer).
CREATE OR REPLACE FUNCTION horsegpt.dm_inbox_ex(p_box text default 'chats')
  returns table (thread_id uuid, kind text, title text, other_user uuid, other_name text, group_id uuid, team_id uuid,
                 page_id uuid, last_message_at timestamptz, preview text, unread integer, last_from_me boolean,
                 other_read_at timestamptz, state text, muted boolean, pinned boolean, archived boolean)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  select t.id, t.kind,
         case t.kind when 'group' then (select g.name from horsegpt.groups g where g.id = t.group_id)
                     when 'team' then (select p.name from horsegpt.profiles p where p.id = t.team_id)
                     when 'page_channel' then (select p.name from horsegpt.profiles p where p.id = t.page_id)
                     when 'page_inbox' then case when t.customer_link = me.link_id
                                                 then (select p.name from horsegpt.profiles p where p.id = t.page_id)
                                                 else horsegpt.display_name(horsegpt.user_of_link(t.customer_link)) end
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

CREATE OR REPLACE FUNCTION horsegpt.dm_thread_info(p_thread uuid)
  returns table (thread_id uuid, kind text, title text, group_id uuid, team_id uuid, page_id uuid, member_count integer,
                 muted boolean, pinned boolean, archived boolean)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  select t.id, t.kind,
         case t.kind when 'group' then (select g.name from horsegpt.groups g where g.id = t.group_id)
                     when 'team' then (select p.name from horsegpt.profiles p where p.id = t.team_id)
                     when 'page_channel' then (select p.name from horsegpt.profiles p where p.id = t.page_id)
                     when 'page_inbox' then case when t.customer_link = horsegpt_lockbox.my_link()
                                                 then (select p.name from horsegpt.profiles p where p.id = t.page_id)
                                                 else horsegpt.display_name(horsegpt.user_of_link(t.customer_link)) end
                     else t.title end,
         t.group_id, t.team_id, t.page_id,
         case t.kind when 'group' then (select count(*)::int from horsegpt.group_members gm
                                        where gm.group_id = t.group_id and gm.status = 'active')
                     when 'team' then (select count(*)::int + 1 from horsegpt.org_members om
                                       where om.profile_id = t.team_id and om.status = 'active')
                     when 'page_channel' then (select count(*)::int from horsegpt.follows f
                                               where f.target_kind = 'profile' and f.target_id = t.page_id)
                     else (select count(*)::int from horsegpt_lockbox.dm_members m where m.thread_id = t.id) end,
         coalesce(me.muted_until > now(), false), coalesce(me.pinned, false), coalesce(me.archived, false)
  from horsegpt_lockbox.dm_threads t
  left join horsegpt_lockbox.dm_members me on me.thread_id = t.id and me.link_id = horsegpt_lockbox.my_link()
  where t.id = p_thread and horsegpt.dm_thread_access(t.id);
$$;

do $$
declare b record;
begin
  select * into b from _m5_before;
  if b.threads <> (select count(*) from horsegpt_lockbox.dm_threads)
     or b.messages <> (select count(*) from horsegpt_lockbox.dm_messages) then
    raise exception 'M5 check failed: message counts changed';
  end if;
end $$;
