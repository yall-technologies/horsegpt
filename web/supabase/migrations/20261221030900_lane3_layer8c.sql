-- Lane 3 Layer 8C: Raw -> ident.things -> yalls_id, AX-P001 hydrate, AX-P145 circles.
-- Undo: supabase/undo/UNDO_20261221030900_lane3_layer8c.sql

create table if not exists horsegpt.lane3_raw_intake (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  raw_kind text not null,
  raw_key text not null,
  thing_uuid uuid,
  yalls_id uuid,
  status text not null default 'raw' check (status in ('raw', 'identified', 'promoted')),
  created_at timestamptz not null default now()
);
create index if not exists idx_lane3_raw_intake_owner on horsegpt.lane3_raw_intake (owner_id, status);
alter table horsegpt.lane3_raw_intake enable row level security;
alter table horsegpt.lane3_raw_intake force row level security;
drop policy if exists lane3_raw_intake_own on horsegpt.lane3_raw_intake;
create policy lane3_raw_intake_own on horsegpt.lane3_raw_intake
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane3_raw_intake from public, anon;
grant select, insert, update, delete on horsegpt.lane3_raw_intake to authenticated;

create table if not exists horsegpt.lane3_app_homes (
  id uuid primary key default gen_random_uuid(),
  app_key text not null unique,
  home_path text not null,
  status text not null default 'active' check (status in ('active', 'retired')),
  created_at timestamptz not null default now()
);
create index if not exists idx_lane3_app_homes_status on horsegpt.lane3_app_homes (status);
alter table horsegpt.lane3_app_homes enable row level security;
alter table horsegpt.lane3_app_homes force row level security;
drop policy if exists lane3_app_homes_read on horsegpt.lane3_app_homes;
create policy lane3_app_homes_read on horsegpt.lane3_app_homes
  for select to authenticated
  using ((select auth.uid()) is not null or horsegpt.is_admin());
revoke all on horsegpt.lane3_app_homes from public, anon, authenticated;
grant select on horsegpt.lane3_app_homes to authenticated;

create table if not exists horsegpt.lane3_circles (
  id uuid primary key default gen_random_uuid(),
  circle_key text not null unique,
  circle_kind text not null check (circle_kind in ('incentive', 'stallion_station', 'association', 'deadline')),
  label text not null,
  status text not null default 'active' check (status in ('active', 'retired')),
  created_at timestamptz not null default now()
);
create index if not exists idx_lane3_circles_kind on horsegpt.lane3_circles (circle_kind, status);
alter table horsegpt.lane3_circles enable row level security;
alter table horsegpt.lane3_circles force row level security;
drop policy if exists lane3_circles_read on horsegpt.lane3_circles;
create policy lane3_circles_read on horsegpt.lane3_circles
  for select to authenticated
  using ((select auth.uid()) is not null or horsegpt.is_admin());
revoke all on horsegpt.lane3_circles from public, anon, authenticated;
grant select on horsegpt.lane3_circles to authenticated;

create table if not exists horsegpt.lane3_circle_members (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  circle_id uuid not null,
  animal_id uuid,
  status text not null default 'joined' check (status in ('joined', 'left')),
  created_at timestamptz not null default now()
);
create unique index if not exists lane3_circle_members_uidx on horsegpt.lane3_circle_members (owner_id, circle_id, animal_id);
create index if not exists idx_lane3_circle_members_owner on horsegpt.lane3_circle_members (owner_id, status);
alter table horsegpt.lane3_circle_members enable row level security;
alter table horsegpt.lane3_circle_members force row level security;
drop policy if exists lane3_circle_members_own on horsegpt.lane3_circle_members;
create policy lane3_circle_members_own on horsegpt.lane3_circle_members
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane3_circle_members from public, anon;
grant select, insert, update, delete on horsegpt.lane3_circle_members to authenticated;

insert into ident.things (thing_uuid, entity_type, kind, home_table, home_key, claim_status)
values ('a0000001-0000-4000-8000-00000000a001', 'animal', 'horse', 'horsegpt.animals', 'AX-P001', 'unclaimed')
on conflict (thing_uuid) do nothing;

insert into horsegpt.lane3_circles (circle_key, circle_kind, label) values
  ('AX-P145-incentive', 'incentive', 'Incentive programs'),
  ('AX-P145-station', 'stallion_station', 'Stallion stations'),
  ('AX-P145-assoc', 'association', 'Breed associations'),
  ('AX-P145-deadline', 'deadline', 'Filing deadlines')
on conflict (circle_key) do nothing;

drop function if exists horsegpt.lane3_hydrate_on_claim(uuid, uuid);
create or replace function horsegpt.lane3_hydrate_on_claim(p_member uuid, p_animal uuid, p_token text default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_count integer := 0;
  v_home record;
  v_uid uuid := (select auth.uid());
  v_role text := coalesce(auth.role(), '');
  v_owner uuid;
  v_claim text;
  v_token text;
begin
  select a.owner_id, a.claim_status, a.claim_token into v_owner, v_claim, v_token
    from horsegpt.animals a where a.id = p_animal;
  if v_owner is null and v_claim is null then
    raise exception 'Horse not found' using errcode = '42501';
  end if;
  if v_role <> 'service_role' then
    if v_uid is null or p_member is distinct from v_uid then
      raise exception 'Claim must be for the signed-in member' using errcode = '42501';
    end if;
    if v_owner is distinct from v_uid
       and not (v_token is not null and p_token is not null and v_token = p_token and coalesce(v_claim, 'unclaimed') = 'unclaimed') then
      raise exception 'Only the owner or a matching claim token can hydrate this horse' using errcode = '42501';
    end if;
    if exists (
      select 1 from ident.things t
       where t.thing_uuid = p_animal
         and t.claim_status in ('claimed', 'pending_verification', 'disputed')
         and t.owner_user_id is distinct from v_uid
    ) then
      raise exception 'Profile already claimed' using errcode = '42501';
    end if;
  end if;
  perform set_config('horsegpt.allow_transfer', 'on', true);
  update horsegpt.animals
     set owner_id = p_member, claim_status = 'claimed'
   where id = p_animal
     and (owner_id is not distinct from p_member or owner_id is null or claim_status = 'unclaimed');
  perform set_config('horsegpt.allow_transfer', 'off', true);
  insert into ident.things (thing_uuid, entity_type, kind, home_table, home_key, claim_status, owner_user_id)
  values (p_animal, 'animal', 'horse', 'horsegpt.animals', p_animal::text, 'claimed', p_member)
  on conflict (thing_uuid) do update
    set claim_status = 'claimed', owner_user_id = excluded.owner_user_id
    where ident.things.owner_user_id is null
       or ident.things.owner_user_id is not distinct from excluded.owner_user_id
       or ident.things.claim_status = 'unclaimed';
  for v_home in select app_key from horsegpt.lane3_app_homes where status = 'active' loop
    v_count := v_count + 1;
  end loop;
  insert into horsegpt.lane3_circle_members (owner_id, circle_id, animal_id)
  select p_member, c.id, p_animal from horsegpt.lane3_circles c where c.status = 'active'
  on conflict do nothing;
  return v_count;
end $$;
revoke all on function horsegpt.lane3_hydrate_on_claim(uuid, uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.lane3_hydrate_on_claim(uuid, uuid, text) to authenticated, service_role;

insert into horsegpt.lane3_app_homes (app_key, home_path) values
  ('chat-ai', '/chat'),
  ('social-feed', '/feed'),
  ('messages', '/messages'),
  ('my-horses', '/horses'),
  ('horse-health', '/health'),
  ('uploads-documents', '/uploads'),
  ('barn-manager', '/barn'),
  ('today-reminders', '/today'),
  ('results-standings', '/results'),
  ('events-entries', '/events'),
  ('producer-office', '/producer'),
  ('riding-training', '/ride'),
  ('video-ai', '/video'),
  ('breeding-stallions', '/breeding'),
  ('directory-services', '/directory'),
  ('marketplace', '/market'),
  ('money', '/money'),
  ('learn', '/learn'),
  ('racing-fan', '/racing'),
  ('tools', '/tools'),
  ('travel-hauling', '/travel'),
  ('cattle-stock', '/stock'),
  ('invites-affiliates', '/invite'),
  ('app-store', '/apps'),
  ('stablebook', '/horses'),
  ('papertrail', '/papers'),
  ('vetvault', '/vet/vault'),
  ('barnboss', '/barn/board'),
  ('stallionrow', '/breeding'),
  ('daysheet', '/today'),
  ('haulroute', '/haul'),
  ('ranchsky', '/weather'),
  ('herdbook', '/herd'),
  ('acrebook', '/acres'),
  ('hayfield', '/hay'),
  ('homestead', '/homestead'),
  ('barnpets', '/pets'),
  ('safehaven', '/rescue'),
  ('ranchwatch', '/watch'),
  ('barnkit', '/kit'),
  ('brandbook', '/brands'),
  ('accounts-signin', '/account'),
  ('trust-safety', '/safety'),
  ('plans-billing', '/plans'),
  ('admin-studio', '/admin'),
  ('admin-support', '/admin'),
  ('app-shell', '/')
on conflict (app_key) do nothing;
