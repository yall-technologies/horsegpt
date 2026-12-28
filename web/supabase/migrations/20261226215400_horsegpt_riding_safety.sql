-- Check-in limits from Admin, a linked parent always told for a rider under 18, more time on a check-in, and live location links. Additive.
-- Undo: supabase/undo/UNDO_20261226215400_horsegpt_riding_safety.sql
-- The people told on a check-in: who the rider picked, plus every linked parent when the rider is under 18.
create or replace function horsegpt._parents_of(p_minor uuid)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct pl.user_id), '{}') from horsegpt_lockbox.links ml
  join horsegpt_lockbox.guardian_links g on g.minor_link = ml.link_id and g.approved_at is not null and g.ended_at is null
  join horsegpt_lockbox.links pl on pl.link_id = g.guardian_link
  where ml.user_id = p_minor and horsegpt.is_minor_account(p_minor) and horsegpt._active(pl.user_id);
$$;

create or replace function horsegpt.safety_start(p_expected_back timestamptz, p_watchers uuid[], p_animal uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); w uuid; v_id uuid; v_all uuid[];
  v_hours int := horsegpt.setting_int('ride_checkin_max_hours', 48);
  v_most int := least(horsegpt.setting_int('ride_checkin_max_people', 10), 10);
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_expected_back is null or p_expected_back <= now() or p_expected_back > now() + make_interval(hours => v_hours) then
    raise exception 'HG_TIME: % hours at most', v_hours using errcode = '22023';
  end if;
  -- A parent who blocked the rider can't be told, and must not stop the rider from telling someone else.
  select coalesce(array_agg(distinct x), '{}') into v_all from (
    select unnest(coalesce(p_watchers, '{}')) x union
    select t.x from unnest(horsegpt._parents_of(v_me)) t(x) where not exists (select 1 from horsegpt.blocks b where b.blocker = t.x and b.blocked = v_me)) p;
  if cardinality(v_all) not between 1 and v_most then
    raise exception 'HG_WATCHERS: % people at most', v_most using errcode = '22023';
  end if;
  if p_animal is not null and not horsegpt.can_see_horse(p_animal, 'training') then raise exception 'HG_NOT_FOUND: no such horse' using errcode = '42501'; end if;
  foreach w in array v_all loop
    if w = v_me or not horsegpt._active(w) or exists (select 1 from horsegpt.blocks b where b.blocker = w and b.blocked = v_me) then
      raise exception 'HG_WATCHERS: pick members who can be told' using errcode = '22023';
    end if;
  end loop;
  -- One at a time: an older one left open (another phone, a lost sign-in) would tell people the rider is late. A call for help stays open until it is answered.
  update horsegpt_lockbox.safety_checkins set status = 'done', ended_at = now() where user_id = v_me and status in ('active', 'overdue');
  insert into horsegpt_lockbox.safety_checkins (user_id, animal_id, expected_back_at, watcher_ids)
  values (v_me, p_animal, p_expected_back, v_all) returning id into v_id;
  return v_id;
end $$;

-- Back later than planned: moves the time on an open check-in and takes back an overdue mark.
create or replace function horsegpt.safety_extend(p_id uuid, p_expected_back timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare v_hours int := horsegpt.setting_int('ride_checkin_max_hours', 48);
begin
  if p_expected_back is null or p_expected_back <= now() or p_expected_back > now() + make_interval(hours => v_hours) then
    raise exception 'HG_TIME: % hours at most', v_hours using errcode = '22023';
  end if;
  update horsegpt_lockbox.safety_checkins set expected_back_at = p_expected_back, status = 'active'
   where id = p_id and user_id = (select auth.uid()) and status in ('active', 'overdue');
  if not found then raise exception 'HG_NOT_FOUND: no open check-in' using errcode = '42501'; end if;
end $$;

create table horsegpt.ride_live_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  token text not null unique check (token ~ '^[0-9a-f]{64}$'),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  stopped_at timestamptz,
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  seen_at timestamptz,
  battery smallint check (battery between 0 and 100)
);
comment on table horsegpt.ride_live_links is 'A link that shows where a rider is right now, for the people they send it to. It stops at its end time or when the rider stops it.';
alter table horsegpt.ride_live_links enable row level security;
alter table horsegpt.ride_live_links force row level security;
create policy ride_live_links_select on horsegpt.ride_live_links for select to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.ride_live_links from public, anon, authenticated;
grant select on horsegpt.ride_live_links to authenticated;
grant all on horsegpt.ride_live_links to service_role;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('ride_live_links', 'id', '{id}', 'smart_link_campaign', 'ride_live_link', null, null, 'user_id', 'created_by', true, true, 'Live location links riders started')
on conflict (home_table) do nothing;
create trigger ride_live_links_node after delete on horsegpt.ride_live_links for each row execute function core.sync_node_trigger();
create index ride_live_links_user_idx on horsegpt.ride_live_links (user_id, started_at desc);

create or replace function horsegpt.live_link_start(p_animal uuid default null)
returns table (id uuid, token text, expires_at timestamptz) language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not coalesce((select f.enabled from horsegpt.feature_flags f where f.key = 'ride_live_link'), false) then raise exception 'HG_OFF: live links are off' using errcode = '22023'; end if;
  if p_animal is not null and not horsegpt.can_see_horse(p_animal, 'training') then raise exception 'HG_NOT_FOUND: no such horse' using errcode = '42501'; end if;
  update horsegpt.ride_live_links k set stopped_at = now(), lat = null, lng = null where k.user_id = v_me and k.stopped_at is null;
  return query insert into horsegpt.ride_live_links (user_id, animal_id, token, expires_at)
    values (v_me, p_animal, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), now() + make_interval(hours => horsegpt.setting_int('ride_live_link_hours', 12)))
    returning ride_live_links.id, ride_live_links.token, ride_live_links.expires_at;
end $$;

create or replace function horsegpt.live_link_ping(p_lat double precision, p_lng double precision, p_battery integer default null)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.ride_live_links set lat = p_lat, lng = p_lng, seen_at = now(), battery = least(greatest(p_battery, 0), 100)::smallint
   where user_id = (select auth.uid()) and stopped_at is null and expires_at > now();
  return found;
end $$;

create or replace function horsegpt.live_link_stop()
returns void language sql security definer set search_path = '' as $$
  update horsegpt.ride_live_links set stopped_at = now(), lat = null, lng = null where user_id = (select auth.uid()) and stopped_at is null;
$$;

-- Live links that are on right now for the young riders I'm the linked parent of.
create or replace function horsegpt.live_links_watching()
returns table (id uuid, rider_name text, token text, started_at timestamptz, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select k.id, a.first_name || ' ' || left(a.last_name, 1) || '.', k.token, k.started_at, k.expires_at
  from horsegpt.ride_live_links k join horsegpt.accounts a on a.user_id = k.user_id
  where horsegpt.is_member() and k.stopped_at is null and k.expires_at > now() and horsegpt.guardian_teen_link(k.user_id) is not null
    and horsegpt._active(k.user_id) and not horsegpt.blocked_either(k.user_id)
    and coalesce((select f.enabled from horsegpt.feature_flags f where f.key = 'ride_live_link'), false)
  order by k.started_at desc;
$$;

-- Late riders: marks them, and tells the people watching every time, also when the rider asked for more time and is late again. Clears the last place on links that ran out.
create or replace function horsegpt_lockbox.safety_tick()
returns integer language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update horsegpt.ride_live_links set lat = null, lng = null where expires_at < now() and lat is not null;
  with o as (
    update horsegpt_lockbox.safety_checkins set status = 'overdue', alerted_at = now()
     where status = 'active' and expected_back_at < now()
    returning id, user_id, watcher_ids)
  insert into horsegpt.care_notifications (user_id, kind, channel, ref_id, title, due_at, status, marked_due_at)
  select w, 'safety', ch, o.id,
         left((select a.first_name || ' ' || left(a.last_name, 1) || '.' from horsegpt.accounts a where a.user_id = o.user_id)
              || ' is not back from their ride yet', 300), now(), 'due', now()
  from o cross join unnest(o.watcher_ids) w cross join (values ('app'), ('email')) v(ch)
  where ch = 'app' or coalesce((select p.email from horsegpt.care_notification_prefs p where p.user_id = w and p.kind = 'safety'), true)
  on conflict (user_id, kind, ref_id, channel) where ref_id is not null do update set status = 'due', due_at = now(), marked_due_at = now(), title = excluded.title;
  get diagnostics n = row_count;
  return n;
end $$;

-- Check-ins I'm watching: every one still open, however long it runs, and finished ones for two days.
create or replace function horsegpt.safety_watching()
returns table (id uuid, rider_name text, animal_name text, expected_back_at timestamptz, status text, last_lat double precision, last_lng double precision, last_seen_at timestamptz, started_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, a.first_name || ' ' || left(a.last_name, 1) || '.',
         (select coalesce(an.barn_name, an.name) from horsegpt.animals an where an.id = c.animal_id),
         c.expected_back_at, c.status,
         case when c.status in ('active', 'overdue', 'alert') then c.last_lat end,
         case when c.status in ('active', 'overdue', 'alert') then c.last_lng end,
         c.last_seen_at, c.started_at
  from horsegpt_lockbox.safety_checkins c join horsegpt.accounts a on a.user_id = c.user_id
  where (select auth.uid()) = any (c.watcher_ids) and horsegpt.is_member()
    and (c.status in ('active', 'overdue', 'alert') or c.started_at > now() - interval '2 days')
  order by c.started_at desc;
$$;

-- What someone with the link sees. No row: wrong, ended, or not for them. A rider under 18 is shown only to a signed-in linked parent
-- or someone they are connected to, never to whoever holds the link.
create or replace function horsegpt.live_link_read(p_token text)
returns table (rider_name text, horse_name text, lat double precision, lng double precision, seen_at timestamptz, battery smallint, started_at timestamptz, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.first_name || ' ' || left(a.last_name, 1) || '.', (select coalesce(n.barn_name, n.name) from horsegpt.animals n where n.id = k.animal_id and (n.owner_id = k.user_id or n.visibility = 'members')),
         k.lat, k.lng, k.seen_at, k.battery, k.started_at, k.expires_at
  from horsegpt.ride_live_links k join horsegpt.accounts a on a.user_id = k.user_id
  where k.token = p_token and k.stopped_at is null and k.expires_at > now() and horsegpt._active(k.user_id)
    and coalesce((select f.enabled from horsegpt.feature_flags f where f.key = 'ride_live_link'), false)
    and not coalesce(horsegpt.blocked_either(k.user_id), false)
    and (not horsegpt.is_minor_account(k.user_id) or k.user_id = (select auth.uid())
         or (select auth.uid()) = any (horsegpt._parents_of(k.user_id)) or coalesce(horsegpt.is_connected((select auth.uid()), k.user_id), false));
$$;

revoke all on function horsegpt._parents_of(uuid), horsegpt.safety_start(timestamptz, uuid[], uuid), horsegpt.safety_extend(uuid, timestamptz), horsegpt.live_link_start(uuid),
  horsegpt.live_link_ping(double precision, double precision, integer), horsegpt.live_link_stop(), horsegpt.live_links_watching(), horsegpt.live_link_read(text) from public, anon, authenticated;
grant execute on function horsegpt.safety_start(timestamptz, uuid[], uuid), horsegpt.safety_extend(uuid, timestamptz), horsegpt.live_link_start(uuid),
  horsegpt.live_link_ping(double precision, double precision, integer), horsegpt.live_link_stop(), horsegpt.live_links_watching() to authenticated;
grant execute on function horsegpt.live_link_read(text) to anon, authenticated;
