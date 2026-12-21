-- Lane 3 cascade RPCs: Coggins, registration papers, brand inspection. Temporal edge close.
-- Undo: supabase/undo/UNDO_20261221031000_lane3_cascades.sql

create table if not exists horsegpt.lane3_cascade_log (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  cascade_kind text not null check (cascade_kind in ('coggins', 'registration', 'brand')),
  animal_id uuid,
  targets text[] not null default '{}',
  status text not null default 'applied' check (status in ('applied', 'failed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_lane3_cascade_log_owner on horsegpt.lane3_cascade_log (owner_id, cascade_kind);
alter table horsegpt.lane3_cascade_log enable row level security;
alter table horsegpt.lane3_cascade_log force row level security;
create policy lane3_cascade_log_own on horsegpt.lane3_cascade_log
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane3_cascade_log from public, anon;
grant select, insert, update, delete on horsegpt.lane3_cascade_log to authenticated;

create or replace function horsegpt.lane3_close_temporal(p_from uuid, p_relation text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if p_relation not in ('owned_by', 'boarded_at', 'leased_by') then
    raise exception 'Relation stays open' using errcode = '22023';
  end if;
  update core.graph_edges
     set valid_to = now(), is_active = false
   where from_uuid = p_from and relation_type = p_relation and is_active = true and valid_to is null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function horsegpt.lane3_coggins_cascade(p_animal uuid)
returns text[] language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
  v_targets text[] := array['vetvault','stablebook','showday','showoffice','haulroute','barnboss','stallionrow','tradingpost','daysheet','ranchsky'];
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  insert into horsegpt.lane3_cascade_log (owner_id, cascade_kind, animal_id, targets)
  values (v_uid, 'coggins', p_animal, v_targets);
  return v_targets;
end $$;

create or replace function horsegpt.lane3_registration_cascade(p_animal uuid)
returns text[] language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
  v_targets text[] := array['stablebook','papertrail','stallionrow','herdbook','brandbook'];
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  insert into horsegpt.lane3_cascade_log (owner_id, cascade_kind, animal_id, targets)
  values (v_uid, 'registration', p_animal, v_targets);
  return v_targets;
end $$;

create or replace function horsegpt.lane3_brand_cascade(p_animal uuid)
returns text[] language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
  v_targets text[] := array['haulroute','tradingpost'];
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  insert into horsegpt.lane3_cascade_log (owner_id, cascade_kind, animal_id, targets)
  values (v_uid, 'brand', p_animal, v_targets);
  return v_targets;
end $$;

revoke all on function horsegpt.lane3_close_temporal(uuid, text) from public, anon;
revoke all on function horsegpt.lane3_coggins_cascade(uuid) from public, anon;
revoke all on function horsegpt.lane3_registration_cascade(uuid) from public, anon;
revoke all on function horsegpt.lane3_brand_cascade(uuid) from public, anon;
grant execute on function horsegpt.lane3_close_temporal(uuid, text) to authenticated;
grant execute on function horsegpt.lane3_coggins_cascade(uuid) to authenticated;
grant execute on function horsegpt.lane3_registration_cascade(uuid) to authenticated;
grant execute on function horsegpt.lane3_brand_cascade(uuid) to authenticated;
