-- Leagues, fan clubs and watch parties for race picks. Each one is a group with a few lines about the game, so members, chat, invites, reports and the rules for young riders are the group's own.
-- Undo: web/supabase/undo/UNDO_20261226157030_horsegpt_race_leagues.sql
create table horsegpt.race_leagues (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null unique references horsegpt.groups (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('league', 'club', 'watch')),
  game text check (game in ('points', 'last_standing', 'head_to_head')),
  starts_on date,
  ends_on date,
  lives integer not null default 1 check (lives between 1 and 10),
  track text check (track is null or char_length(btrim(track)) between 2 and 80),
  discipline text check (discipline is null or char_length(btrim(discipline)) between 2 and 60),
  fan_kind text check (fan_kind in ('horse', 'rider')),
  fan_name text check (fan_name is null or char_length(btrim(fan_name)) between 1 and 120),
  tz text not null default 'America/Chicago' check (char_length(tz) between 1 and 60),
  last_season uuid references horsegpt.race_leagues (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind <> 'league' or (game is not null and starts_on is not null and ends_on is not null)),
  check (kind <> 'club' or (fan_kind is not null and fan_name is not null)),
  check (kind <> 'watch' or starts_on is not null),
  check (ends_on is null or (ends_on >= starts_on and ends_on <= starts_on + 366))
);
create index race_leagues_created_by_idx on horsegpt.race_leagues (created_by);
create index race_leagues_last_idx on horsegpt.race_leagues (last_season) where last_season is not null;
create trigger race_leagues_touch before update on horsegpt.race_leagues for each row execute function horsegpt.touch_updated_at();
alter table horsegpt.race_leagues enable row level security;
alter table horsegpt.race_leagues force row level security;
create policy race_leagues_see on horsegpt.race_leagues for select to authenticated using (horsegpt.group_visible(group_id));
revoke all on horsegpt.race_leagues from public, anon, authenticated;
grant select on horsegpt.race_leagues to authenticated;
grant all on horsegpt.race_leagues to service_role;

create or replace function horsegpt.race_league_start(p_name text, p_kind text, p_about text, p_open boolean, p_game text, p_starts date, p_ends date, p_lives integer,
  p_track text default null, p_discipline text default null, p_fan_kind text default null, p_fan_name text default null, p_last uuid default null, p_tz text default null)
returns table (id uuid, slug text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v_group uuid; v_slug text; v_id uuid; v_m record;
begin
  if not horsegpt.race_on() then raise exception 'HG_OFF: Race picks is switched off right now' using errcode = '55000'; end if;
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_kind is null or p_kind not in ('league', 'club', 'watch') then raise exception 'HG_BAD_KIND: pick what to start' using errcode = '22023'; end if;
  if not horsegpt.flag_on(case when p_kind = 'league' then 'race_leagues' else 'race_clubs' end) then raise exception 'HG_OFF: this is off right now' using errcode = '55000'; end if;
  if not (horsegpt.no_bet_links(p_name) and horsegpt.no_bet_links(p_about)) then raise exception 'HG_BET_LINK: betting sites are not allowed here' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.race_leagues l join horsegpt.groups g on g.id = l.group_id
       where g.owner_id = (select auth.uid()) and (l.ends_on is null or l.ends_on >= horsegpt.race_today(l.tz))) >= horsegpt.setting_int('race_leagues_max', 10) then
    raise exception 'HG_TOO_MANY: % at once is the most', horsegpt.setting_int('race_leagues_max', 10) using errcode = '54000';
  end if;
  if p_last is not null and not exists (select 1 from horsegpt.race_leagues l where l.id = p_last and horsegpt.group_role(l.group_id) in ('owner', 'admin')) then
    raise exception 'HG_NOT_YOURS: only who runs a league can start its next season' using errcode = '42501';
  end if;
  select g.id, g.slug into v_group, v_slug from horsegpt.group_create(p_name, 'club', p_about, case when p_open then 'open' else 'invite' end, case when p_open then 'members' else 'hidden' end) g;
  insert into horsegpt.race_leagues (group_id, created_by, kind, game, starts_on, ends_on, lives, track, discipline, fan_kind, fan_name, last_season, tz)
  values (v_group, (select auth.uid()), p_kind, case when p_kind = 'league' then p_game end, p_starts, case when p_kind = 'watch' then p_starts else p_ends end,
          coalesce(p_lives, 1), nullif(btrim(p_track), ''), nullif(btrim(p_discipline), ''), case when p_kind = 'club' then p_fan_kind end,
          case when p_kind = 'club' then nullif(btrim(p_fan_name), '') end, p_last, horsegpt.race_tz(p_tz))
  returning race_leagues.id into v_id;
  return query select v_id, v_slug;
end $$;

-- Who had a seat in a league, and when. A seat outlives leaving, a block and a deleted account, so the pairs and winners of a finished week stay
-- the same, and the same for everybody. user_id has no link on purpose: after an account is gone it points at nobody, and no screen is given it.
create table horsegpt.race_league_seats (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references horsegpt.race_leagues (id) on delete cascade,
  user_id uuid not null,
  joined_on date not null,
  left_on date check (left_on is null or left_on >= joined_on),
  kept jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create unique index race_league_seats_open_idx on horsegpt.race_league_seats (league_id, user_id) where left_on is null;
create index race_league_seats_user_idx on horsegpt.race_league_seats (user_id);
alter table horsegpt.race_league_seats enable row level security;
alter table horsegpt.race_league_seats force row level security;
revoke all on horsegpt.race_league_seats from public, anon, authenticated;
grant all on horsegpt.race_league_seats to service_role;

create or replace function horsegpt.race_league_opened()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into horsegpt.race_league_seats (league_id, user_id, joined_on)
  select new.id, m.user_id, horsegpt.race_today(new.tz) from horsegpt.group_members m where m.group_id = new.group_id and m.status = 'active' and new.kind = 'league'
  on conflict do nothing;
  return null;
end $$;
create trigger race_leagues_seats after insert on horsegpt.race_leagues for each row execute function horsegpt.race_league_opened();

-- Joining the group takes a seat from today, the league's own day; leaving it, by any road, closes the seat today. Coming back is a new seat, so the weeks away stay as they were.
create or replace function horsegpt.race_seat_moved()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op <> 'INSERT' and old.status = 'active' and (tg_op = 'DELETE' or new.status <> 'active') then
    update horsegpt.race_league_seats s set left_on = greatest(horsegpt.race_today(l.tz), s.joined_on) from horsegpt.race_leagues l
     where l.id = s.league_id and l.group_id = old.group_id and s.user_id = old.user_id and s.left_on is null;
  elsif tg_op <> 'DELETE' and new.status = 'active' and (tg_op = 'INSERT' or old.status <> 'active') then
    insert into horsegpt.race_league_seats (league_id, user_id, joined_on) select l.id, new.user_id, horsegpt.race_today(l.tz) from horsegpt.race_leagues l where l.group_id = new.group_id and l.kind = 'league'
    on conflict do nothing;
  end if;
  return null;
end $$;
create trigger group_members_race_seat after insert or delete or update of status on horsegpt.group_members for each row execute function horsegpt.race_seat_moved();

-- Which races a league counts.
create or replace function horsegpt.race_league_counts(p_league uuid, p_card uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.race_leagues l join horsegpt.race_cards c on c.id = p_card where l.id = p_league and c.race_date between l.starts_on and l.ends_on
                    and (l.track is null or lower(btrim(c.track)) = lower(btrim(l.track))) and (l.discipline is null or lower(c.discipline) = lower(btrim(l.discipline))));
$$;
-- An account is being deleted, and its points with it: the seat keeps each day's points, with no name.
create or replace function horsegpt.race_score_gone()
returns trigger language plpgsql security definer set search_path = '' as $$
declare d text := old.race_date::text;
begin
  if not old.held and not exists (select 1 from auth.users u where u.id = old.user_id) then
    update horsegpt.race_league_seats s set kept = s.kept || jsonb_build_object(d, jsonb_build_object(
             'p', coalesce((s.kept -> d ->> 'p')::int, 0) + old.points, 'w', coalesce((s.kept -> d ->> 'w')::int, 0) + old.win_hit::int,
             's', case when old.safe is null then s.kept -> d -> 's' else to_jsonb(coalesce((s.kept -> d ->> 's')::boolean, false) or old.safe) end))
     where s.id = (select x.id from horsegpt.race_league_seats x where x.league_id = s.league_id and x.user_id = old.user_id order by x.joined_on, x.id limit 1)
       and s.user_id = old.user_id and horsegpt.race_league_counts(s.league_id, old.card_id);
  end if;
  return old;
end $$;
create trigger race_scores_gone before delete on horsegpt.race_scores for each row execute function horsegpt.race_score_gone();

-- What the league table is worked out from: everybody who has or had a seat, when, and each race day's points and best pick.
-- Everyone in the league gets the same people and points. A name is left out ("A member") for somebody blocked, gone, or, for a reader who is
-- not in the league, a member who keeps their game to themselves.
create or replace function horsegpt.race_league_days(p_league uuid)
returns table (seat uuid, name text, handle text, is_me boolean, gone boolean, spans jsonb, race_date date, points integer, winners integer, safe boolean)
language sql stable security definer set search_path = '' as $$
  with l as (select x.* from horsegpt.race_leagues x where x.id = p_league and x.kind = 'league' and horsegpt.race_on() and horsegpt.group_visible(x.group_id)),
  m as (select s.user_id u, (array_agg(s.id order by s.joined_on, s.id))[1] seat, min(s.joined_on) j, not bool_or(s.left_on is null) or not horsegpt.account_active(s.user_id) gone,
               jsonb_agg(jsonb_build_object('from', s.joined_on, 'to', s.left_on) order by s.joined_on, s.id) spans
          from horsegpt.race_league_seats s join l on l.id = s.league_id group by s.user_id),
  n as (select m.*, m.u = (select auth.uid()) me, not m.gone and (m.u = (select auth.uid())
                 or (not horsegpt.blocked_either(m.u) and (horsegpt.in_group((select l.group_id from l)) or horsegpt.race_player_open(m.u)))) named from m),
  raw as (select s.user_id u, s.race_date d, s.points p, s.win_hit::int w, s.safe from horsegpt.race_scores s join m on m.u = s.user_id
           where not s.held and horsegpt.race_league_counts(p_league, s.card_id)
          union all
          select s.user_id, k.key::date, (k.value ->> 'p')::int, (k.value ->> 'w')::int, (k.value ->> 's')::boolean
            from horsegpt.race_league_seats s join l on l.id = s.league_id cross join lateral jsonb_each(s.kept) k),
  d as (select r.u, r.d, sum(r.p)::int pts, sum(r.w)::int wins, bool_or(r.safe) safe from raw r
         where not exists (select 1 from horsegpt.race_league_seats s where s.league_id = p_league and s.user_id = r.u and s.left_on < r.d)
            or exists (select 1 from horsegpt.race_league_seats s where s.league_id = p_league and s.user_id = r.u and s.joined_on <= r.d and coalesce(s.left_on, r.d) >= r.d)
         group by r.u, r.d)
  select n.seat, case when n.named then horsegpt.safe_name(n.u) when n.gone then 'A member who left' else 'A member' end,
         case when n.named then (select h.handle from horsegpt.member_handles(array[n.u]) h) end, n.me, n.gone, n.spans, d.d, coalesce(d.pts, 0), coalesce(d.wins, 0), d.safe
    from n left join d on d.u = n.u order by n.j, n.seat, d.d limit 20000;
$$;
revoke all on function horsegpt.race_league_opened(), horsegpt.race_seat_moved(), horsegpt.race_score_gone(), horsegpt.race_league_counts(uuid, uuid) from public, anon, authenticated;
create or replace function horsegpt.race_league_list(p_mine boolean default false)
returns table (id uuid, group_id uuid, slug text, name text, about text, kind text, game text, starts_on date, ends_on date, track text, discipline text, fan_kind text, fan_name text, members integer, joined boolean, join_rule text, tz text)
language sql stable security definer set search_path = '' as $$
  select l.id, g.id, g.slug, g.name, g.about, l.kind, l.game, l.starts_on, l.ends_on, l.track, l.discipline, l.fan_kind, l.fan_name,
         (select count(*)::int from horsegpt.group_members m where m.group_id = g.id and m.status = 'active'), horsegpt.in_group(g.id), g.join_rule, l.tz
    from horsegpt.race_leagues l join horsegpt.groups g on g.id = l.group_id
   where horsegpt.race_on() and horsegpt.group_visible(g.id) and (horsegpt.in_group(g.id) = p_mine) and (p_mine or (g.visibility = 'members' and (l.ends_on is null or l.ends_on >= horsegpt.race_today(l.tz))))
     and horsegpt.flag_on(case when l.kind = 'league' then 'race_leagues' else 'race_clubs' end)
   order by l.starts_on desc nulls last, g.name limit 200;
$$;
revoke all on function horsegpt.race_league_start(text, text, text, boolean, text, date, date, integer, text, text, text, text, uuid, text), horsegpt.race_league_days(uuid), horsegpt.race_league_list(boolean) from public, anon, authenticated;
grant execute on function horsegpt.race_league_start(text, text, text, boolean, text, date, date, integer, text, text, text, text, uuid, text), horsegpt.race_league_days(uuid), horsegpt.race_league_list(boolean) to authenticated, service_role;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('race_leagues', 'id', '{id}', 'organization', 'race_league', null, null, 'created_by', 'belongs_to', true, true, 'The game side of a group: a league, a fan club or a watch party, made a node when first looked up'),
  ('race_league_seats', 'id', '{id}', 'organization', 'race_league_seat', null, null, 'user_id', 'belongs_to', true, true, 'A member''s seat in a league, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger race_leagues_node after delete on horsegpt.race_leagues for each row execute function core.sync_node_trigger();
create trigger race_league_seats_node after delete on horsegpt.race_league_seats for each row execute function core.sync_node_trigger();
