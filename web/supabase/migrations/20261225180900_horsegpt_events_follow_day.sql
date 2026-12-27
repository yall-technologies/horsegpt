-- Following an arena or a yearly show, notices for the draw and for being up soon, friends' stalls, a season budget, and a member's shows in their private calendar link.
-- Additive. Undo: supabase/undo/UNDO_20261225180900_horsegpt_events_follow_day.sql
create table if not exists horsegpt.event_follows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('place', 'series')),
  venue_id uuid references horsegpt.event_venues (id) on delete cascade,
  series_key text check (char_length(series_key) <= 160),
  label text not null check (char_length(label) <= 160),
  created_at timestamptz not null default now(),
  check ((kind = 'place') = (venue_id is not null) and (kind = 'series') = (series_key is not null))
);
create unique index if not exists event_follows_once_idx on horsegpt.event_follows (user_id, kind, (coalesce(venue_id::text, series_key)));
create index if not exists event_follows_venue_idx on horsegpt.event_follows (venue_id) where venue_id is not null;
create index if not exists event_follows_series_idx on horsegpt.event_follows (series_key) where series_key is not null;
comment on table horsegpt.event_follows is 'Arenas and yearly shows a member follows, told when a new event is posted.';

create table if not exists horsegpt.event_season_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  year integer not null check (year between 2000 and 2100),
  budget_cents bigint not null check (budget_cents between 1 and 100000000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, year)
);
comment on table horsegpt.event_season_budgets is 'What a member plans to spend on entries in a year. Only they see it.';
alter table horsegpt.event_follows enable row level security; alter table horsegpt.event_follows force row level security;
alter table horsegpt.event_season_budgets enable row level security; alter table horsegpt.event_season_budgets force row level security;
create policy event_follows_mine on horsegpt.event_follows for select to authenticated using (user_id = (select auth.uid()));
create policy event_follows_drop on horsegpt.event_follows for delete to authenticated using (user_id = (select auth.uid()));
create policy event_season_budgets_mine on horsegpt.event_season_budgets for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and (select horsegpt.is_member()));
revoke all on horsegpt.event_follows, horsegpt.event_season_budgets from public, anon, authenticated;
grant select, delete on horsegpt.event_follows, horsegpt.event_season_budgets to authenticated;
grant insert (year, budget_cents), update (year, budget_cents, updated_at) on horsegpt.event_season_budgets to authenticated;
grant select, insert, update, delete on horsegpt.event_follows, horsegpt.event_season_budgets to service_role;

create or replace function horsegpt.event_follow_set(p_event uuid, p_kind text, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); e record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select x.name, x.venue, x.venue_id, horsegpt.event_name_key(x.name) key into e from horsegpt.events x where x.id = p_event and horsegpt.can_view_event(x.id);
  if not found or p_kind not in ('place', 'series') or (p_kind = 'place' and e.venue_id is null) or (p_kind = 'series' and coalesce(e.key, '') = '') then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if not p_on then
    delete from horsegpt.event_follows f where f.user_id = v_me and f.kind = p_kind and (f.venue_id = e.venue_id or f.series_key = e.key);
    return;
  end if;
  if (select count(*) from horsegpt.event_follows f where f.user_id = v_me) >= horsegpt.setting_int('event_follows_max') then raise exception 'HG_TOO_MANY: %', horsegpt.setting_int('event_follows_max') using errcode = '22023'; end if;
  insert into horsegpt.event_follows (user_id, kind, venue_id, series_key, label)
  values (v_me, p_kind, case when p_kind = 'place' then e.venue_id end, case when p_kind = 'series' then left(e.key, 160) end, left(case when p_kind = 'place' then coalesce(e.venue, e.name) else e.name end, 160)) on conflict do nothing;
end $$;
create or replace function horsegpt.my_event_follow(p_event uuid)
returns table (place boolean, series boolean) language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.event_follows f where f.user_id = (select auth.uid()) and f.venue_id = e.venue_id),
         exists (select 1 from horsegpt.event_follows f where f.user_id = (select auth.uid()) and f.series_key = left(horsegpt.event_name_key(e.name), 160))
    from horsegpt.events e where e.id = p_event and horsegpt.can_view_event(e.id);
$$;

-- The timed job's second half: a new event at a followed arena or in a followed yearly show.
create or replace function horsegpt.event_follow_notices_run()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer := 0; r record;
begin
  if not horsegpt.flag_on('event_alerts') then return 0; end if;
  for r in select f.user_id, f.kind, f.label, e.id, e.name, e.slug from horsegpt.event_follows f
             join horsegpt.events e on (e.venue_id = f.venue_id or (f.series_key is not null and left(horsegpt.event_name_key(e.name), 160) = f.series_key))
            where e.status = 'published' and e.hidden_at is null and e.starts_on >= current_date and e.created_at > greatest(f.created_at, now() - interval '7 days') and (e.source_key is null or horsegpt.flag_on('events_outside_on'))
              and not exists (select 1 from horsegpt.event_notices t where t.user_id = f.user_id and t.about in (e.id::text, 'place:' || e.id, 'series:' || e.id) and t.kind in ('match', 'producer'))
            order by e.starts_on limit horsegpt.setting_int('event_alerts_batch') loop
    v_n := v_n + horsegpt.event_tell(r.user_id, r.kind, r.id::text, r.id, case when r.kind = 'place' then 'New at ' || r.label || ': ' || r.name else r.name || ' is posted' end, null, '/events/' || r.slug);
  end loop;
  return v_n;
end $$;

-- ---------- Show day ----------
create or replace function horsegpt.class_draw_posted()
returns trigger language plpgsql security definer set search_path = '' as $$
declare e record;
begin
  if not horsegpt.flag_on('event_alerts') then return null; end if;
  select x.name, x.slug into e from horsegpt.events x where x.id = new.event_id;
  perform horsegpt.event_tell(u.uid, 'draw', new.id::text, new.event_id, 'The draw is up: ' || new.name, e.name, '/events/' || e.slug || '#live')
     from (select n.entrant_id uid from horsegpt.entries n where n.class_id = new.id and n.entrant_id is not null and n.status not in ('scratched', 'cancelled')
           union select w.owner_id from horsegpt.watches w where w.event_id = new.event_id and 'draw' = any (w.alert_kinds)) u;
  return null;
end $$;
create trigger classes_draw_posted after update of status on horsegpt.classes for each row when (new.status = 'drawn' and old.status is distinct from 'drawn') execute function horsegpt.class_draw_posted();

create or replace function horsegpt.class_up_next_tell()
returns trigger language plpgsql security definer set search_path = '' as $$
declare e record;
begin
  if not horsegpt.flag_on('event_alerts') or new.entry_id is null then return null; end if;
  select x.name, x.slug, c.name class_name into e from horsegpt.events x join horsegpt.classes c on c.id = new.class_id where x.id = new.event_id
     and x.starts_on <= current_date + 1 and coalesce(x.ends_on, x.starts_on) >= current_date - 1; -- results typed in after the show call nobody to the gate
  if not found then return null; end if;
  perform horsegpt.event_tell(u.uid, 'up_next', w.id::text, new.event_id, case when w.rn = 1 then 'You''re up now: ' else (w.rn - 1) || ' ahead of you: ' end || e.class_name, coalesce(w.horse_name, 'Your horse') || ' at ' || e.name, '/events/' || e.slug || '#live')
     from (select n.id, n.entrant_id, n.animal_id, n.horse_name, row_number() over (order by n.draw_position) rn from horsegpt.entries n
            where n.class_id = new.class_id and n.status not in ('scratched', 'cancelled') and n.draw_position is not null
              and not exists (select 1 from horsegpt.results r where r.entry_id = n.id and r.status in ('unofficial', 'official', 'corrected'))) w
     cross join lateral (select w.entrant_id uid where w.entrant_id is not null union select h.owner_id from horsegpt.watches h where h.animal_id = w.animal_id and 'up_next' = any (h.alert_kinds)) u
    where w.rn <= horsegpt.setting_int('event_up_next_riders');
  return null;
end $$;
create trigger results_up_next after insert on horsegpt.results for each row execute function horsegpt.class_up_next_tell();

-- Friends with a stall at this show, by the same rule as who is going.
create or replace function horsegpt.event_stall_friends(p_event uuid)
returns table (user_id uuid, name text, stalls text) language sql stable security definer set search_path = '' as $$
  select f.user_id, f.name, string_agg(distinct b.stall_label, ', ') from horsegpt.event_friends(array[p_event]) f
    join horsegpt.stall_bookings b on b.event_id = p_event and b.owner_id = f.user_id and b.kind = 'stall' and b.status <> 'cancelled' where horsegpt.can_view_event(p_event) group by 1, 2 order by 2;
$$;

-- A member's shows for their private calendar link: ride times, days they entered or are going, and entries made elsewhere.
create or replace function horsegpt.calendar_feed_shows(p_token text)
returns table (uid text, title text, description text, starts_at timestamptz, ends_at timestamptz, all_day boolean, area_name text, status text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_user uuid;
begin
  select f.user_id into v_user from horsegpt.calendar_feeds f where f.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') and f.revoked_at is null
     and f.barn_id is null and f.animal_ids is null and f.areas is null; -- a link made for one barn, horse or area stays that
  if v_user is null or not horsegpt._active(v_user) then return; end if;
  return query
    select 'show-' || e.id::text, e.name, concat_ws(', ', e.venue, e.city, e.state), e.starts_on::timestamp at time zone 'UTC', coalesce(e.ends_on, e.starts_on)::timestamp at time zone 'UTC', true, 'Shows'::text, 'open'::text
      from horsegpt.events e where e.status not in ('draft', 'cancelled') and e.starts_on > current_date - 30 and e.starts_on < current_date + 365
       and (exists (select 1 from horsegpt.entries n where n.event_id = e.id and n.entrant_id = v_user and n.status not in ('scratched', 'cancelled')) or exists (select 1 from horsegpt.event_rsvps g where g.event_id = e.id and g.user_id = v_user and g.status = 'going'))
    union all
    select 'ride-' || n.id::text, 'Ride: ' || c.name || ' at ' || e.name, concat_ws(', ', n.horse_name, 'draw ' || n.draw_position, 'back ' || n.back_number), n.ride_at, null, false, 'Shows', 'open'
      from horsegpt.entries n join horsegpt.events e on e.id = n.event_id join horsegpt.classes c on c.id = n.class_id
     where n.entrant_id = v_user and n.ride_at > now() - interval '30 days' and n.status not in ('scratched', 'cancelled')
    union all
    select 'own-' || o.id::text, o.event_name || coalesce(': ' || o.class_name, ''), concat_ws(', ', o.horse_name, o.place), coalesce(o.run_at, o.starts_on::timestamp at time zone 'UTC'), null, o.run_at is null, 'Shows', 'open'
      from horsegpt.outside_entries o where o.user_id = v_user and o.starts_on > current_date - 30 and o.status not in ('scratched', 'cancelled')
    order by 4 limit 1000;
end $$;

revoke all on function horsegpt.event_follow_set(uuid, text, boolean), horsegpt.my_event_follow(uuid), horsegpt.event_follow_notices_run(), horsegpt.class_draw_posted(), horsegpt.class_up_next_tell(), horsegpt.event_stall_friends(uuid), horsegpt.calendar_feed_shows(text) from public, anon, authenticated;
grant execute on function horsegpt.event_follow_set(uuid, text, boolean), horsegpt.my_event_follow(uuid), horsegpt.event_stall_friends(uuid) to authenticated;
grant execute on function horsegpt.event_follow_notices_run(), horsegpt.calendar_feed_shows(text) to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('event_follows', 'id', '{id}', 'crm_subscription_consent', 'event_follow', null, 'label', 'user_id', 'belongs_to', true, true, 'A followed arena or yearly show, made a node when first looked up'),
  ('event_season_budgets', 'id', '{id}', 'financial_ledger_entry', 'event_season_budget', null, null, 'user_id', 'belongs_to', true, true, 'A member''s budget for a season, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger event_follows_node after delete on horsegpt.event_follows for each row execute function core.sync_node_trigger();
create trigger event_season_budgets_node after delete on horsegpt.event_season_budgets for each row execute function core.sync_node_trigger();
