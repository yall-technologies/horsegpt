-- HorseGPT / Yalls — core schema v0 (notes reference)
-- Authority: Book I §A6, §A13, §0.16, §0.52 + MASTER-PRD-AUDIT-FIXES P0-1/2/3
-- Apply on a Supabase Postgres (auth schema present).
-- Policies use (select auth.uid()) once per query.
-- LOCK: backend/migrations/001_initial.sql + 0002_rls_hardening.sql — prefer those.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Helpers: org membership (minimal spine for RLS)
-- ---------------------------------------------------------------------------

create table if not exists public.orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.org_members (
  org_id uuid not null references public.orgs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member'
    check (role in ('owner', 'admin', 'member', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create index if not exists org_members_user_id_idx on public.org_members (user_id);

create or replace function public.is_org_member(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.org_members m
    where m.org_id = p_org_id
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_org_writer(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.org_members m
    where m.org_id = p_org_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'admin', 'member')
  );
$$;

create or replace function public.is_org_admin(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.org_members m
    where m.org_id = p_org_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'admin')
  );
$$;

-- P0-1: atomic org create + owner membership (only safe onboarding path)
create or replace function public.create_org(p_name text)
returns public.orgs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org public.orgs;
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if p_name is null or length(trim(p_name)) = 0 then
    raise exception 'name required';
  end if;

  insert into public.orgs (name)
  values (trim(p_name))
  returning * into v_org;

  insert into public.org_members (org_id, user_id, role)
  values (v_org.id, v_uid, 'owner');

  return v_org;
end;
$$;

revoke all on function public.create_org(text) from public;
grant execute on function public.create_org(text) to authenticated;

-- ---------------------------------------------------------------------------
-- profiles — identity graph node (§A13.2)
-- kind: person | business | animal (animal profiles may link 1:1 to horses)
-- ---------------------------------------------------------------------------

create type public.profile_kind as enum ('person', 'business', 'animal');
create type public.profile_status as enum (
  'ghost', 'claimed', 'verified', 'merged', 'suspended'
);

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  kind public.profile_kind not null,
  status public.profile_status not null default 'ghost',
  slug text not null unique,
  display_name text not null,
  owner_org_id uuid references public.orgs (id) on delete set null,
  claimed_by uuid references public.profiles (id) on delete set null,
  auth_user_id uuid unique references auth.users (id) on delete set null,
  vertical text,
  facts jsonb not null default '{}'::jsonb,
  created_from text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_owner_org_id_idx on public.profiles (owner_org_id);
create index if not exists profiles_auth_user_id_idx on public.profiles (auth_user_id);
create index if not exists profiles_kind_status_idx on public.profiles (kind, status);

-- ---------------------------------------------------------------------------
-- horses — HorseGPT vertical record (H1); optional link to animal profile
-- ---------------------------------------------------------------------------

create table if not exists public.horses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  profile_id uuid unique references public.profiles (id) on delete set null,
  name text not null,
  breed text,
  sex text check (sex is null or sex in ('stallion', 'mare', 'gelding', 'colt', 'filly', 'unknown')),
  color text,
  foal_date date,
  registration_number text,
  registration_body text,
  discipline text[],
  main_role text,
  notes text,
  current_location text,
  visibility text not null default 'org'
    check (visibility in ('public', 'org', 'private')),
  facts jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Idempotent column adds for existing horses tables created before these fields
alter table public.horses add column if not exists discipline text[];
alter table public.horses add column if not exists main_role text;
alter table public.horses add column if not exists notes text;
alter table public.horses add column if not exists current_location text;

create index if not exists horses_org_id_idx on public.horses (org_id);
create index if not exists horses_name_idx on public.horses (name);
create index if not exists horses_registration_number_idx
  on public.horses (registration_number)
  where registration_number is not null;

-- ---------------------------------------------------------------------------
-- horse_relationships — pedigree / ownership edges between horses
-- ---------------------------------------------------------------------------

create table if not exists public.horse_relationships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  from_horse_id uuid not null references public.horses (id) on delete cascade,
  to_horse_id uuid not null references public.horses (id) on delete cascade,
  relationship_type text not null
    check (relationship_type in (
      'sired_by', 'dam_of', 'sibling_of', 'owned_by_horse_link', 'produced'
    )),
  provenance jsonb not null default '{}'::jsonb,
  visibility text not null default 'org'
    check (visibility in ('public', 'org', 'private')),
  created_at timestamptz not null default now(),
  constraint horse_relationships_no_self check (from_horse_id <> to_horse_id),
  constraint horse_relationships_unique
    unique (from_horse_id, to_horse_id, relationship_type)
);

create index if not exists horse_relationships_org_id_idx
  on public.horse_relationships (org_id);
create index if not exists horse_relationships_from_idx
  on public.horse_relationships (from_horse_id);
create index if not exists horse_relationships_to_idx
  on public.horse_relationships (to_horse_id);

-- ---------------------------------------------------------------------------
-- conversations / messages — answer-engine thread history
-- ---------------------------------------------------------------------------

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  profile_scope_id uuid references public.profiles (id) on delete set null,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists conversations_org_id_idx on public.conversations (org_id);
create index if not exists conversations_user_id_idx on public.conversations (user_id);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system', 'tool')),
  content text not null,
  citations jsonb not null default '[]'::jsonb,
  token_usage jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists messages_org_id_idx on public.messages (org_id);
create index if not exists messages_conversation_id_idx on public.messages (conversation_id);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.orgs enable row level security;
alter table public.org_members enable row level security;
alter table public.profiles enable row level security;
alter table public.horses enable row level security;
alter table public.horse_relationships enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

-- orgs: members can read their orgs; inserts only via create_org() (P0-1)
drop policy if exists orgs_select_member on public.orgs;
create policy orgs_select_member on public.orgs
  for select to authenticated
  using (public.is_org_member(id));

drop policy if exists orgs_insert_authenticated on public.orgs;

-- org_members (P0-1)
drop policy if exists org_members_select_own_orgs on public.org_members;
create policy org_members_select_own_orgs on public.org_members
  for select to authenticated
  using (public.is_org_member(org_id));

drop policy if exists org_members_insert_self_owner_bootstrap on public.org_members;

drop policy if exists org_members_insert_bootstrap_owner on public.org_members;
create policy org_members_insert_bootstrap_owner on public.org_members
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and role = 'owner'
    and not exists (
      select 1 from public.org_members m where m.org_id = org_members.org_id
    )
  );

drop policy if exists org_members_insert_by_admin on public.org_members;
create policy org_members_insert_by_admin on public.org_members
  for insert to authenticated
  with check (public.is_org_admin(org_id));

-- profiles: no open public select on base table (P0-3); use profiles_public view
drop policy if exists profiles_select_public_or_member on public.profiles;
drop policy if exists profiles_select_anon_public on public.profiles;

drop policy if exists profiles_select_self_or_member on public.profiles;
create policy profiles_select_self_or_member on public.profiles
  for select to authenticated
  using (
    auth_user_id = (select auth.uid())
    or (owner_org_id is not null and public.is_org_member(owner_org_id))
  );

-- P0-2: authed users cannot self-issue verified/merged/suspended
drop policy if exists profiles_insert_org_writer on public.profiles;
create policy profiles_insert_org_writer on public.profiles
  for insert to authenticated
  with check (
    status in ('ghost', 'claimed')
    and claimed_by is null
    and (
      auth_user_id = (select auth.uid())
      or (owner_org_id is not null and public.is_org_writer(owner_org_id))
    )
  );

drop policy if exists profiles_update_owner on public.profiles;
create policy profiles_update_owner on public.profiles
  for update to authenticated
  using (
    auth_user_id = (select auth.uid())
    or (owner_org_id is not null and public.is_org_writer(owner_org_id))
  )
  with check (
    status in ('ghost', 'claimed')
    and (
      auth_user_id = (select auth.uid())
      or (owner_org_id is not null and public.is_org_writer(owner_org_id))
    )
  );

-- P0-3 public surface (safe columns only)
create or replace view public.profiles_public
with (security_invoker = false) as
select id, kind, status, slug, display_name, vertical
from public.profiles
where status in ('ghost', 'claimed', 'verified');

grant select on public.profiles_public to anon, authenticated;

-- horses
-- public: anyone; org: org members; private: org writers only (not viewers)
drop policy if exists horses_select_org_or_public on public.horses;
create policy horses_select_org_or_public on public.horses
  for select to authenticated
  using (
    visibility = 'public'
    or (visibility = 'org' and public.is_org_member(org_id))
    or (visibility = 'private' and public.is_org_writer(org_id))
  );

drop policy if exists horses_select_anon_public on public.horses;
create policy horses_select_anon_public on public.horses
  for select to anon
  using (visibility = 'public');

drop policy if exists horses_write_org on public.horses;
create policy horses_write_org on public.horses
  for all to authenticated
  using (public.is_org_writer(org_id))
  with check (public.is_org_writer(org_id));

-- horse_relationships
-- same visibility rules as horses (private must not leak to all org members)
drop policy if exists horse_relationships_select_org_or_public on public.horse_relationships;
create policy horse_relationships_select_org_or_public on public.horse_relationships
  for select to authenticated
  using (
    visibility = 'public'
    or (visibility = 'org' and public.is_org_member(org_id))
    or (visibility = 'private' and public.is_org_writer(org_id))
  );

drop policy if exists horse_relationships_select_anon_public on public.horse_relationships;
create policy horse_relationships_select_anon_public on public.horse_relationships
  for select to anon
  using (visibility = 'public');

drop policy if exists horse_relationships_write_org on public.horse_relationships;
create policy horse_relationships_write_org on public.horse_relationships
  for all to authenticated
  using (public.is_org_writer(org_id))
  with check (public.is_org_writer(org_id));

-- conversations: owner user within org
drop policy if exists conversations_select_own on public.conversations;
create policy conversations_select_own on public.conversations
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and public.is_org_member(org_id)
  );

drop policy if exists conversations_insert_own on public.conversations;
create policy conversations_insert_own on public.conversations
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_org_writer(org_id)
  );

drop policy if exists conversations_update_own on public.conversations;
create policy conversations_update_own on public.conversations
  for update to authenticated
  using (
    user_id = (select auth.uid())
    and public.is_org_member(org_id)
  )
  with check (
    user_id = (select auth.uid())
    and public.is_org_writer(org_id)
  );

drop policy if exists conversations_delete_own on public.conversations;
create policy conversations_delete_own on public.conversations
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    and public.is_org_writer(org_id)
  );

-- messages: via owning conversation
drop policy if exists messages_select_own_conversation on public.messages;
create policy messages_select_own_conversation on public.messages
  for select to authenticated
  using (
    public.is_org_member(org_id)
    and exists (
      select 1
      from public.conversations c
      where c.id = messages.conversation_id
        and c.user_id = (select auth.uid())
        and c.org_id = messages.org_id
    )
  );

drop policy if exists messages_insert_own_conversation on public.messages;
create policy messages_insert_own_conversation on public.messages
  for insert to authenticated
  with check (
    public.is_org_writer(org_id)
    and exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and c.user_id = (select auth.uid())
        and c.org_id = org_id
    )
  );

-- ---------------------------------------------------------------------------
-- updated_at bump (optional trigger)
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists horses_set_updated_at on public.horses;
create trigger horses_set_updated_at
  before update on public.horses
  for each row execute function public.set_updated_at();

drop trigger if exists conversations_set_updated_at on public.conversations;
create trigger conversations_set_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();
