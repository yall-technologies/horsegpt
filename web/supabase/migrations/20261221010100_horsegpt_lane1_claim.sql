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
drop policy if exists lane1_name_memory_own on horsegpt.lane1_name_memory;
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
drop policy if exists lane1_admin_claim_queue_party on horsegpt.lane1_admin_claim_queue;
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

create or replace function horsegpt.lane1_horse_score(p_animal uuid)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_first text; v_last text; v_auto integer;
  v_name text; v_barn text; v_sire text;
begin
  if v_uid is null then return 0; end if;
  v_auto := horsegpt.setting_int('match_auto_link_min', 95);
  select a.first_name, a.last_name into v_first, v_last from horsegpt.accounts a where a.user_id = v_uid;
  select a.name, a.barn_name, a.sire into v_name, v_barn, v_sire from horsegpt.animals a where a.id = p_animal;
  if exists (select 1 from horsegpt.lane1_name_memory m where m.member_id = v_uid and m.animal_id = p_animal) then
    return v_auto;
  end if;
  if v_last is not null and lower(coalesce(v_barn, '')) like '%' || lower(v_last) || '%' then return 88; end if;
  if v_last is not null and lower(coalesce(v_name, '')) like '%' || lower(v_last) || '%' then return 80; end if;
  if v_first is not null and lower(coalesce(v_sire, '')) like '%' || lower(v_first) || '%' then return 70; end if;
  return 0;
end $$;

create or replace function horsegpt.lane1_token_matches(p_token text, p_entity uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.smart_links s
     where p_token is not null and length(btrim(p_token)) > 0
       and s.token_hash = encode(sha256(convert_to(btrim(p_token), 'UTF8')), 'hex')
       and s.expires_at > now()
       and (
         s.target_entity_uuid = p_entity
         or exists (
           select 1 from ident.things t
            where t.thing_uuid = s.target_entity_uuid
              and t.home_table = 'horsegpt.animals' and t.home_key = p_entity::text
         )
       )
  );
$$;

drop function if exists horsegpt.lane1_claim_horse(uuid, text);
create or replace function horsegpt.lane1_claim_horse(p_animal uuid, p_barn_name text, p_token text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_sex text; v_status text; v_owner uuid; v_auto integer; v_score integer;
  v_token_ok boolean;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_animal is null then raise exception 'Horse is required' using errcode = '22023'; end if;
  v_auto := horsegpt.setting_int('match_auto_link_min', 95);
  select a.sex, coalesce(a.claim_status, 'unclaimed'), a.owner_id into v_sex, v_status, v_owner
    from horsegpt.animals a where a.id = p_animal;
  if v_status is null then raise exception 'Horse not found' using errcode = '22023'; end if;
  v_score := horsegpt.lane1_horse_score(p_animal);
  v_token_ok := horsegpt.lane1_token_matches(p_token, p_animal);
  if v_status = 'claimed' and v_owner is distinct from v_uid then
    insert into horsegpt.lane1_admin_claim_queue (member_id, animal_id, reason, score)
    values (v_uid, p_animal, 'contested', v_score);
    return 'queued_contested';
  end if;
  if v_status not in ('unclaimed', 'pending_verification') and v_owner is distinct from v_uid then
    insert into horsegpt.lane1_admin_claim_queue (member_id, animal_id, reason, score)
    values (v_uid, p_animal, 'contested', v_score);
    return 'queued_contested';
  end if;
  if v_sex = 'stallion' then
    insert into horsegpt.lane1_admin_claim_queue (member_id, animal_id, reason, score)
    values (v_uid, p_animal, 'stallion', v_score);
    update horsegpt.animals set claim_status = 'pending_verification' where id = p_animal and claim_status = 'unclaimed';
    return 'queued_stallion';
  end if;
  if exists (
    select 1 from horsegpt.lane1_admin_claim_queue q
     where q.animal_id = p_animal and q.status = 'open' and q.member_id <> v_uid
  ) or v_status = 'disputed' then
    insert into horsegpt.lane1_admin_claim_queue (member_id, animal_id, reason, score)
    values (v_uid, p_animal, 'contested', v_score);
    update horsegpt.animals set claim_status = 'disputed' where id = p_animal and claim_status <> 'claimed';
    return 'queued_contested';
  end if;
  if not v_token_ok and v_score < v_auto then
    insert into horsegpt.lane1_admin_claim_queue (member_id, animal_id, reason, score)
    values (v_uid, p_animal, 'probabilistic', v_score);
    update horsegpt.animals set claim_status = 'pending_verification' where id = p_animal and claim_status = 'unclaimed';
    return 'queued_review';
  end if;
  update horsegpt.animals set owner_id = v_uid, claim_status = 'claimed'
   where id = p_animal and coalesce(claim_status, 'unclaimed') in ('unclaimed', 'pending_verification');
  if not found then
    insert into horsegpt.lane1_admin_claim_queue (member_id, animal_id, reason, score)
    values (v_uid, p_animal, 'contested', v_score);
    return 'queued_contested';
  end if;
  update ident.things set claim_status = 'claimed', owner_user_id = v_uid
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
revoke all on function horsegpt.lane1_horse_score(uuid) from public, anon, authenticated;
revoke all on function horsegpt.lane1_token_matches(text, uuid) from public, anon, authenticated;
revoke all on function horsegpt.lane1_claim_horse(uuid, text, text) from public, anon;
grant execute on function horsegpt.lane1_matched_horses() to authenticated;
grant execute on function horsegpt.lane1_claim_horse(uuid, text, text) to authenticated;
