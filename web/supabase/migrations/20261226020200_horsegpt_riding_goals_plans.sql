-- Goals know which app and who they are for; plans for a horse or a rider with check-ins and sharing; badges worked out from the rider's own records. Additive.
-- Undo: supabase/undo/UNDO_20261226020200_horsegpt_riding_goals_plans.sql
alter table horsegpt.goals
  add column owner_app text not null default 'riding' check (owner_app ~ '^[a-z_]{2,30}$'),
  add column subject text not null default 'horse' check (subject in ('horse', 'rider', 'barn', 'business')),
  add column goal_type text check (goal_type ~ '^[a-z0-9_]{2,60}$'),
  add column done_at timestamptz;
alter table horsegpt.rider_goals
  add column owner_app text check (owner_app ~ '^[a-z_]{2,30}$'),
  add column subject text check (subject in ('horse', 'rider', 'barn', 'business')),
  add column goal_type text check (goal_type ~ '^[a-z0-9_]{2,60}$');
alter table horsegpt.training_plans
  add column subject text not null default 'horse' check (subject in ('horse', 'rider')),
  add column is_public boolean not null default false,
  add column about text check (char_length(about) <= 500),
  add column copied_from uuid;

create table horsegpt.plan_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id uuid not null references horsegpt.training_plans (id) on delete cascade,
  week smallint not null check (week between 1 and 52),
  item smallint not null check (item between 0 and 59),
  status text not null default 'done' check (status in ('done', 'skipped')),
  log_id uuid references horsegpt.training_logs (id) on delete set null,
  note text check (char_length(note) <= 500),
  on_date date not null default current_date,
  created_at timestamptz not null default now(),
  unique (plan_id, week, item)
);
comment on table horsegpt.plan_checkins is 'One planned session, done or skipped, week by week.';
alter table horsegpt.plan_checkins enable row level security;
alter table horsegpt.plan_checkins force row level security;
create policy plan_checkins_select on horsegpt.plan_checkins for select to authenticated using (user_id = (select auth.uid()) or exists (select 1 from horsegpt.training_plans p where p.id = plan_id));
create policy plan_checkins_insert on horsegpt.plan_checkins for insert to authenticated with check (user_id = (select auth.uid()) and horsegpt.is_member() and exists (select 1 from horsegpt.training_plans p where p.id = plan_id and p.user_id = (select auth.uid())));
create policy plan_checkins_update on horsegpt.plan_checkins for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and exists (select 1 from horsegpt.training_plans p where p.id = plan_id and p.user_id = (select auth.uid())));
create policy plan_checkins_delete on horsegpt.plan_checkins for delete to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.plan_checkins from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.plan_checkins to authenticated;
grant all on horsegpt.plan_checkins to service_role;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('plan_checkins', 'id', '{id}', 'task_schedule_trip', 'plan_checkin', null, null, 'user_id', 'created_by', true, true, 'Planned sessions done or skipped')
on conflict (home_table) do nothing;
create trigger plan_checkins_node after delete on horsegpt.plan_checkins for each row execute function core.sync_node_trigger();
create table horsegpt.ride_awards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  badge text not null check (badge ~ '^[a-z0-9_]{2,60}$'),
  earned_at timestamptz not null default now(),
  unique (user_id, badge)
);
comment on table horsegpt.ride_awards is 'Badges a rider earned and the day each was earned. Written only by ride_badge_board, from the rider''s own records.';
alter table horsegpt.ride_awards enable row level security;
alter table horsegpt.ride_awards force row level security;
create policy ride_awards_select on horsegpt.ride_awards for select to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.ride_awards from public, anon, authenticated;
grant select on horsegpt.ride_awards to authenticated;
grant all on horsegpt.ride_awards to service_role;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('ride_awards', 'id', '{id}', 'document_artifact', 'ride_award', null, 'badge', 'user_id', 'created_by', true, true, 'Badges riders earned')
on conflict (home_table) do nothing;
create trigger ride_awards_node after delete on horsegpt.ride_awards for each row execute function core.sync_node_trigger();

-- What a member's own records add up to, one row per badge measure.
create or replace function horsegpt._ride_measures(p_user uuid)
returns table (measure text, have numeric) language sql stable security definer set search_path = '' as $$
  with l as (select * from horsegpt.training_logs t where t.rider_id = p_user and t.kind <> 'rest'),
  days as (select distinct on_date from l),
  runs as (select count(*) n from (select on_date - (row_number() over (order by on_date))::int as grp from days) g group by grp)
  select 'rides', count(*) filter (where kind <> 'fitness') from l
  union all select 'tracked', count(*) filter (where source in ('gps', 'import')) from l
  union all select 'miles', round(coalesce(sum(distance_m), 0) / 1609.344, 1) from l
  union all select 'hours', round(coalesce(sum(minutes), 0) / 60.0, 1) from l
  union all select 'fitness', count(*) filter (where kind = 'fitness') from l
  union all select 'days_in_row', coalesce(max(n), 0) from runs
  union all select 'goals_done', (select count(*) from horsegpt.rider_goals g where g.user_id = p_user and g.done_at is not null)
                               + (select count(*) from horsegpt.goals g where g.user_id = p_user and g.done_at is not null)
  union all select 'plans_done', (select count(*) from horsegpt.training_plans p where p.user_id = p_user and jsonb_array_length(p.items) > 0
              and (select count(*) from horsegpt.plan_checkins c where c.plan_id = p.id and c.status = 'done') >= jsonb_array_length(p.items) * p.weeks)
$$;

-- My badges: how far along each is, the day it was earned, and is_new the one time it is first earned.
create or replace function horsegpt.ride_badge_board()
returns table (badge text, label text, how text, at numeric, have numeric, earned_at timestamptz, is_new boolean)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then return; end if;
  if not coalesce((select f.enabled from horsegpt.feature_flags f where f.key = 'ride_badges'), false) then return; end if;
  return query
  with b as (
    select r.key, r.label, r.detail ->> 'how' as how, (r.detail ->> 'at')::numeric as at, r.position, coalesce(m.have, 0) as have
    from horsegpt.ride_lists r left join horsegpt._ride_measures(v_me) m on m.measure = r.detail ->> 'measure'
    where r.user_id is null and r.list = 'badge' and r.active and (r.detail ->> 'at') ~ '^[0-9.]+$'),
  fresh as (
    insert into horsegpt.ride_awards (user_id, badge) select v_me, b.key from b where b.have >= b.at
    on conflict (user_id, badge) do nothing returning ride_awards.badge, ride_awards.earned_at)
  select b.key, b.label, b.how, b.at, b.have, coalesce(f.earned_at, a.earned_at), f.badge is not null
  from b left join fresh f on f.badge = b.key left join horsegpt.ride_awards a on a.user_id = v_me and a.badge = b.key
  order by b.position;
end $$;

-- Plans other riders share, newest first.
create or replace function horsegpt.public_plan_list(p_q text default null)
returns table (id uuid, title text, about text, subject text, weeks smallint, sessions integer, author_name text, copies integer, mine boolean, i_copied boolean, items jsonb)
language sql stable security definer set search_path = '' as $$
  select p.id, p.title, p.about, p.subject, p.weeks, jsonb_array_length(p.items), horsegpt.safe_name(p.user_id),
         (select count(*)::int from horsegpt.training_plans c where c.copied_from = p.id), p.user_id = (select auth.uid()),
         exists (select 1 from horsegpt.training_plans c where c.copied_from = p.id and c.user_id = (select auth.uid())), p.items
  from horsegpt.training_plans p
  where horsegpt.is_member() and p.is_public and horsegpt.account_active(p.user_id) and not horsegpt.blocked_either(p.user_id)
    and (p_q is null or char_length(btrim(p_q)) < 2 or position(lower(btrim(p_q)) in lower(p.title || ' ' || coalesce(p.about, ''))) > 0)
  order by p.created_at desc limit 60;
$$;

create or replace function horsegpt.plan_copy(p_plan uuid, p_animal uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); p horsegpt.training_plans; v_new uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_animal is not null and not horsegpt.can_see_horse(p_animal, 'training') then raise exception 'HG_NOT_FOUND' using errcode = '42501'; end if;
  select * into p from horsegpt.training_plans t where t.id = p_plan and (t.user_id = v_me or (t.is_public and horsegpt.account_active(t.user_id)));
  if not found or horsegpt.blocked_either(p.user_id) then raise exception 'HG_NOT_FOUND' using errcode = '42501'; end if;
  insert into horsegpt.training_plans (user_id, animal_id, title, goal, weeks, items, subject, about, copied_from)
  values (v_me, p_animal, p.title, p.goal, p.weeks, p.items, p.subject, p.about, p.id) returning id into v_new;
  return v_new;
end $$;

revoke all on function horsegpt._ride_measures(uuid), horsegpt.ride_badge_board(), horsegpt.public_plan_list(text), horsegpt.plan_copy(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.ride_badge_board(), horsegpt.public_plan_list(text), horsegpt.plan_copy(uuid, uuid) to authenticated;
