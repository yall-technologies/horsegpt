-- Race picks: post times, picks that really close at post time, other members' picks hidden until then, and races made from the classes of real shows.
-- Adds columns and tables. Changes no saved race and no saved pick.
-- Undo: web/supabase/undo/UNDO_20261226157010_horsegpt_race_cards_and_shows.sql
alter table horsegpt.race_cards
  add column discipline text not null default 'racing' check (char_length(discipline) between 2 and 60),
  add column starts_at timestamptz,
  add column tz text not null default 'America/Chicago' check (char_length(tz) between 1 and 60),
  add column source text not null default 'typed' check (source in ('typed', 'show')),
  add column event_id uuid references horsegpt.events (id) on delete cascade,
  add column class_id uuid references horsegpt.classes (id) on delete cascade,
  add column go_round integer not null default 1 check (go_round between 1 and 10),
  add column stream_url text check (stream_url is null or (stream_url ~ '^https://[^[:space:]]+$' and char_length(stream_url) <= 500)),
  add column replay_url text check (replay_url is null or (replay_url ~ '^https://[^[:space:]]+$' and char_length(replay_url) <= 500)),
  add column rules jsonb,
  add column results_by uuid references auth.users (id) on delete set null,
  add column soon_told_at timestamptz,
  add constraint race_cards_show_link check ((source = 'show') = (class_id is not null) and (class_id is null) = (event_id is null));
create unique index race_cards_class_idx on horsegpt.race_cards (class_id, go_round) where class_id is not null;
create index race_cards_event_idx on horsegpt.race_cards (event_id) where event_id is not null;
create index race_cards_starts_idx on horsegpt.race_cards (starts_at) where status = 'open';
create index race_cards_results_by_idx on horsegpt.race_cards (results_by) where results_by is not null;

alter table horsegpt.race_entries add column show_entry_id uuid references horsegpt.entries (id) on delete set null;
create unique index race_entries_show_idx on horsegpt.race_entries (card_id, show_entry_id) where show_entry_id is not null;
create index race_entries_show_entry_idx on horsegpt.race_entries (show_entry_id) where show_entry_id is not null;

alter table horsegpt.race_picks
  add column best boolean not null default false,
  add column best_day date,
  add constraint race_picks_best check (best = (best_day is not null));
create unique index race_picks_best_idx on horsegpt.race_picks (user_id, best_day) where best_day is not null;

create table horsegpt.race_players (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  id uuid not null unique default gen_random_uuid(),
  shows text not null default 'members' check (shows in ('members', 'friends', 'only_me')),
  hide_results boolean not null default false,
  tell_scored boolean not null default true,
  tell_scratched boolean not null default true,
  tell_entered boolean not null default true,
  tell_soon boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger race_players_touch before update on horsegpt.race_players for each row execute function horsegpt.touch_updated_at();
alter table horsegpt.race_players enable row level security;
alter table horsegpt.race_players force row level security;
create policy race_players_mine on horsegpt.race_players for select to authenticated using (user_id = (select auth.uid()));
create policy race_players_add on horsegpt.race_players for insert to authenticated with check (user_id = (select auth.uid()) and horsegpt.is_member());
create policy race_players_change on horsegpt.race_players for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on horsegpt.race_players from public, anon, authenticated;
grant select on horsegpt.race_players to authenticated;
grant insert (user_id, shows, hide_results, tell_scored, tell_scratched, tell_entered, tell_soon) on horsegpt.race_players to authenticated;
grant update (user_id, shows, hide_results, tell_scored, tell_scratched, tell_entered, tell_soon) on horsegpt.race_players to authenticated;
grant all on horsegpt.race_players to service_role;

-- The time zone a race's or a league's days are counted in: the one given, or Central time when that isn't a real one.
-- Only place names (and UTC): Postgres also knows names a phone or browser can't read, like Factory or posix/America/Chicago.
create or replace function horsegpt.race_tz(p_tz text)
returns text language sql stable set search_path = '' as $$
  select coalesce((select z.name from pg_catalog.pg_timezone_names z where z.name = p_tz
    and (z.name = 'UTC' or z.name ~ '^(Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Canada|Etc|Europe|Indian|Pacific|US)/')), 'America/Chicago');
$$;
-- The day it is there now. The server's own day turns over in the early evening in America, so no race day and no league day goes by it.
create or replace function horsegpt.race_today(p_tz text)
returns date language sql stable set search_path = '' as $$ select (now() at time zone p_tz)::date; $$;
revoke all on function horsegpt.race_tz(text), horsegpt.race_today(text) from public, anon;
grant execute on function horsegpt.race_tz(text), horsegpt.race_today(text) to authenticated, service_role;

-- When picks close: post time less the minutes Admin sets. A race with no post time stays open until noon UTC the day after, or until its results are in.
create or replace function horsegpt.race_closes_at(p_starts timestamptz, p_day date)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select case when p_starts is not null then p_starts - make_interval(mins => horsegpt.setting_int('race_lock_minutes', 0))
              else ((p_day + 1)::timestamp + interval '12 hours') at time zone 'UTC' end;
$$;
create or replace function horsegpt.race_closed(p_card uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select c.status <> 'open' or now() >= horsegpt.race_closes_at(c.starts_at, c.race_date)
                     from horsegpt.race_cards c where c.id = p_card), true);
$$;

-- Who may see how a member plays: everybody, friends (two members who follow each other), or nobody. A linked parent always may.
create or replace function horsegpt.race_parent_of(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and horsegpt.is_linked_parent((select auth.uid()), p_user);
$$;
create or replace function horsegpt.race_player_open(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user = (select auth.uid()) or horsegpt.race_parent_of(p_user)
    or (horsegpt.is_member() and horsegpt.account_active(p_user) and not horsegpt.blocked_either(p_user) and horsegpt.test_row_visible(p_user)
        and case coalesce((select rp.shows from horsegpt.race_players rp where rp.user_id = p_user), 'members')
              when 'members' then true when 'friends' then horsegpt.are_friends((select auth.uid()), p_user) else false end);
$$;
-- A race from a show follows the show: once the show, class or rider is hidden, so is the race or the line.
create or replace function horsegpt.race_class_ok(p_class uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.classes c where c.id = p_class and c.show_on_horsegpt and c.revoked_at is null
                   and not horsegpt.is_suppressed('event', c.event_id::text) and horsegpt.can_view_event(c.event_id));
$$;
-- The same question asked by a race's id, for what hangs on a race: its lines, picks and points.
create or replace function horsegpt.race_card_shown(p_card uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.race_cards c where c.id = p_card and (c.class_id is null or horsegpt.race_class_ok(c.class_id)));
$$;
create or replace function horsegpt.race_pick_open(p_card uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user = (select auth.uid()) or horsegpt.race_parent_of(p_user)
    or ((horsegpt.race_closed(p_card) or coalesce((select s.value = 'false'::jsonb from horsegpt.system_settings s where s.key = 'race_picks_hidden'), false))
        and horsegpt.race_card_shown(p_card) and horsegpt.race_player_open(p_user));
$$;
create policy race_picks_open on horsegpt.race_picks as restrictive for select to authenticated using (horsegpt.race_pick_open(card_id, user_id));

create or replace function horsegpt.race_line_ok(p_show_entry uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.entries e where e.id = p_show_entry and horsegpt.rider_visible(e.rider_profile_id)
                   and not horsegpt.is_suppressed('horse_name', e.horse_name) and not horsegpt.is_suppressed('rider_name', e.rider_name)
                   and not horsegpt.is_suppressed('rider_profile', e.rider_profile_id::text) and not horsegpt.is_suppressed('animal', e.animal_id::text)
                   and (e.animal_id is null or horsegpt.can_view_animal(e.animal_id)));
$$;
create policy race_cards_show_open on horsegpt.race_cards as restrictive for select to authenticated using (class_id is null or horsegpt.race_class_ok(class_id));
-- A line with no show entry: fine in a typed race unless a name on it was taken down. In a show's race it means the show deleted the entry, so the line goes too.
create or replace function horsegpt.race_typed_ok(p_card uuid, p_horse text, p_jockey text, p_trainer text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.race_cards c where c.id = p_card and c.source = 'typed')
     and not exists (select 1 from horsegpt.suppressions s where (s.target_kind = 'horse_name' and lower(s.value) = lower(p_horse))
                        or (s.target_kind = 'rider_name' and lower(s.value) in (lower(p_jockey), lower(p_trainer))));
$$;
create policy race_entries_show_open on horsegpt.race_entries as restrictive for select to authenticated
  using (case when show_entry_id is null then horsegpt.race_typed_ok(card_id, horse_name, jockey, trainer) else horsegpt.race_card_shown(card_id) and horsegpt.race_line_ok(show_entry_id) end);

create or replace function horsegpt.race_rules_now()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('win', horsegpt.setting_int('race_points_win', 5), 'place', horsegpt.setting_int('race_points_place', 3),
    'show', horsegpt.setting_int('race_points_show', 2), 'exacta', horsegpt.setting_int('race_points_exacta', 10),
    'surprise', horsegpt.setting_int('race_points_longshot', 5), 'surprise_share', horsegpt.setting_int('race_longshot_share', 10),
    'surprise_least', horsegpt.setting_int('race_longshot_least', 5), 'best_times', horsegpt.setting_int('race_best_times', 2),
    'safe_place', horsegpt.setting_int('race_survive_place', 3));
$$;

-- What a member may write on a race. The server's own functions and an account being deleted run as another role and pass.
create or replace function horsegpt.race_adds_left()
returns integer language sql stable security definer set search_path = '' as $$
  select horsegpt.setting_int('race_cards_per_day', 100)
       - (select count(*)::int from horsegpt.race_cards c where c.created_by = (select auth.uid()) and c.created_at > now() - interval '1 day');
$$;
create or replace function horsegpt.race_best_on()
returns boolean language sql stable security definer set search_path = '' as $$ select horsegpt.flag_on('race_best_pick'); $$;
create or replace function horsegpt.race_card_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then
    if tg_op = 'DELETE' then return old; end if;
    if tg_op = 'INSERT' and new.rules is null then new.rules := horsegpt.race_rules_now(); end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if not horsegpt.is_admin() and horsegpt.race_others_picked(old.id) then
      raise exception 'HG_HAS_PICKS: other members picked in this race, so it stays' using errcode = '42501';
    end if;
    return old;
  end if;
  if not (horsegpt.no_bet_links(new.stream_url) and horsegpt.no_bet_links(new.replay_url) and horsegpt.no_bet_links(new.track) and horsegpt.no_bet_links(new.race_type)) then
    raise exception 'HG_BET_LINK: betting sites are not allowed here' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' then
    if horsegpt.race_adds_left() <= 0 then
      raise exception 'HG_RATE_LIMIT: that is all the races for one day; try again tomorrow' using errcode = '54000';
    end if;
    new.source := 'typed'; new.event_id := null; new.class_id := null; new.status := 'open'; new.results_at := null; new.results_by := null;
    new.soon_told_at := null; new.go_round := 1; new.rules := horsegpt.race_rules_now();
    new.tz := horsegpt.race_tz(new.tz); new.created_at := now();
    return new;
  end if;
  if old.source = 'show' then raise exception 'HG_SHOW_RACE: the show runs this one' using errcode = '42501'; end if;
  if (new.source, new.event_id, new.class_id, new.go_round, new.rules, new.results_at, new.results_by, new.created_by, new.soon_told_at, new.tz)
       is distinct from (old.source, old.event_id, old.class_id, old.go_round, old.rules, old.results_at, old.results_by, old.created_by, old.soon_told_at, old.tz)
     or (new.status <> old.status and 'official' in (new.status, old.status)) then
    raise exception 'HG_RACE_FIXED: that part of a race is set by its results' using errcode = '42501';
  end if;
  if (new.track, new.race_date, new.race_no, new.discipline) is distinct from (old.track, old.race_date, old.race_no, old.discipline)
     and horsegpt.race_others_picked(old.id) and not horsegpt.is_admin() then
    raise exception 'HG_HAS_PICKS: members have picked in this race, so its name and day stay' using errcode = '42501';
  end if;
  if (new.race_date <> old.race_date or (new.starts_at, new.status) is distinct from (old.starts_at, old.status) and new.status <> 'closed')
     and horsegpt.race_closed(old.id) and not horsegpt.is_admin() then
    raise exception 'HG_LOCKED: picks closed at post time' using errcode = '42501';
  end if;
  return new;
end $$;
create or replace function horsegpt.race_others_picked(p_card uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.race_picks p where p.card_id = p_card and p.user_id is distinct from (select auth.uid()));
$$;
create trigger race_cards_guard before insert or update or delete on horsegpt.race_cards for each row execute function horsegpt.race_card_guard();
-- When the member who typed a race deletes their account, the race stays if it has results or anybody else picked in it, with nobody's name on it.
-- Without this, everyone's picks and points in that race would go too, and a finished week in a league would change.
alter table horsegpt.race_cards alter column created_by drop not null;
create or replace function horsegpt.race_card_keep()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.created_by is null or exists (select 1 from auth.users u where u.id = old.created_by)
     or old.status <> 'official' and not exists (select 1 from horsegpt.race_picks p where p.card_id = old.id and p.user_id <> old.created_by) then
    return old;
  end if;
  update horsegpt.race_cards set created_by = null, results_by = nullif(results_by, old.created_by) where id = old.id;
  return null;
end $$;
revoke all on function horsegpt.race_card_keep() from public, anon, authenticated;
create trigger race_cards_keep before delete on horsegpt.race_cards for each row execute function horsegpt.race_card_keep();

create or replace function horsegpt.race_entry_guard()
returns trigger language plpgsql set search_path = '' as $$
declare c record;
begin
  if current_user <> 'authenticated' then
    if tg_op = 'DELETE' then return old; end if;
    if tg_op = 'UPDATE' and old.show_entry_id is not null and new.show_entry_id is null and new.finish_pos is null then new.scratched := true; end if;
    return new;
  end if;
  select rc.source, rc.status, horsegpt.race_closed(rc.id) as closed into c from horsegpt.race_cards rc
   where rc.id = case when tg_op = 'DELETE' then old.card_id else new.card_id end;
  if not found then return case when tg_op = 'DELETE' then old else new end; end if;
  if c.source = 'show' then raise exception 'HG_SHOW_RACE: the show runs this one' using errcode = '42501'; end if;
  if tg_op = 'DELETE' then
    if c.closed then raise exception 'HG_LOCKED: picks closed at post time' using errcode = '42501'; end if;
    if horsegpt.race_line_picked(old.id) then raise exception 'HG_HAS_PICKS: a member picked this horse; mark it scratched instead' using errcode = '42501'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if c.closed then raise exception 'HG_LOCKED: picks closed at post time' using errcode = '42501'; end if;
    new.finish_pos := null; new.show_entry_id := null;
    return new;
  end if;
  if (new.card_id, new.finish_pos, new.show_entry_id) is distinct from (old.card_id, old.finish_pos, old.show_entry_id) or c.status = 'official' then
    raise exception 'HG_RACE_FIXED: that part of a race is set by its results' using errcode = '42501';
  end if;
  if (new.horse_name, new.program_no) is distinct from (old.horse_name, old.program_no) and (c.closed or horsegpt.race_line_picked(old.id)) then
    raise exception 'HG_HAS_PICKS: a member picked this horse, so its name stays' using errcode = '42501';
  end if;
  return new;
end $$;
-- Asked by the guard above when whoever added the race takes a horse out or renames it. Nobody else gets an answer.
create or replace function horsegpt.race_line_picked(p_entry uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select exists (select 1 from horsegpt.race_picks p where p.card_id = e.card_id and e.id in (p.win_entry, p.place_entry, p.show_entry, p.exacta_first, p.exacta_second))
            from horsegpt.race_entries e join horsegpt.race_cards c on c.id = e.card_id
           where e.id = p_entry and horsegpt.race_on() and (c.created_by = (select auth.uid()) or horsegpt.is_admin()));
$$;
create trigger race_entries_guard before insert or update or delete on horsegpt.race_entries for each row execute function horsegpt.race_entry_guard();

create or replace function horsegpt.race_pick_check()
returns trigger language plpgsql set search_path = '' as $$
declare v_day date;
begin
  if exists (
    select 1 from unnest(array[new.win_entry, new.place_entry, new.show_entry, new.exacta_first, new.exacta_second]) e(id)
    where e.id is not null and not exists (select 1 from horsegpt.race_entries r where r.id = e.id and r.card_id = new.card_id)
  ) then
    raise exception 'HG_PICK_ENTRY: every pick must be a horse in this race' using errcode = '23514';
  end if;
  if current_user <> 'authenticated' then return new; end if;
  if tg_op = 'UPDATE' and (new.card_id, new.user_id) is distinct from (old.card_id, old.user_id) then
    raise exception 'HG_RACE_FIXED: a pick stays with its race' using errcode = '42501';
  end if;
  if exists (select 1 from horsegpt.race_cards c where c.id = new.card_id and c.status = 'open') and horsegpt.race_closed(new.card_id) then
    raise exception 'HG_LOCKED: picks closed at post time' using errcode = '42501';
  end if;
  if exists (
    select 1 from horsegpt.race_entries r where r.card_id = new.card_id and r.scratched
      and r.id in (new.win_entry, new.place_entry, new.show_entry, new.exacta_first, new.exacta_second)) then
    raise exception 'HG_PICK_SCRATCHED: that horse is scratched' using errcode = '23514';
  end if;
  if not horsegpt.no_bet_links(new.note) then raise exception 'HG_BET_LINK: betting sites are not allowed here' using errcode = '22023'; end if;
  new.best_day := null;
  if new.best and not horsegpt.race_best_on() then new.best := false; end if;
  if new.best then
    if new.win_entry is null then raise exception 'HG_BEST_WIN: your best pick needs a winner' using errcode = '22023'; end if;
    select c.race_date into v_day from horsegpt.race_cards c where c.id = new.card_id;
    if exists (select 1 from horsegpt.race_picks p where p.user_id = new.user_id and p.best_day = v_day and p.card_id <> new.card_id and horsegpt.race_closed(p.card_id)) then
      raise exception 'HG_BEST_USED: your best pick for that day already ran' using errcode = '42501';
    end if;
    update horsegpt.race_picks p set best = false where p.user_id = new.user_id and p.best_day = v_day and p.card_id <> new.card_id;
    new.best_day := v_day;
  end if;
  return new;
end $$;

-- Leaving a race: only while picks are open.
create or replace function horsegpt.race_pick_leave()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and horsegpt.race_closed(old.card_id) then
    raise exception 'HG_LOCKED: picks closed at post time' using errcode = '42501';
  end if;
  return old;
end $$;
create trigger race_picks_leave before delete on horsegpt.race_picks for each row execute function horsegpt.race_pick_leave();

-- One horse's share of the winner picks, shown once the race is closed. Before that only how many members picked.
create or replace function horsegpt.race_pick_shares(p_card uuid)
returns table (entry_id uuid, picks integer, total integer) language sql stable security definer set search_path = '' as $$
  with ok as (select c.id from horsegpt.race_cards c where c.id = p_card and horsegpt.is_member() and horsegpt.race_on() and (c.class_id is null or horsegpt.race_class_ok(c.class_id))),
  shown as (select p.win_entry from horsegpt.race_picks p join ok on ok.id = p.card_id where horsegpt.test_row_visible(p.user_id)),
  t as (select count(*)::int n from shown),
  w as (select m.win_entry e, count(*)::int n from shown m where m.win_entry is not null group by m.win_entry)
  select null::uuid, null::int, t.n from t
  union all
  select w.e, w.n, (select sum(x.n)::int from w x) from w where horsegpt.race_closed(p_card);
$$;

revoke all on function horsegpt.race_closes_at(timestamptz, date), horsegpt.race_closed(uuid), horsegpt.race_player_open(uuid), horsegpt.race_parent_of(uuid), horsegpt.race_pick_open(uuid, uuid),
  horsegpt.race_class_ok(uuid), horsegpt.race_card_shown(uuid), horsegpt.race_line_ok(uuid), horsegpt.race_typed_ok(uuid, text, text, text), horsegpt.race_rules_now(), horsegpt.race_adds_left(), horsegpt.race_best_on(), horsegpt.race_card_guard(), horsegpt.race_others_picked(uuid),
  horsegpt.race_entry_guard(), horsegpt.race_line_picked(uuid), horsegpt.race_pick_leave(), horsegpt.race_pick_shares(uuid) from public, anon, authenticated;
grant execute on function horsegpt.race_closes_at(timestamptz, date), horsegpt.race_closed(uuid), horsegpt.race_player_open(uuid), horsegpt.race_parent_of(uuid), horsegpt.race_pick_open(uuid, uuid),
  horsegpt.race_class_ok(uuid), horsegpt.race_card_shown(uuid), horsegpt.race_line_ok(uuid), horsegpt.race_typed_ok(uuid, text, text, text), horsegpt.race_rules_now(), horsegpt.race_adds_left(), horsegpt.race_best_on(), horsegpt.race_others_picked(uuid),
  horsegpt.race_line_picked(uuid), horsegpt.race_pick_shares(uuid) to authenticated, service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('race_players', 'id', '{id}', 'person', 'race_player', null, null, 'user_id', 'belongs_to', true, true, 'How a member plays race picks, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger race_players_node after delete on horsegpt.race_players for each row execute function core.sync_node_trigger();
