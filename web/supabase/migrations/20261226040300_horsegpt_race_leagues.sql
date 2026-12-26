-- Leagues, fan clubs and watch parties for race picks. Each one is a group with a few lines about the game, so members, chat, invites, reports and the rules for young riders are the group's own.
-- Undo: web/supabase/undo/UNDO_20261226040300_horsegpt_race_leagues.sql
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
  p_track text default null, p_discipline text default null, p_fan_kind text default null, p_fan_name text default null, p_last uuid default null)
returns table (id uuid, slug text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v_group uuid; v_slug text; v_id uuid; v_m record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_kind is null or p_kind not in ('league', 'club', 'watch') then raise exception 'HG_BAD_KIND: pick what to start' using errcode = '22023'; end if;
  if not horsegpt.flag_on(case when p_kind = 'league' then 'race_leagues' else 'race_clubs' end) then raise exception 'HG_OFF: this is off right now' using errcode = '55000'; end if;
  if not (horsegpt.no_bet_links(p_name) and horsegpt.no_bet_links(p_about)) then raise exception 'HG_BET_LINK: betting sites are not allowed here' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.race_leagues l join horsegpt.groups g on g.id = l.group_id
       where g.owner_id = (select auth.uid()) and coalesce(l.ends_on, current_date) >= current_date) >= horsegpt.setting_int('race_leagues_max', 10) then
    raise exception 'HG_TOO_MANY: % at once is the most', horsegpt.setting_int('race_leagues_max', 10) using errcode = '54000';
  end if;
  if p_last is not null and not exists (select 1 from horsegpt.race_leagues l where l.id = p_last and horsegpt.group_role(l.group_id) in ('owner', 'admin')) then
    raise exception 'HG_NOT_YOURS: only who runs a league can start its next season' using errcode = '42501';
  end if;
  select g.id, g.slug into v_group, v_slug from horsegpt.group_create(p_name, 'club', p_about, case when p_open then 'open' else 'invite' end, case when p_open then 'members' else 'hidden' end) g;
  insert into horsegpt.race_leagues (group_id, created_by, kind, game, starts_on, ends_on, lives, track, discipline, fan_kind, fan_name, last_season)
  values (v_group, (select auth.uid()), p_kind, case when p_kind = 'league' then p_game end, p_starts, case when p_kind = 'watch' then p_starts else p_ends end,
          coalesce(p_lives, 1), nullif(btrim(p_track), ''), nullif(btrim(p_discipline), ''), case when p_kind = 'club' then p_fan_kind end,
          case when p_kind = 'club' then nullif(btrim(p_fan_name), '') end, p_last)
  returning race_leagues.id into v_id;
  return query select v_id, v_slug;
end $$;

-- What the league table is worked out from: every member, and each race day's points and best pick.
create or replace function horsegpt.race_league_days(p_league uuid)
returns table (user_id uuid, name text, handle text, is_me boolean, joined_on date, race_date date, points integer, winners integer, safe boolean)
language sql stable security definer set search_path = '' as $$
  with l as (select x.* from horsegpt.race_leagues x where x.id = p_league and x.kind = 'league' and horsegpt.group_visible(x.group_id)),
  m as (select gm.user_id u, coalesce(gm.joined_at, gm.created_at)::date j from horsegpt.group_members gm join l on l.group_id = gm.group_id
         where gm.status = 'active' and horsegpt.account_active(gm.user_id) and (gm.user_id = (select auth.uid()) or not horsegpt.blocked_either(gm.user_id))),
  d as (select s.user_id u, s.race_date, sum(s.points)::int pts, count(*) filter (where s.win_hit)::int wins, bool_or(s.safe) safe
          from horsegpt.race_scores s join horsegpt.race_cards c on c.id = s.card_id join l on s.race_date between l.starts_on and l.ends_on join m on m.u = s.user_id
         where not s.held and (l.track is null or lower(btrim(c.track)) = lower(btrim(l.track))) and (l.discipline is null or lower(c.discipline) = lower(btrim(l.discipline)))
         group by s.user_id, s.race_date)
  select m.u, horsegpt.safe_name(m.u), (select h.handle from horsegpt.member_handles(array[m.u]) h), m.u = (select auth.uid()), m.j, d.race_date, coalesce(d.pts, 0), coalesce(d.wins, 0), d.safe
    from m left join d on d.u = m.u order by m.j, m.u, d.race_date limit 20000;
$$;
create or replace function horsegpt.race_league_list(p_mine boolean default false)
returns table (id uuid, group_id uuid, slug text, name text, about text, kind text, game text, starts_on date, ends_on date, track text, discipline text, fan_kind text, fan_name text, members integer, joined boolean, join_rule text)
language sql stable security definer set search_path = '' as $$
  select l.id, g.id, g.slug, g.name, g.about, l.kind, l.game, l.starts_on, l.ends_on, l.track, l.discipline, l.fan_kind, l.fan_name,
         (select count(*)::int from horsegpt.group_members m where m.group_id = g.id and m.status = 'active'), horsegpt.in_group(g.id), g.join_rule
    from horsegpt.race_leagues l join horsegpt.groups g on g.id = l.group_id
   where horsegpt.group_visible(g.id) and (horsegpt.in_group(g.id) = p_mine) and (p_mine or (g.visibility = 'members' and coalesce(l.ends_on, current_date) >= current_date))
     and horsegpt.flag_on(case when l.kind = 'league' then 'race_leagues' else 'race_clubs' end)
   order by l.starts_on desc nulls last, g.name limit 200;
$$;
revoke all on function horsegpt.race_league_start(text, text, text, boolean, text, date, date, integer, text, text, text, text, uuid), horsegpt.race_league_days(uuid), horsegpt.race_league_list(boolean) from public, anon, authenticated;
grant execute on function horsegpt.race_league_start(text, text, text, boolean, text, date, date, integer, text, text, text, text, uuid), horsegpt.race_league_days(uuid), horsegpt.race_league_list(boolean) to authenticated, service_role;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('race_leagues', 'id', '{id}', 'organization', 'race_league', null, null, 'created_by', 'belongs_to', true, true, 'The game side of a group: a league, a fan club or a watch party, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger race_leagues_node after delete on horsegpt.race_leagues for each row execute function core.sync_node_trigger();
