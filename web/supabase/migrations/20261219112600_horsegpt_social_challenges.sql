-- Corral W42 (Phase 3 Track A), S26: challenges, badges, streaks, club totals, season recap.
--   badges and challenges (Admin makes them; sponsor name optional), challenge_entries (members join; progress is
--   counted from real rows: posts, check-ins or the member's own day logs in challenge_logs), member_badges (given by
--   the database when a goal is reached; Public like the rest of a profile, the member can hide one), streaks (two
--   members who react to or comment on each other's posts inside social_streak_hours, starts 24; either member can
--   turn streaks off and then nothing counts or shows), club_totals (a group's posts, check-ins and challenge days this
--   month), challenge_board (standings for a challenge: everyone, friends, my state or a group) and my_season_recap.
--   Results leaderboards come from the Results app's door at join-up. Admin switches for each tool.
-- Additive only. Undo: supabase/undo/UNDO_20261219112600_*.sql.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_streak_hours', '24'::jsonb, false, false, 'Hours two members have to answer each other to keep a streak going.', 'integer', 12, 72, 'Streaks: window', 'Social', 'hours')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('social_challenges', true, false, 'Challenges and badges. Off: challenges hidden and joins refused.'),
  ('social_streaks', true, false, 'Streaks between members. Off: streaks hidden and not counted.'),
  ('social_leaderboards', true, false, 'Leaderboards. Off: standings hidden.'),
  ('social_recap', true, false, 'Season recap card. Off: recap hidden.')
on conflict (key) do nothing;

create table horsegpt.badges (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  name text not null check (char_length(name) between 1 and 60),
  about text check (about is null or char_length(about) <= 300),
  icon text not null default 'ribbon' check (icon in ('ribbon', 'trophy', 'flag', 'heart', 'sun', 'horse')),
  created_at timestamptz not null default now()
);
create table horsegpt.challenges (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  title text not null check (char_length(title) between 2 and 120),
  about text check (about is null or char_length(about) <= 1000),
  kind text not null check (kind in ('posts', 'checkins', 'days')),
  goal integer not null check (goal > 0),
  starts_on date not null,
  ends_on date not null,
  sponsor_name text check (sponsor_name is null or char_length(sponsor_name) between 1 and 120),
  badge_id uuid references horsegpt.badges (id) on delete set null,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create table horsegpt.challenge_entries (
  challenge_id uuid not null references horsegpt.challenges (id) on delete cascade,
  member uuid not null default auth.uid() references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (challenge_id, member)
);
create table horsegpt.challenge_logs (
  challenge_id uuid not null references horsegpt.challenges (id) on delete cascade,
  member uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null default current_date,
  note text check (note is null or char_length(note) <= 200),
  primary key (challenge_id, member, day)
);
create table horsegpt.member_badges (
  member uuid not null references auth.users (id) on delete cascade,
  badge_id uuid not null references horsegpt.badges (id) on delete cascade,
  challenge_id uuid references horsegpt.challenges (id) on delete set null,
  shown boolean not null default true,
  awarded_at timestamptz not null default now(),
  primary key (member, badge_id)
);
create table horsegpt.streaks (
  member_a uuid not null references auth.users (id) on delete cascade,
  member_b uuid not null references auth.users (id) on delete cascade,
  a_at timestamptz,
  b_at timestamptz,
  days integer not null default 0,
  counted_at timestamptz,
  primary key (member_a, member_b),
  check (member_a < member_b)
);
alter table horsegpt.social_member_prefs add column streaks_on boolean not null default true;

-- Progress counted from real rows inside the challenge dates.
create function horsegpt.challenge_count(p_challenge uuid, p_member uuid) returns integer
  language sql stable security definer set search_path = '' as $$
  select case c.kind
    when 'posts' then (select count(*)::int from horsegpt.posts p where p.author = p_member and p.status = 'live' and p.deleted_at is null
                       and p.created_at::date between c.starts_on and c.ends_on)
    when 'checkins' then (select count(*)::int from horsegpt.checkins k where k.user_id = p_member and k.created_at::date between c.starts_on and c.ends_on)
    else (select count(*)::int from horsegpt.challenge_logs l where l.challenge_id = c.id and l.member = p_member and l.day between c.starts_on and c.ends_on) end
  from horsegpt.challenges c where c.id = p_challenge;
$$;
alter function horsegpt.challenge_count(uuid, uuid) owner to postgres;

-- Recount my progress; at the goal, mark done and give the badge. Safe to run again.
create function horsegpt.challenge_check(p_challenge uuid) returns integer
  language plpgsql security definer set search_path = '' as $$
declare n integer; c horsegpt.challenges;
begin
  select * into c from horsegpt.challenges where id = p_challenge;
  if not found or not exists (select 1 from horsegpt.challenge_entries e where e.challenge_id = p_challenge and e.member = (select auth.uid())) then
    raise exception 'HG_NOT_FOUND: join the challenge first' using errcode = '22023';
  end if;
  n := horsegpt.challenge_count(p_challenge, (select auth.uid()));
  if n >= c.goal then
    update horsegpt.challenge_entries set completed_at = coalesce(completed_at, now()) where challenge_id = p_challenge and member = (select auth.uid());
    if c.badge_id is not null then
      insert into horsegpt.member_badges (member, badge_id, challenge_id) values ((select auth.uid()), c.badge_id, c.id) on conflict do nothing;
    end if;
  end if;
  return n;
end $$;
alter function horsegpt.challenge_check(uuid) owner to postgres;
grant execute on function horsegpt.challenge_check(uuid) to authenticated;

create function horsegpt.my_challenges()
  returns table (id uuid, slug text, title text, about text, kind text, goal integer, starts_on date, ends_on date, sponsor_name text,
                 joined boolean, progress integer, completed_at timestamptz, entrants integer)
  language sql stable security definer set search_path = '' as $$
  select c.id, c.slug, c.title, c.about, c.kind, c.goal, c.starts_on, c.ends_on, c.sponsor_name, e.member is not null,
         case when e.member is null then 0 else horsegpt.challenge_count(c.id, (select auth.uid())) end, e.completed_at,
         (select count(*)::int from horsegpt.challenge_entries x where x.challenge_id = c.id)
  from horsegpt.challenges c
  left join horsegpt.challenge_entries e on e.challenge_id = c.id and e.member = (select auth.uid())
  where horsegpt.social_flag('social_challenges') and horsegpt.is_member() and c.ends_on >= current_date - 30
  order by (c.ends_on < current_date), c.starts_on;
$$;
alter function horsegpt.my_challenges() owner to postgres;
grant execute on function horsegpt.my_challenges() to authenticated;

-- Standings for one challenge: all, friends, my state, or one group's members.
create function horsegpt.challenge_board(p_challenge uuid, p_scope text, p_group uuid, p_limit integer)
  returns table (member uuid, progress integer, completed boolean)
  language sql stable security definer set search_path = '' as $$
  select e.member, horsegpt.challenge_count(e.challenge_id, e.member) as progress, e.completed_at is not null
  from horsegpt.challenge_entries e join horsegpt.accounts a on a.user_id = e.member
  where horsegpt.social_flag('social_leaderboards') and horsegpt.is_member() and e.challenge_id = p_challenge
    and not horsegpt.blocked_either(e.member)
    and case p_scope
      when 'friends' then e.member = (select auth.uid()) or horsegpt.are_friends(e.member, (select auth.uid()))
      when 'state' then a.residence_state = (select m.residence_state from horsegpt.accounts m where m.user_id = (select auth.uid()))
      when 'group' then horsegpt.group_visible(p_group) and exists (select 1 from horsegpt.group_members g where g.group_id = p_group and g.user_id = e.member and g.status = 'active')
      else true end
  order by 2 desc, e.joined_at
  limit least(greatest(p_limit, 1), 500);
$$;
alter function horsegpt.challenge_board(uuid, text, uuid, integer) owner to postgres;
grant execute on function horsegpt.challenge_board(uuid, text, uuid, integer) to authenticated;

-- Streaks: a reaction or comment on someone's post is my side of the day.
create function horsegpt.streaks_on_for(p_member uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select horsegpt.social_flag('social_streaks') and coalesce((select s.streaks_on from horsegpt.social_member_prefs s where s.user_id = p_member), true);
$$;
alter function horsegpt.streaks_on_for(uuid) owner to postgres;
grant execute on function horsegpt.streaks_on_for(uuid) to authenticated;
create function horsegpt.streak_touch() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); other uuid; a uuid; b uuid; s horsegpt.streaks; mine timestamptz; theirs timestamptz;
  win interval := make_interval(hours => coalesce(horsegpt.social_setting_int('social_streak_hours'), 24));
begin
  select p.author into other from horsegpt.posts p where p.id = new.post_id;
  if me is null or other is null or other = me or not horsegpt.streaks_on_for(me) or not horsegpt.streaks_on_for(other) then return new; end if;
  a := least(me, other); b := greatest(me, other);
  insert into horsegpt.streaks (member_a, member_b) values (a, b) on conflict do nothing;
  select * into s from horsegpt.streaks where member_a = a and member_b = b for update;
  if s.counted_at is not null and now() - s.counted_at > win * 2 then s.days := 0; s.counted_at := null; end if;
  if me = a then s.a_at := now(); theirs := s.b_at; else s.b_at := now(); theirs := s.a_at; end if;
  mine := now();
  if theirs is not null and mine - theirs <= win and (s.counted_at is null or mine - s.counted_at >= win) then
    s.days := s.days + 1; s.counted_at := mine;
  end if;
  update horsegpt.streaks set a_at = s.a_at, b_at = s.b_at, days = s.days, counted_at = s.counted_at where member_a = a and member_b = b;
  return new;
end $$;
alter function horsegpt.streak_touch() owner to postgres;
create trigger post_reactions_streak after insert on horsegpt.post_reactions for each row execute function horsegpt.streak_touch();
create trigger post_comments_streak after insert on horsegpt.post_comments for each row execute function horsegpt.streak_touch();

create function horsegpt.my_streaks()
  returns table (friend uuid, days integer, counted_at timestamptz, at_risk boolean)
  language sql stable security definer set search_path = '' as $$
  select case when s.member_a = (select auth.uid()) then s.member_b else s.member_a end, s.days, s.counted_at,
         s.counted_at < now() - make_interval(hours => coalesce(horsegpt.social_setting_int('social_streak_hours'), 24))
  from horsegpt.streaks s
  where (select auth.uid()) in (s.member_a, s.member_b) and s.days > 0
    and s.counted_at > now() - make_interval(hours => 2 * coalesce(horsegpt.social_setting_int('social_streak_hours'), 24))
    and horsegpt.streaks_on_for(s.member_a) and horsegpt.streaks_on_for(s.member_b)
  order by s.days desc;
$$;
alter function horsegpt.my_streaks() owner to postgres;
grant execute on function horsegpt.my_streaks() to authenticated;

-- A group's month: posts, members' check-ins and challenge days. Row security on groups decides who sees it.
create function horsegpt.club_member_count(p_group uuid, p_kind text) returns integer
  language sql stable security definer set search_path = '' as $$
  select case when not horsegpt.group_visible(p_group) then 0
    when p_kind = 'checkins' then (select count(*)::int from horsegpt.checkins k join horsegpt.group_members m on m.user_id = k.user_id
                                   where m.group_id = p_group and m.status = 'active' and k.created_at >= date_trunc('month', now()))
    else (select count(*)::int from horsegpt.challenge_logs l join horsegpt.group_members m on m.user_id = l.member
          where m.group_id = p_group and m.status = 'active' and l.day >= date_trunc('month', now())::date) end;
$$;
alter function horsegpt.club_member_count(uuid, text) owner to postgres;
grant execute on function horsegpt.club_member_count(uuid, text) to authenticated;
create view horsegpt.club_totals with (security_invoker = true) as
  select g.id as group_id, g.slug, g.name,
         (select count(*)::int from horsegpt.group_posts p where p.group_id = g.id and p.hidden_at is null and p.created_at >= date_trunc('month', now())) as posts,
         horsegpt.club_member_count(g.id, 'checkins') as checkins,
         horsegpt.club_member_count(g.id, 'days') as challenge_days
  from horsegpt.groups g;
grant select on horsegpt.club_totals to authenticated;

create function horsegpt.my_season_recap(p_year integer)
  returns table (posts integer, checkins integer, reactions integer, challenges_done integer, badges integer, top_friends uuid[])
  language sql stable security definer set search_path = '' as $$
  select (select count(*)::int from horsegpt.posts p where p.author = (select auth.uid()) and p.status = 'live' and extract(year from p.created_at) = p_year),
         (select count(*)::int from horsegpt.checkins k where k.user_id = (select auth.uid()) and extract(year from k.created_at) = p_year),
         (select count(*)::int from horsegpt.post_reactions r join horsegpt.posts p on p.id = r.post_id where p.author = (select auth.uid()) and extract(year from r.created_at) = p_year),
         (select count(*)::int from horsegpt.challenge_entries e where e.member = (select auth.uid()) and extract(year from e.completed_at) = p_year),
         (select count(*)::int from horsegpt.member_badges b where b.member = (select auth.uid()) and extract(year from b.awarded_at) = p_year),
         array(select r.user_id from horsegpt.post_reactions r join horsegpt.posts p on p.id = r.post_id
               where p.author = (select auth.uid()) and r.user_id <> (select auth.uid()) and extract(year from r.created_at) = p_year
                 and not horsegpt.blocked_either(r.user_id)
               group by r.user_id order by count(*) desc limit 5)
  where horsegpt.social_flag('social_recap');
$$;
alter function horsegpt.my_season_recap(integer) owner to postgres;
grant execute on function horsegpt.my_season_recap(integer) to authenticated;

-- Rules: join only open challenges; log days only for my own entry inside the dates.
create function horsegpt.challenge_entry_rule() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare c horsegpt.challenges;
begin
  select * into c from horsegpt.challenges where id = new.challenge_id;
  if not horsegpt.social_flag('social_challenges') then raise exception 'HG_OFF: challenges are switched off' using errcode = '22023'; end if;
  if current_date > c.ends_on then raise exception 'HG_TOO_LATE: this challenge has ended' using errcode = '22023'; end if;
  if tg_table_name = 'challenge_logs' then
    if new.day < c.starts_on or new.day > c.ends_on or new.day > current_date then raise exception 'HG_BAD_DAY: pick a day inside the challenge' using errcode = '22023'; end if;
    if not exists (select 1 from horsegpt.challenge_entries e where e.challenge_id = new.challenge_id and e.member = new.member) then
      raise exception 'HG_NOT_FOUND: join the challenge first' using errcode = '22023';
    end if;
  end if;
  return new;
end $$;
alter function horsegpt.challenge_entry_rule() owner to postgres;
create trigger challenge_entries_rule before insert on horsegpt.challenge_entries for each row execute function horsegpt.challenge_entry_rule();
create trigger challenge_logs_rule before insert on horsegpt.challenge_logs for each row execute function horsegpt.challenge_entry_rule();

-- Access.
alter table horsegpt.badges enable row level security;
alter table horsegpt.challenges enable row level security;
alter table horsegpt.challenge_entries enable row level security;
alter table horsegpt.challenge_logs enable row level security;
alter table horsegpt.member_badges enable row level security;
alter table horsegpt.streaks enable row level security;
create policy badges_read on horsegpt.badges for select to authenticated using (true);
create policy badges_admin on horsegpt.badges for all to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy challenges_read on horsegpt.challenges for select to authenticated using (horsegpt.social_flag('social_challenges') or horsegpt.is_admin());
create policy challenges_admin on horsegpt.challenges for all to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy challenge_entries_read on horsegpt.challenge_entries for select to authenticated using (horsegpt.social_flag('social_challenges'));
create policy challenge_entries_join on horsegpt.challenge_entries for insert to authenticated with check (member = (select auth.uid()) and completed_at is null);
create policy challenge_entries_leave on horsegpt.challenge_entries for delete to authenticated using (member = (select auth.uid()));
create policy challenge_logs_own on horsegpt.challenge_logs for all to authenticated
  using (member = (select auth.uid())) with check (member = (select auth.uid()));
create policy member_badges_read on horsegpt.member_badges for select to authenticated
  using (member = (select auth.uid()) or (shown and not horsegpt.blocked_either(member)));
create policy member_badges_hide on horsegpt.member_badges for update to authenticated
  using (member = (select auth.uid())) with check (member = (select auth.uid()));
grant select on horsegpt.badges, horsegpt.challenges, horsegpt.challenge_entries, horsegpt.member_badges to authenticated;
grant insert, update, delete on horsegpt.badges, horsegpt.challenges to authenticated;
grant insert, delete on horsegpt.challenge_entries to authenticated;
grant select, insert, delete on horsegpt.challenge_logs to authenticated;
grant update (shown) on horsegpt.member_badges to authenticated;
grant insert (streaks_on), update (streaks_on) on horsegpt.social_member_prefs to authenticated;
