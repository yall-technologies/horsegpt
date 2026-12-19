-- Corral W41 (Phase 3 Track A), S25: live at full level.
--   live_cohosts (host invites a co-host or guest, they say yes or no), live_schedule (upcoming lives with how many
--   asked to be reminded), live_reminders (Remind me), live_questions (Q and A queue; hosts and moderators answer,
--   pin or hide), live_moderators (chosen by the host), live_clips (replay highlights; streams.replay_url keeps the
--   replay), audio_rooms + audio_room_people (hosts, speakers, listeners, raised hands; the audio provider row stays
--   empty until it is switched on), watch_parties + watch_party_comments (watch a live or a video together with shared
--   comments). No follower minimum to go live: social_live_min_followers starts at 0 (off). Admin switches for
--   co-hosts, audio rooms and watch parties.
-- Additive only. Undo: supabase/undo/UNDO_20261219112500_*.sql.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_live_min_followers', '0'::jsonb, false, false, 'Followers needed to go live. 0 means anyone can go live.', 'integer', 0, 100000, 'Live: follower minimum', 'Social', 'followers')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('social_live_cohosts', true, false, 'Co-hosts and guests on lives. Off: invites hidden and refused.'),
  ('social_audio_rooms', true, false, 'Audio rooms. Off: rooms hidden and new rooms refused.'),
  ('social_watch_party', true, false, 'Watch together. Off: watch parties hidden and new ones refused.')
on conflict (key) do nothing;

alter table horsegpt.streams add column replay_url text check (replay_url is null or (char_length(replay_url) <= 2048 and replay_url ~ '^https://[^ ]+$'));
grant update (replay_url) on horsegpt.streams to authenticated;

create function horsegpt.stream_visible(p_stream uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.streams s where s.id = p_stream and horsegpt.social_item_visible(s.owner_id, s.audience));
$$;
alter function horsegpt.stream_visible(uuid) owner to postgres;
grant execute on function horsegpt.stream_visible(uuid) to authenticated;

create table horsegpt.live_cohosts (
  stream_id uuid not null references horsegpt.streams (id) on delete cascade,
  member uuid not null references auth.users (id) on delete cascade,
  role text not null default 'cohost' check (role in ('cohost', 'guest')),
  status text not null default 'invited' check (status in ('invited', 'accepted', 'declined')),
  invited_at timestamptz not null default now(),
  primary key (stream_id, member)
);
create table horsegpt.live_moderators (
  stream_id uuid not null references horsegpt.streams (id) on delete cascade,
  member uuid not null references auth.users (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (stream_id, member)
);
create function horsegpt.stream_can_host(p_stream uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.streams s where s.id = p_stream and s.owner_id = (select auth.uid()))
      or exists (select 1 from horsegpt.live_cohosts c where c.stream_id = p_stream and c.member = (select auth.uid()) and c.status = 'accepted');
$$;
alter function horsegpt.stream_can_host(uuid) owner to postgres;
grant execute on function horsegpt.stream_can_host(uuid) to authenticated;
create function horsegpt.live_can_moderate(p_stream uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select horsegpt.stream_can_host(p_stream) or horsegpt.is_admin()
      or exists (select 1 from horsegpt.live_moderators m where m.stream_id = p_stream and m.member = (select auth.uid()));
$$;
alter function horsegpt.live_can_moderate(uuid) owner to postgres;
grant execute on function horsegpt.live_can_moderate(uuid) to authenticated;
create function horsegpt.stream_owner_is_me(p_stream uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.streams s where s.id = p_stream and s.owner_id = (select auth.uid()));
$$;
alter function horsegpt.stream_owner_is_me(uuid) owner to postgres;
grant execute on function horsegpt.stream_owner_is_me(uuid) to authenticated;

create table horsegpt.live_reminders (
  stream_id uuid not null references horsegpt.streams (id) on delete cascade,
  member uuid not null default auth.uid() references auth.users (id) on delete cascade,
  asked_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key (stream_id, member)
);
create table horsegpt.live_questions (
  id uuid primary key default gen_random_uuid(),
  stream_id uuid not null references horsegpt.streams (id) on delete cascade,
  asker uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 300),
  answered_at timestamptz,
  pinned_at timestamptz,
  hidden_at timestamptz,
  created_at timestamptz not null default now()
);
create index live_questions_stream_idx on horsegpt.live_questions (stream_id, created_at);
create table horsegpt.live_clips (
  id uuid primary key default gen_random_uuid(),
  stream_id uuid not null references horsegpt.streams (id) on delete cascade,
  made_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  start_s integer not null check (start_s >= 0),
  end_s integer not null,
  created_at timestamptz not null default now(),
  check (end_s > start_s)
);
create function horsegpt.live_reminder_count(p_stream uuid) returns integer
  language sql stable security definer set search_path = '' as $$
  select case when horsegpt.stream_visible(p_stream) then (select count(*)::int from horsegpt.live_reminders r where r.stream_id = p_stream) else 0 end;
$$;
alter function horsegpt.live_reminder_count(uuid) owner to postgres;
grant execute on function horsegpt.live_reminder_count(uuid) to authenticated;
create view horsegpt.live_schedule with (security_invoker = true) as
  select s.id, s.owner_id, s.title, s.about, s.starts_at, horsegpt.live_reminder_count(s.id) as reminders,
         exists (select 1 from horsegpt.live_reminders r where r.stream_id = s.id and r.member = (select auth.uid())) as reminded
  from horsegpt.streams s where s.status = 'scheduled';
grant select on horsegpt.live_schedule to authenticated;

create table horsegpt.audio_rooms (
  id uuid primary key default gen_random_uuid(),
  host uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  about text check (about is null or char_length(about) <= 1000),
  audience text not null default horsegpt.social_item_audience_default() check (audience in ('public', 'members', 'followers')),
  status text not null default 'open' check (status in ('scheduled', 'open', 'ended')),
  starts_at timestamptz not null default now(),
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
create table horsegpt.audio_room_people (
  room_id uuid not null references horsegpt.audio_rooms (id) on delete cascade,
  member uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null default 'listener' check (role in ('host', 'speaker', 'listener')),
  hand_up boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (room_id, member)
);
create table horsegpt.watch_parties (
  id uuid primary key default gen_random_uuid(),
  host uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  stream_id uuid references horsegpt.streams (id) on delete set null,
  video_id uuid references horsegpt.videos (id) on delete set null,
  audience text not null default horsegpt.social_item_audience_default() check (audience in ('public', 'members', 'followers')),
  starts_at timestamptz not null default now(),
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  check (stream_id is not null or video_id is not null)
);
create table horsegpt.watch_party_comments (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references horsegpt.watch_parties (id) on delete cascade,
  author uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index watch_party_comments_idx on horsegpt.watch_party_comments (party_id, created_at);

create function horsegpt.audio_room_host(p_room uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.audio_rooms r where r.id = p_room and r.host = (select auth.uid()))
      or exists (select 1 from horsegpt.audio_room_people p where p.room_id = p_room and p.member = (select auth.uid()) and p.role = 'host');
$$;
alter function horsegpt.audio_room_host(uuid) owner to postgres;
grant execute on function horsegpt.audio_room_host(uuid) to authenticated;
create function horsegpt.audio_room_visible(p_room uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select horsegpt.social_flag('social_audio_rooms') and exists (select 1 from horsegpt.audio_rooms r where r.id = p_room and horsegpt.social_item_visible(r.host, r.audience));
$$;
alter function horsegpt.audio_room_visible(uuid) owner to postgres;
grant execute on function horsegpt.audio_room_visible(uuid) to authenticated;
create function horsegpt.watch_party_visible(p_party uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select horsegpt.social_flag('social_watch_party') and exists (select 1 from horsegpt.watch_parties w where w.id = p_party and horsegpt.social_item_visible(w.host, w.audience));
$$;
alter function horsegpt.watch_party_visible(uuid) owner to postgres;
grant execute on function horsegpt.watch_party_visible(uuid) to authenticated;

-- Rules.
create function horsegpt.streams_min_followers() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare need integer := coalesce(horsegpt.social_setting_int('social_live_min_followers'), 0);
begin
  if need > 0 and (select count(*) from horsegpt.follows f where f.target_kind = 'member' and f.target_id = new.owner_id) < need then
    raise exception 'HG_MIN_FOLLOWERS: % followers needed to go live', need using errcode = '22023';
  end if;
  return new;
end $$;
alter function horsegpt.streams_min_followers() owner to postgres;
create trigger streams_min_followers before insert on horsegpt.streams for each row execute function horsegpt.streams_min_followers();

create function horsegpt.live_plus_rule() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.social_flag(tg_argv[0]) then raise exception 'HG_OFF: switched off' using errcode = '22023'; end if;
  return new;
end $$;
alter function horsegpt.live_plus_rule() owner to postgres;
create trigger live_cohosts_rule before insert on horsegpt.live_cohosts for each row execute function horsegpt.live_plus_rule('social_live_cohosts');
create trigger audio_rooms_rule before insert on horsegpt.audio_rooms for each row execute function horsegpt.live_plus_rule('social_audio_rooms');
create trigger watch_parties_rule before insert on horsegpt.watch_parties for each row execute function horsegpt.live_plus_rule('social_watch_party');

-- A member answers only their own invite; a non-host changes only their own raised hand; first person in is host.
create function horsegpt.live_cohost_answer() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.member = (select auth.uid()) and not horsegpt.stream_owner_is_me(new.stream_id) then
    if new.role <> old.role or new.stream_id <> old.stream_id then raise exception 'HG_NOT_YOURS: answer only' using errcode = '42501'; end if;
  end if;
  return new;
end $$;
alter function horsegpt.live_cohost_answer() owner to postgres;
create trigger live_cohost_answer before update on horsegpt.live_cohosts for each row execute function horsegpt.live_cohost_answer();
create function horsegpt.audio_room_people_rule() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if not horsegpt.audio_room_visible(new.room_id) then raise exception 'HG_NOT_FOUND: no such room' using errcode = '22023'; end if;
    new.role := case when exists (select 1 from horsegpt.audio_rooms r where r.id = new.room_id and r.host = new.member) then 'host' else 'listener' end;
  elsif not horsegpt.audio_room_host(new.room_id) and new.role <> old.role then
    raise exception 'HG_NOT_YOURS: only a host changes roles' using errcode = '42501';
  end if;
  return new;
end $$;
alter function horsegpt.audio_room_people_rule() owner to postgres;
create trigger audio_room_people_rule before insert or update on horsegpt.audio_room_people for each row execute function horsegpt.audio_room_people_rule();

-- Access.
alter table horsegpt.live_cohosts enable row level security;
alter table horsegpt.live_moderators enable row level security;
alter table horsegpt.live_reminders enable row level security;
alter table horsegpt.live_questions enable row level security;
alter table horsegpt.live_clips enable row level security;
alter table horsegpt.audio_rooms enable row level security;
alter table horsegpt.audio_room_people enable row level security;
alter table horsegpt.watch_parties enable row level security;
alter table horsegpt.watch_party_comments enable row level security;
create policy live_cohosts_read on horsegpt.live_cohosts for select to authenticated using (member = (select auth.uid()) or horsegpt.stream_visible(stream_id));
create policy live_cohosts_invite on horsegpt.live_cohosts for insert to authenticated with check (horsegpt.stream_owner_is_me(stream_id));
create policy live_cohosts_answer on horsegpt.live_cohosts for update to authenticated
  using (member = (select auth.uid()) or horsegpt.stream_owner_is_me(stream_id)) with check (member = (select auth.uid()) or horsegpt.stream_owner_is_me(stream_id));
create policy live_cohosts_remove on horsegpt.live_cohosts for delete to authenticated using (member = (select auth.uid()) or horsegpt.stream_owner_is_me(stream_id));
create policy live_moderators_read on horsegpt.live_moderators for select to authenticated using (horsegpt.stream_visible(stream_id));
create policy live_moderators_write on horsegpt.live_moderators for all to authenticated
  using (horsegpt.stream_can_host(stream_id)) with check (horsegpt.stream_can_host(stream_id));
create policy live_reminders_own on horsegpt.live_reminders for all to authenticated
  using (member = (select auth.uid())) with check (member = (select auth.uid()) and horsegpt.stream_visible(stream_id));
create policy live_questions_read on horsegpt.live_questions for select to authenticated
  using (horsegpt.stream_visible(stream_id) and (hidden_at is null or asker = (select auth.uid()) or horsegpt.live_can_moderate(stream_id)));
create policy live_questions_ask on horsegpt.live_questions for insert to authenticated
  with check (asker = (select auth.uid()) and horsegpt.stream_visible(stream_id) and answered_at is null and pinned_at is null and hidden_at is null);
create policy live_questions_moderate on horsegpt.live_questions for update to authenticated
  using (horsegpt.live_can_moderate(stream_id)) with check (horsegpt.live_can_moderate(stream_id));
create policy live_questions_delete on horsegpt.live_questions for delete to authenticated using (asker = (select auth.uid()) or horsegpt.live_can_moderate(stream_id));
create policy live_clips_read on horsegpt.live_clips for select to authenticated using (horsegpt.stream_visible(stream_id));
create policy live_clips_write on horsegpt.live_clips for all to authenticated
  using (horsegpt.stream_can_host(stream_id)) with check (made_by = (select auth.uid()) and horsegpt.stream_can_host(stream_id));
create policy audio_rooms_read on horsegpt.audio_rooms for select to authenticated using (host = (select auth.uid()) or horsegpt.audio_room_visible(id));
create policy audio_rooms_write on horsegpt.audio_rooms for all to authenticated
  using (host = (select auth.uid())) with check (host = (select auth.uid()) and horsegpt.is_member());
create policy audio_room_people_read on horsegpt.audio_room_people for select to authenticated using (horsegpt.audio_room_visible(room_id));
create policy audio_room_people_join on horsegpt.audio_room_people for insert to authenticated with check (member = (select auth.uid()));
create policy audio_room_people_change on horsegpt.audio_room_people for update to authenticated
  using (member = (select auth.uid()) or horsegpt.audio_room_host(room_id)) with check (member = (select auth.uid()) or horsegpt.audio_room_host(room_id));
create policy audio_room_people_leave on horsegpt.audio_room_people for delete to authenticated using (member = (select auth.uid()) or horsegpt.audio_room_host(room_id));
create policy watch_parties_read on horsegpt.watch_parties for select to authenticated using (host = (select auth.uid()) or horsegpt.watch_party_visible(id));
create policy watch_parties_write on horsegpt.watch_parties for all to authenticated
  using (host = (select auth.uid())) with check (host = (select auth.uid()) and horsegpt.is_member());
create policy watch_party_comments_read on horsegpt.watch_party_comments for select to authenticated using (horsegpt.watch_party_visible(party_id));
create policy watch_party_comments_add on horsegpt.watch_party_comments for insert to authenticated
  with check (author = (select auth.uid()) and horsegpt.watch_party_visible(party_id));
create policy watch_party_comments_delete on horsegpt.watch_party_comments for delete to authenticated
  using (author = (select auth.uid()) or exists (select 1 from horsegpt.watch_parties w where w.id = party_id and w.host = (select auth.uid())));
grant select, insert, update, delete on horsegpt.live_cohosts, horsegpt.live_moderators, horsegpt.live_reminders, horsegpt.live_clips,
  horsegpt.audio_rooms, horsegpt.audio_room_people, horsegpt.watch_parties to authenticated;
grant select, insert, delete on horsegpt.live_questions, horsegpt.watch_party_comments to authenticated;
grant update (answered_at, pinned_at, hidden_at) on horsegpt.live_questions to authenticated;
