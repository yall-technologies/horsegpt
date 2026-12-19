-- Messages (BarnLine) change file M18: come back (BarnLine spec v2 BL-33, B-071 to B-075; build package W33).
--   1. Streaks, 1:1 and group: a day counts when at least two people in the chat wrote that day (days in the time zone
--      set in Admin). A broken streak can be restored within messages_streak_restore_days (starts 7). Each member can
--      hide streaks (member_chat_prefs.hide_streaks).
--   2. Notes row: a short update atop the inbox ("At the show till Sunday"), lasting messages_note_hours (starts 24).
--      Who sees it is the member's choice (everyone or followers); the starting choice is set in Admin (public).
--   3. Private notes on a person: only I see them.
--   4. Birthday nudges: a member may add their birthday (month and day only) and share it; friends (follow each other)
--      get a nudge that day. Horses I own get one on their foaling date.
--   5. Year recap: counts only (messages sent, voice and call minutes, chats, top chats, top reactions, horses shared
--      most). Never message text; a database test checks it.
-- Undo: undo/UNDO_20261219132000_horsegpt_messages_come_back.sql (removes the trigger, functions, settings and switches;
-- new tables and the new column stay unused).
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

-- 1. Tables.
create table if not exists horsegpt_lockbox.dm_streaks (
  thread_id uuid primary key references horsegpt_lockbox.dm_threads (id) on delete cascade,
  count integer not null default 0 check (count >= 0),
  best integer not null default 0 check (best >= 0),
  last_day date,
  lost_count integer not null default 0 check (lost_count >= 0),
  lost_day date
);
create table if not exists horsegpt_lockbox.dm_streak_days (
  thread_id uuid not null references horsegpt_lockbox.dm_threads (id) on delete cascade,
  day date not null,
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  primary key (thread_id, day, link_id)
);
alter table horsegpt_lockbox.member_chat_prefs add column if not exists hide_streaks boolean;

create table if not exists horsegpt.member_notes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 60),
  audience text not null check (audience in ('public', 'followers')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create table if not exists horsegpt_lockbox.contact_notes (
  owner_link uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  about_user uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  updated_at timestamptz not null default now(),
  primary key (owner_link, about_user)
);
create table if not exists horsegpt_lockbox.member_birthdays (
  link_id uuid primary key references horsegpt_lockbox.links (link_id) on delete cascade,
  month smallint not null check (month between 1 and 12),
  day smallint not null check (day between 1 and 31),
  share boolean not null default true,
  updated_at timestamptz not null default now()
);
create table if not exists horsegpt_lockbox.recap_counts (
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  year integer not null check (year between 2000 and 2200),
  messages_sent integer not null default 0,
  voice_minutes integer not null default 0,
  call_minutes integer not null default 0,
  chats integer not null default 0,
  top_chats jsonb not null default '[]'::jsonb check (jsonb_typeof(top_chats) = 'array' and jsonb_array_length(top_chats) <= 5),
  top_reactions jsonb not null default '[]'::jsonb check (jsonb_typeof(top_reactions) = 'array' and jsonb_array_length(top_reactions) <= 5),
  top_horses jsonb not null default '[]'::jsonb check (jsonb_typeof(top_horses) = 'array' and jsonb_array_length(top_horses) <= 5),
  built_at timestamptz not null default now(),
  primary key (link_id, year)
);
alter table horsegpt_lockbox.dm_streaks enable row level security;
alter table horsegpt_lockbox.dm_streak_days enable row level security;
alter table horsegpt.member_notes enable row level security;
alter table horsegpt_lockbox.contact_notes enable row level security;
alter table horsegpt_lockbox.member_birthdays enable row level security;
alter table horsegpt_lockbox.recap_counts enable row level security;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('messages_streak_restore_days', '7'::jsonb, false, true,
   'How many days after a streak breaks the chat can still restore it.', 'integer', 0, 60, false, 'Streak restore window', 'Messages', 'days'),
  ('messages_note_hours', '24'::jsonb, false, true,
   'How long a member''s note stays at the top of the inbox.', 'integer', 1, 168, false, 'Notes last', 'Messages', 'hours'),
  ('messages_note_audience_default', '"public"'::jsonb, false, true,
   'Who sees a new note unless the member picks: public (every member) or followers.', 'text', null, null, false, 'Notes start visible to', 'Messages', null)
on conflict (key) do nothing;
insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_streaks_on', true, true, 'Messages: off hides streaks (counts keep going).'),
  ('messages_notes_on', true, true, 'Messages: off hides the Notes row and writing notes.'),
  ('messages_contact_notes_on', true, true, 'Messages: off hides private notes on a person (notes are kept).'),
  ('messages_birthdays_on', true, true, 'Messages: off hides birthday nudges for people and horses.'),
  ('messages_recap_on', true, true, 'Messages: off hides the year recap.')
on conflict (key) do nothing;

-- 2. Streaks.
create function horsegpt.dm_today() returns date
  language sql stable security definer set search_path = ''
as $$
  select (now() at time zone coalesce((select s.value #>> '{}' from horsegpt.system_settings s where s.key = 'quota_timezone'), 'UTC'))::date;
$$;
alter function horsegpt.dm_today() owner to postgres;
revoke all on function horsegpt.dm_today() from public, anon;
grant execute on function horsegpt.dm_today() to authenticated, service_role;

create function horsegpt.dm_streak_track() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare v_today date := horsegpt.dm_today(); s record;
begin
  if not exists (select 1 from horsegpt_lockbox.dm_threads t where t.id = new.thread_id and t.kind in ('direct', 'group', 'team')) then
    return null;
  end if;
  insert into horsegpt_lockbox.dm_streak_days (thread_id, day, link_id) values (new.thread_id, v_today, new.sender_link)
  on conflict do nothing;
  if not found or (select count(*) from horsegpt_lockbox.dm_streak_days d where d.thread_id = new.thread_id and d.day = v_today) < 2 then
    return null;
  end if;
  insert into horsegpt_lockbox.dm_streaks (thread_id) values (new.thread_id) on conflict do nothing;
  select * into s from horsegpt_lockbox.dm_streaks x where x.thread_id = new.thread_id for update;
  if s.last_day = v_today then return null; end if;
  if s.last_day = v_today - 1 then
    update horsegpt_lockbox.dm_streaks set count = count + 1, best = greatest(best, count + 1), last_day = v_today where thread_id = new.thread_id;
  else
    update horsegpt_lockbox.dm_streaks
       set lost_count = case when s.count > 0 then s.count else lost_count end,
           lost_day = case when s.count > 0 then s.last_day else lost_day end,
           count = 1, best = greatest(best, 1), last_day = v_today
     where thread_id = new.thread_id;
  end if;
  return null;
end $$;
alter function horsegpt.dm_streak_track() owner to postgres;
revoke all on function horsegpt.dm_streak_track() from public, anon, authenticated;
create trigger dm_streak_track after insert on horsegpt_lockbox.dm_messages
  for each row execute function horsegpt.dm_streak_track();

create function horsegpt.dm_streaks_for(p_ids uuid[])
  returns table (thread_id uuid, count integer, best integer, alive boolean, restorable boolean)
  language sql stable security definer set search_path = ''
as $$
  with w as (select horsegpt.dm_today() today, horsegpt.setting_int('messages_streak_restore_days') days)
  select s.thread_id,
         case when s.last_day >= w.today - 1 then s.count else 0 end, s.best, s.last_day >= w.today - 1,
         (s.last_day < w.today - 1 and s.count > 1 and w.today - s.last_day <= w.days)
           or (s.lost_count > 1 and s.lost_day is not null and w.today - s.lost_day <= w.days)
    from horsegpt_lockbox.dm_streaks s, w
   where s.thread_id = any (p_ids[1:200]) and horsegpt.dm_switch_on('messages_streaks_on')
     and horsegpt.dm_thread_access(s.thread_id)
     and not coalesce((select p.hide_streaks from horsegpt_lockbox.member_chat_prefs p where p.link_id = horsegpt_lockbox.my_link()), false);
$$;
alter function horsegpt.dm_streaks_for(uuid[]) owner to postgres;
revoke all on function horsegpt.dm_streaks_for(uuid[]) from public, anon;
grant execute on function horsegpt.dm_streaks_for(uuid[]) to authenticated, service_role;

create function horsegpt.dm_streak_restore(p_thread uuid) returns integer
  language plpgsql security definer set search_path = ''
as $$
declare v_today date := horsegpt.dm_today(); v_days int := horsegpt.setting_int('messages_streak_restore_days'); s record;
begin
  if not horsegpt.dm_thread_access(p_thread) then raise exception 'HG_NOT_MEMBER' using errcode = '42501'; end if;
  select * into s from horsegpt_lockbox.dm_streaks x where x.thread_id = p_thread for update;
  if s is null then raise exception 'HG_NO_STREAK' using errcode = 'P0002'; end if;
  if s.last_day < v_today - 1 and s.count > 1 and v_today - s.last_day <= v_days then
    update horsegpt_lockbox.dm_streaks set last_day = v_today - 1 where thread_id = p_thread;
    return s.count;
  end if;
  if s.lost_count > 1 and s.lost_day is not null and v_today - s.lost_day <= v_days then
    update horsegpt_lockbox.dm_streaks set count = s.lost_count + s.count, best = greatest(best, s.lost_count + s.count),
           lost_count = 0, lost_day = null where thread_id = p_thread;
    return s.lost_count + s.count;
  end if;
  raise exception 'HG_STREAK_TOO_LATE: this streak can''t be restored any more' using errcode = '22023';
end $$;
alter function horsegpt.dm_streak_restore(uuid) owner to postgres;
revoke all on function horsegpt.dm_streak_restore(uuid) from public, anon;
grant execute on function horsegpt.dm_streak_restore(uuid) to authenticated, service_role;

create function horsegpt.dm_streaks_hide_set(p_hide boolean) returns void
  language sql security definer set search_path = ''
as $$
  insert into horsegpt_lockbox.member_chat_prefs (link_id, hide_streaks) values (horsegpt_lockbox.my_link(), coalesce(p_hide, false))
  on conflict (link_id) do update set hide_streaks = excluded.hide_streaks, updated_at = now();
$$;
alter function horsegpt.dm_streaks_hide_set(boolean) owner to postgres;
revoke all on function horsegpt.dm_streaks_hide_set(boolean) from public, anon;
grant execute on function horsegpt.dm_streaks_hide_set(boolean) to authenticated, service_role;

create function horsegpt.dm_streaks_hidden() returns boolean
  language sql stable security definer set search_path = ''
as $$
  select coalesce((select p.hide_streaks from horsegpt_lockbox.member_chat_prefs p where p.link_id = horsegpt_lockbox.my_link()), false);
$$;
alter function horsegpt.dm_streaks_hidden() owner to postgres;
revoke all on function horsegpt.dm_streaks_hidden() from public, anon;
grant execute on function horsegpt.dm_streaks_hidden() to authenticated, service_role;

-- 3. Notes row.
create function horsegpt.note_visible(p_owner uuid, p_audience text) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null
     and not exists (select 1 from horsegpt.blocks b where (b.blocker = p_owner and b.blocked = auth.uid())
                                                   or (b.blocker = auth.uid() and b.blocked = p_owner))
     and (p_owner = auth.uid() or p_audience = 'public' or horsegpt.follows_member(auth.uid(), p_owner));
$$;
alter function horsegpt.note_visible(uuid, text) owner to postgres;
revoke all on function horsegpt.note_visible(uuid, text) from public, anon;
grant execute on function horsegpt.note_visible(uuid, text) to authenticated, service_role;
create policy member_notes_read on horsegpt.member_notes for select to authenticated
  using (expires_at > now() and horsegpt.note_visible(user_id, audience));
grant select on horsegpt.member_notes to authenticated;

create function horsegpt.dm_note_set(p_body text, p_audience text default null) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_aud text := coalesce(p_audience,
  (select s.value #>> '{}' from horsegpt.system_settings s where s.key = 'messages_note_audience_default'), 'public');
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.dm_switch_on('messages_notes_on') then raise exception 'HG_OFF' using errcode = '42501'; end if;
  if v_aud not in ('public', 'followers') then v_aud := 'public'; end if;
  insert into horsegpt.member_notes (user_id, body, audience, expires_at)
  values (auth.uid(), btrim(p_body), v_aud, now() + make_interval(hours => horsegpt.setting_int('messages_note_hours')))
  on conflict (user_id) do update set body = excluded.body, audience = excluded.audience, created_at = now(), expires_at = excluded.expires_at;
end $$;
alter function horsegpt.dm_note_set(text, text) owner to postgres;
revoke all on function horsegpt.dm_note_set(text, text) from public, anon;
grant execute on function horsegpt.dm_note_set(text, text) to authenticated, service_role;

create function horsegpt.note_clear() returns void
  language sql security definer set search_path = ''
as $$
  update horsegpt.member_notes set expires_at = now() where user_id = auth.uid();
$$;
alter function horsegpt.note_clear() owner to postgres;
revoke all on function horsegpt.note_clear() from public, anon;
grant execute on function horsegpt.note_clear() to authenticated, service_role;

-- The row atop my inbox: my note, then notes of people I follow or chat with one to one, newest first.
create function horsegpt.notes_row()
  returns table (user_id uuid, member_no bigint, name text, body text, audience text, created_at timestamptz, mine boolean)
  language sql stable security definer set search_path = ''
as $$
  select n.user_id, a.member_no, horsegpt.display_name(n.user_id), n.body, n.audience, n.created_at, n.user_id = auth.uid()
    from horsegpt.member_notes n left join horsegpt.accounts a on a.user_id = n.user_id
   where horsegpt.dm_switch_on('messages_notes_on') and n.expires_at > now() and horsegpt.note_visible(n.user_id, n.audience)
     and (n.user_id = auth.uid() or horsegpt.follows_member(auth.uid(), n.user_id)
          or exists (select 1 from horsegpt_lockbox.dm_members me
                       join horsegpt_lockbox.dm_members o on o.thread_id = me.thread_id
                       join horsegpt_lockbox.dm_threads t on t.id = me.thread_id and t.kind = 'direct'
                       join horsegpt_lockbox.links l on l.link_id = o.link_id and l.user_id = n.user_id
                      where me.link_id = horsegpt_lockbox.my_link()))
   order by n.user_id = auth.uid() desc, n.created_at desc
   limit 50;
$$;
alter function horsegpt.notes_row() owner to postgres;
revoke all on function horsegpt.notes_row() from public, anon;
grant execute on function horsegpt.notes_row() to authenticated, service_role;

-- 4. Private notes on a person (mine only).
create function horsegpt.contact_note_get(p_user uuid) returns text
  language sql stable security definer set search_path = ''
as $$
  select c.body from horsegpt_lockbox.contact_notes c
   where c.owner_link = horsegpt_lockbox.my_link() and c.about_user = p_user and horsegpt.dm_switch_on('messages_contact_notes_on');
$$;
alter function horsegpt.contact_note_get(uuid) owner to postgres;
revoke all on function horsegpt.contact_note_get(uuid) from public, anon;
grant execute on function horsegpt.contact_note_get(uuid) to authenticated, service_role;

create function horsegpt.contact_note_set(p_user uuid, p_body text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link();
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if nullif(btrim(coalesce(p_body, '')), '') is null then
    delete from horsegpt_lockbox.contact_notes where owner_link = v_me and about_user = p_user;
    return;
  end if;
  insert into horsegpt_lockbox.contact_notes (owner_link, about_user, body) values (v_me, p_user, btrim(p_body))
  on conflict (owner_link, about_user) do update set body = excluded.body, updated_at = now();
end $$;
alter function horsegpt.contact_note_set(uuid, text) owner to postgres;
revoke all on function horsegpt.contact_note_set(uuid, text) from public, anon;
grant execute on function horsegpt.contact_note_set(uuid, text) to authenticated, service_role;

-- 5. Birthdays (month and day only; the member adds and shares their own) and horse foaling days.
create function horsegpt.birthday_set(p_month integer, p_day integer, p_share boolean default true) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link();
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_month is null then delete from horsegpt_lockbox.member_birthdays where link_id = v_me; return; end if;
  if not (p_month between 1 and 12 and p_day between 1 and 31)
     or (p_month in (4, 6, 9, 11) and p_day > 30) or (p_month = 2 and p_day > 29) then
    raise exception 'HG_BAD_DATE: pick a real day' using errcode = '22023';
  end if;
  insert into horsegpt_lockbox.member_birthdays (link_id, month, day, share) values (v_me, p_month, p_day, coalesce(p_share, true))
  on conflict (link_id) do update set month = excluded.month, day = excluded.day, share = excluded.share, updated_at = now();
end $$;
alter function horsegpt.birthday_set(integer, integer, boolean) owner to postgres;
revoke all on function horsegpt.birthday_set(integer, integer, boolean) from public, anon;
grant execute on function horsegpt.birthday_set(integer, integer, boolean) to authenticated, service_role;

create function horsegpt.birthday_mine() returns table (month smallint, day smallint, share boolean)
  language sql stable security definer set search_path = ''
as $$
  select b.month, b.day, b.share from horsegpt_lockbox.member_birthdays b where b.link_id = horsegpt_lockbox.my_link();
$$;
alter function horsegpt.birthday_mine() owner to postgres;
revoke all on function horsegpt.birthday_mine() from public, anon;
grant execute on function horsegpt.birthday_mine() to authenticated, service_role;

-- Today's nudges: friends (we follow each other, and may message) who share a birthday today, and my horses foaled today.
create function horsegpt.birthday_nudges()
  returns table (kind text, id uuid, name text, member_no bigint, years integer)
  language sql stable security definer set search_path = ''
as $$
  with d as (select horsegpt.dm_today() today)
  select 'member', l.user_id, horsegpt.display_name(l.user_id), a.member_no, null::int
    from horsegpt_lockbox.member_birthdays b join horsegpt_lockbox.links l on l.link_id = b.link_id
    left join horsegpt.accounts a on a.user_id = l.user_id, d
   where horsegpt.dm_switch_on('messages_birthdays_on') and b.share
     and b.month = extract(month from d.today) and b.day = extract(day from d.today)
     and l.user_id <> auth.uid()
     and horsegpt.follows_member(auth.uid(), l.user_id) and horsegpt.follows_member(l.user_id, auth.uid())
     and horsegpt.dm_can_message_between(auth.uid(), l.user_id) = 'ok'
  union all
  select 'horse', x.id, coalesce(x.barn_name, x.name), null::bigint, (extract(year from d.today) - extract(year from x.foaled_on))::int
    from horsegpt.animals x, d
   where horsegpt.dm_switch_on('messages_birthdays_on') and x.owner_id = auth.uid() and x.foaled_on is not null
     and extract(month from x.foaled_on) = extract(month from d.today) and extract(day from x.foaled_on) = extract(day from d.today)
     and x.foaled_on < d.today;
$$;
alter function horsegpt.birthday_nudges() owner to postgres;
revoke all on function horsegpt.birthday_nudges() from public, anon;
grant execute on function horsegpt.birthday_nudges() to authenticated, service_role;

-- 6. Year recap (counts only).
create function horsegpt.dm_recap_build(p_year integer) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_from timestamptz; v_to timestamptz;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.dm_switch_on('messages_recap_on') then raise exception 'HG_OFF' using errcode = '42501'; end if;
  if p_year not between 2000 and extract(year from now())::int then raise exception 'HG_BAD_YEAR' using errcode = '22023'; end if;
  v_from := make_timestamptz(p_year, 1, 1, 0, 0, 0, 'UTC'); v_to := make_timestamptz(p_year + 1, 1, 1, 0, 0, 0, 'UTC');
  insert into horsegpt_lockbox.recap_counts (link_id, year, messages_sent, voice_minutes, call_minutes, chats, top_chats, top_reactions, top_horses)
  select v_me, p_year,
    (select count(*) from horsegpt_lockbox.dm_messages d where d.sender_link = v_me and d.created_at >= v_from and d.created_at < v_to),
    (select coalesce(sum((a ->> 'seconds')::numeric), 0)::int / 60 from horsegpt_lockbox.dm_messages d, jsonb_array_elements(d.attachments) a
      where d.sender_link = v_me and d.created_at >= v_from and d.created_at < v_to and a ->> 'kind' = 'voice' and (a ->> 'seconds') ~ '^[0-9]+(\.[0-9]+)?$'),
    (select coalesce(sum(extract(epoch from (coalesce(p.left_at, p.joined_at) - p.joined_at))), 0)::int / 60
       from horsegpt_lockbox.call_participants p where p.link_id = v_me and p.joined_at >= v_from and p.joined_at < v_to),
    (select count(distinct d.thread_id) from horsegpt_lockbox.dm_messages d where d.sender_link = v_me and d.created_at >= v_from and d.created_at < v_to),
    coalesce((select jsonb_agg(jsonb_build_object('thread_id', x.thread_id, 'count', x.n) order by x.n desc)
       from (select d.thread_id, count(*) n from horsegpt_lockbox.dm_messages d
              where d.sender_link = v_me and d.created_at >= v_from and d.created_at < v_to
              group by d.thread_id order by n desc limit 5) x), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('emoji', x.emoji, 'count', x.n) order by x.n desc)
       from (select r.emoji, count(*) n from horsegpt_lockbox.dm_reactions r
              where r.link_id = v_me and r.created_at >= v_from and r.created_at < v_to
              group by r.emoji order by n desc limit 5) x), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('animal_id', x.aid, 'count', x.n) order by x.n desc)
       from (select (d.card ->> 'id')::uuid aid, count(*) n from horsegpt_lockbox.dm_messages d
              where d.sender_link = v_me and d.created_at >= v_from and d.created_at < v_to
                and d.card ->> 'kind' = 'animal' and (d.card ->> 'id') ~ '^[0-9a-f-]{36}$'
              group by 1 order by n desc limit 5) x), '[]'::jsonb)
  on conflict (link_id, year) do update set messages_sent = excluded.messages_sent, voice_minutes = excluded.voice_minutes,
    call_minutes = excluded.call_minutes, chats = excluded.chats, top_chats = excluded.top_chats,
    top_reactions = excluded.top_reactions, top_horses = excluded.top_horses, built_at = now();
end $$;
alter function horsegpt.dm_recap_build(integer) owner to postgres;
revoke all on function horsegpt.dm_recap_build(integer) from public, anon;
grant execute on function horsegpt.dm_recap_build(integer) to authenticated, service_role;

-- My recap with names filled in at read time (chat names and horse names, never message text).
create function horsegpt.dm_recap_get(p_year integer) returns jsonb
  language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('year', r.year, 'messages_sent', r.messages_sent, 'voice_minutes', r.voice_minutes,
    'call_minutes', r.call_minutes, 'chats', r.chats, 'top_reactions', r.top_reactions, 'built_at', r.built_at,
    'top_chats', coalesce((select jsonb_agg(jsonb_build_object('thread_id', c ->> 'thread_id', 'count', (c ->> 'count')::int,
        'name', (select i.title from horsegpt.dm_inbox_view('all', null, null) i where i.thread_id = (c ->> 'thread_id')::uuid limit 1)))
      from jsonb_array_elements(r.top_chats) c), '[]'::jsonb),
    'top_horses', coalesce((select jsonb_agg(jsonb_build_object('animal_id', h ->> 'animal_id', 'count', (h ->> 'count')::int,
        'name', (select coalesce(x.barn_name, x.name) from horsegpt.animals x where x.id = (h ->> 'animal_id')::uuid)))
      from jsonb_array_elements(r.top_horses) h), '[]'::jsonb))
    from horsegpt_lockbox.recap_counts r
   where r.link_id = horsegpt_lockbox.my_link() and r.year = p_year and horsegpt.dm_switch_on('messages_recap_on');
$$;
alter function horsegpt.dm_recap_get(integer) owner to postgres;
revoke all on function horsegpt.dm_recap_get(integer) from public, anon;
grant execute on function horsegpt.dm_recap_get(integer) to authenticated, service_role;
