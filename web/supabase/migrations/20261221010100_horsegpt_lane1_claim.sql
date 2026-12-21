-- Lane 1: matched-horse claim cards, contested/stallion queue, learning name memory.
-- Additive. Undo: supabase/undo/UNDO_20261221010100_horsegpt_lane1_claim.sql

create table if not exists horsegpt.lane1_name_memory (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null,
  barn_name text not null,
  animal_id uuid not null,
  created_at timestamptz not null default now(),
  unique (member_id, barn_name)
);
create index if not exists idx_lane1_name_memory_member on horsegpt.lane1_name_memory (member_id);
create index if not exists idx_lane1_name_memory_animal on horsegpt.lane1_name_memory (animal_id);
alter table horsegpt.lane1_name_memory enable row level security;
alter table horsegpt.lane1_name_memory force row level security;
create policy lane1_name_memory_own on horsegpt.lane1_name_memory
  for select to authenticated
  using (member_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane1_name_memory from public, anon, authenticated;
grant select on horsegpt.lane1_name_memory to authenticated;

create table if not exists horsegpt.lane1_admin_claim_queue (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null,
  animal_id uuid not null,
  reason text not null check (reason in ('contested', 'stallion', 'probabilistic')),
  score integer not null default 0,
  status text not null default 'open' check (status in ('open', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);
create index if not exists idx_lane1_admin_claim_queue_member on horsegpt.lane1_admin_claim_queue (member_id, status);
create index if not exists idx_lane1_admin_claim_queue_animal on horsegpt.lane1_admin_claim_queue (animal_id, status);
alter table horsegpt.lane1_admin_claim_queue enable row level security;
alter table horsegpt.lane1_admin_claim_queue force row level security;
create policy lane1_admin_claim_queue_party on horsegpt.lane1_admin_claim_queue
  for select to authenticated
  using (member_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane1_admin_claim_queue from public, anon, authenticated;
grant select on horsegpt.lane1_admin_claim_queue to authenticated;

create or replace function horsegpt.lane1_matched_horses()
returns table (
  animal_id uuid, horse_name text, barn_name text, sex text, breed text,
  claim_status text, score integer, route text
) language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_first text;
  v_last text;
  v_cut integer;
  v_auto integer;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  v_cut := horsegpt.setting_int('match_score_cutoff', 60);
  v_auto := horsegpt.setting_int('match_auto_link_min', 95);
  select a.first_name, a.last_name into v_first, v_last
    from horsegpt.accounts a where a.user_id = v_uid;
  return query
  select a.id, a.name, a.barn_name, a.sex, a.breed,
         coalesce(a.claim_status, 'unclaimed'),
         case
           when m.animal_id is not null then v_auto
           when v_last is not null and lower(coalesce(a.barn_name, '')) like '%' || lower(v_last) || '%' then 88
           when v_last is not null and lower(a.name) like '%' || lower(v_last) || '%' then 80
           else 70
         end as score,
         case
           when a.sex = 'stallion' then 'stallion'
           when exists (
             select 1 from horsegpt.lane1_admin_claim_queue q
              where q.animal_id = a.id and q.status = 'open' and q.member_id <> v_uid
           ) then 'contested'
           when (
             case
               when m.animal_id is not null then v_auto
               when v_last is not null and lower(coalesce(a.barn_name, '')) like '%' || lower(v_last) || '%' then 88
               else 70
             end
           ) < v_auto then 'probabilistic'
           else 'ready'
         end as route
    from horsegpt.animals a
    left join horsegpt.lane1_name_memory m
      on m.member_id = v_uid and m.animal_id = a.id
   where coalesce(a.claim_status, 'unclaimed') in ('unclaimed', 'pending_verification')
     and a.hidden_at is null
     and (
       m.animal_id is not null
       or (v_last is not null and (
         lower(a.name) like '%' || lower(v_last) || '%'
         or lower(coalesce(a.barn_name, '')) like '%' || lower(v_last) || '%'
         or lower(coalesce(a.sire, '')) like '%' || lower(coalesce(v_first, '')) || '%'
       ))
     )
     and (
       case
         when m.animal_id is not null then v_auto
         when v_last is not null and lower(coalesce(a.barn_name, '')) like '%' || lower(v_last) || '%' then 88
         when v_last is not null and lower(a.name) like '%' || lower(v_last) || '%' then 80
         else 70
       end
     ) >= v_cut
   order by score desc, a.name
   limit horsegpt.setting_int('graph_page_size', 20);
end $$;

create or replace function horsegpt.lane1_claim_horse(p_animal uuid, p_barn_name text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_sex text;
  v_status text;
  v_auto integer;
  v_hours integer;
  v_score integer := 80;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_animal is null then raise exception 'Horse is required' using errcode = '22023'; end if;
  v_auto := horsegpt.setting_int('match_auto_link_min', 95);
  v_hours := horsegpt.setting_int('member_confirm_window_hours', 72);
  select a.sex, coalesce(a.claim_status, 'unclaimed') into v_sex, v_status
    from horsegpt.animals a where a.id = p_animal;
  if v_status is null then raise exception 'Horse not found' using errcode = '22023'; end if;
  if v_sex = 'stallion' then
    insert into horsegpt.lane1_admin_claim_queue (member_id, animal_id, reason, score)
    values (v_uid, p_animal, 'stallion', v_score);
    return 'queued_stallion';
  end if;
  if exists (
    select 1 from horsegpt.lane1_admin_claim_queue q
     where q.animal_id = p_animal and q.status = 'open' and q.member_id <> v_uid
  ) or v_status = 'disputed' then
    insert into horsegpt.lane1_admin_claim_queue (member_id, animal_id, reason, score)
    values (v_uid, p_animal, 'contested', v_score);
    update horsegpt.animals set claim_status = 'disputed' where id = p_animal;
    return 'queued_contested';
  end if;
  -- Member tap is the 72h "Is this yours?" confirmation for scores under the auto-link line.
  perform v_hours;
  perform v_auto;
  update horsegpt.animals
     set owner_id = v_uid, claim_status = 'claimed'
   where id = p_animal;
  update ident.things
     set claim_status = 'claimed', owner_user_id = v_uid
   where home_table = 'horsegpt.animals' and home_key = p_animal::text;
  if nullif(btrim(coalesce(p_barn_name, '')), '') is not null then
    insert into horsegpt.lane1_name_memory (member_id, barn_name, animal_id)
    values (v_uid, lower(btrim(p_barn_name)), p_animal)
    on conflict (member_id, barn_name) do nothing;
  end if;
  perform horsegpt.graph_upsert_temporal_edge(
    p_animal, 'animal', 'owned_by', v_uid, 'person', 'verified', 'members', 1.0
  );
  return 'claimed';
end $$;

revoke all on function horsegpt.lane1_matched_horses() from public, anon;
revoke all on function horsegpt.lane1_claim_horse(uuid, text) from public, anon;
grant execute on function horsegpt.lane1_matched_horses() to authenticated;
grant execute on function horsegpt.lane1_claim_horse(uuid, text) to authenticated;
