-- Who comes back 1, 7 and 30 days after joining, and who has a first horse (SAAS-118).
-- Keeps one row per member per day the app was opened, and when each member's first horse was added or claimed.
-- Admins read counts only: the report never says who. Changes no saved row.
-- Undo: supabase/undo/UNDO_20261224192000_horsegpt_come_back.sql
create table if not exists horsegpt.member_active_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references horsegpt.accounts (user_id) on delete cascade,
  day date not null,
  unique (user_id, day)
);
create index if not exists member_active_days_day on horsegpt.member_active_days (day);
create table if not exists horsegpt.member_first_horses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references horsegpt.accounts (user_id) on delete cascade,
  first_at timestamptz not null default now(),
  how text not null check (how in ('added', 'claimed'))
);
alter table horsegpt.member_active_days enable row level security;
alter table horsegpt.member_active_days force row level security;
alter table horsegpt.member_first_horses enable row level security;
alter table horsegpt.member_first_horses force row level security;
revoke all on horsegpt.member_active_days, horsegpt.member_first_horses from public, anon, authenticated;
comment on table horsegpt.member_active_days is 'The days each member opened the app, one row a day. No time, place or page. Read only as counts, by admins.';
comment on table horsegpt.member_first_horses is 'When each member first had a horse in the app, and if they added or claimed it.';

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('come_back_days', '"1,7,30"'::jsonb, false, false, 'How many days after joining the Live numbers page looks for members coming back, separated by commas.', 'text', null, null, 40, false, 'Come back days', 'Live numbers', 'days'),
  ('come_back_weeks', '12'::jsonb, false, false, 'How many weeks of new members the Live numbers page shows.', 'integer', 1, 52, null, false, 'Weeks of new members shown', 'Live numbers', 'weeks')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind,
       jsonb_strip_nulls(jsonb_build_object('min', s.min_value, 'max', s.max_value, 'max_length', s.max_length)), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('come_back_days', 'come_back_weeks')
on conflict (key) do nothing;

-- The day it is for the app: the same clock the daily question limit uses.
create or replace function horsegpt.app_day(p_at timestamptz)
returns date language sql stable security definer set search_path = '' as $$
  select (p_at at time zone coalesce(horsegpt.setting('quota_timezone') #>> '{}', 'UTC'))::date
$$;

-- The app was opened today. A second call the same day changes nothing.
create or replace function horsegpt.note_active_day()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt.member_active_days (user_id, day) values ((select auth.uid()), horsegpt.app_day(now()))
  on conflict (user_id, day) do nothing;
end $$;

create or replace function horsegpt.note_first_horse()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into horsegpt.member_first_horses (user_id, how)
  select a.user_id, case when tg_op = 'INSERT' then 'added' else 'claimed' end from horsegpt.accounts a where a.user_id = new.owner_id
  on conflict (user_id) do nothing;
  return null;
end $$;
drop trigger if exists animals_first_horse_added on horsegpt.animals;
create trigger animals_first_horse_added after insert on horsegpt.animals
  for each row when (new.owner_id is not null) execute function horsegpt.note_first_horse();
drop trigger if exists animals_first_horse_claimed on horsegpt.animals;
create trigger animals_first_horse_claimed after update of owner_id on horsegpt.animals
  for each row when (new.owner_id is not null and new.owner_id is distinct from old.owner_id) execute function horsegpt.note_first_horse();

-- Horses already here. One saved before its owner joined was claimed, and that day was never kept, so it counts from today.
insert into horsegpt.member_first_horses (user_id, first_at, how)
select distinct on (h.owner_id) h.owner_id, case when h.created_at >= a.created_at then h.created_at else now() end,
       case when h.created_at >= a.created_at then 'added' else 'claimed' end
  from horsegpt.animals h join horsegpt.accounts a on a.user_id = h.owner_id
 order by h.owner_id, (h.created_at >= a.created_at) desc, h.created_at
on conflict (user_id) do nothing;

-- Counts for admins. A member counts for "day 7" only once day 7 is over and the app was already counting that day.
create or replace function horsegpt.admin_come_back()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := horsegpt.app_day(now());
  v_since date := (select min(d.day) from horsegpt.member_active_days d);
  v_from date := date_trunc('week', v_today)::date - 7 * (coalesce(horsegpt.setting_int('come_back_weeks'), 12) - 1);
  v_days integer[] := (select coalesce(array_agg(distinct btrim(x)::integer order by btrim(x)::integer), '{}')
    from unnest(string_to_array(coalesce(horsegpt.setting('come_back_days') #>> '{}', ''), ',')) x where btrim(x) ~ '^[1-9][0-9]{0,2}$');
  v_out jsonb;
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  with who as materialized (
    select a.user_id, horsegpt.app_day(a.created_at) as joined,
           f.first_at is not null and horsegpt.app_day(f.first_at) <= horsegpt.app_day(a.created_at) + 1 as early_horse,
           f.first_at is not null as horse
      from horsegpt.accounts a left join horsegpt.member_first_horses f on f.user_id = a.user_id
     where not coalesce(a.is_test, false) and not exists (select 1 from horsegpt.admins s where s.user_id = a.user_id)
  ), shown as materialized (
    select w.*, date_trunc('week', w.joined)::date as week from who w where w.joined >= v_from
  ), seen as (
    select s.week, s.early_horse, n.day,
           exists (select 1 from horsegpt.member_active_days d where d.user_id = s.user_id and d.day = s.joined + n.day) as on_day,
           exists (select 1 from horsegpt.member_active_days d where d.user_id = s.user_id and d.day >= s.joined + n.day) as later
      from shown s cross join unnest(v_days) n(day)
     where s.joined + n.day < v_today and s.joined + n.day > v_since
  ), per_week as (
    select e.week, e.day, count(*) as could, count(*) filter (where e.on_day) as on_day, count(*) filter (where e.later) as later from seen e group by 1, 2
  )
  select jsonb_build_object(
    'days', to_jsonb(v_days), 'counted_since', v_since,
    'active', (select jsonb_build_object('today', count(distinct d.user_id) filter (where d.day = v_today),
        'week', count(distinct d.user_id) filter (where d.day > v_today - 7), 'month', count(distinct d.user_id))
      from horsegpt.member_active_days d join who w on w.user_id = d.user_id where d.day > v_today - 30),
    'members', (select count(*) from who), 'with_horse', (select count(*) from who w where w.horse),
    'all', (select coalesce(jsonb_agg(jsonb_build_object('day', t.day, 'could', t.could, 'on_day', t.on_day, 'later', t.later) order by t.day), '[]')
      from (select p.day, sum(p.could) as could, sum(p.on_day) as on_day, sum(p.later) as later from per_week p group by p.day) t),
    'by_horse', (select coalesce(jsonb_agg(jsonb_build_object('early_horse', t.early_horse, 'day', t.day, 'could', t.could, 'later', t.later) order by t.day, t.early_horse desc), '[]')
      from (select e.early_horse, e.day, count(*) as could, count(*) filter (where e.later) as later from seen e group by 1, 2) t),
    'weeks', (select coalesce(jsonb_agg(jsonb_build_object('week', w.week, 'joined', w.joined, 'with_horse', w.with_horse, 'back',
        (select coalesce(jsonb_agg(jsonb_build_object('day', p.day, 'could', p.could, 'on_day', p.on_day, 'later', p.later) order by p.day), '[]') from per_week p where p.week = w.week)
      ) order by w.week desc), '[]')
      from (select s.week, count(*) as joined, count(*) filter (where s.horse) as with_horse from shown s group by s.week) w)
  ) into v_out;
  return v_out;
end $$;

revoke all on function horsegpt.app_day(timestamptz), horsegpt.note_active_day(), horsegpt.note_first_horse(), horsegpt.admin_come_back() from public, anon, authenticated;
grant execute on function horsegpt.note_active_day(), horsegpt.admin_come_back() to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('member_active_days', 'id', '{id}', 'document_artifact', 'member_active_day', null, null, 'user_id', 'belongs_to', true, true, 'A day a member opened the app, made a node when first looked up'),
  ('member_first_horses', 'id', '{id}', 'document_artifact', 'member_first_horse', null, null, 'user_id', 'belongs_to', true, true, 'When a member first had a horse, made a node when first looked up')
on conflict (home_table) do nothing;
drop trigger if exists member_active_days_node on horsegpt.member_active_days;
create trigger member_active_days_node after delete on horsegpt.member_active_days for each row execute function core.sync_node_trigger();
drop trigger if exists member_first_horses_node on horsegpt.member_first_horses;
create trigger member_first_horses_node after delete on horsegpt.member_first_horses for each row execute function core.sync_node_trigger();
