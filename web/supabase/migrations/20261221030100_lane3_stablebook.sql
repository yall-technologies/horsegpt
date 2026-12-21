-- Lane 3 StableBook: registered name vs barn name, locked registry_ref, G4 owner history, shares, DNA prices.
-- Undo: supabase/undo/UNDO_20261221030100_lane3_stablebook.sql

alter table horsegpt.animals add column if not exists current_owner text;
alter table horsegpt.animals add column if not exists registry_locked boolean not null default false;
alter table horsegpt.animals add column if not exists claim_token text;
grant select (claim_status) on horsegpt.animals to authenticated, anon;
grant select (current_owner, registry_locked) on horsegpt.animals to authenticated;
revoke select (claim_token) on horsegpt.animals from anon, authenticated;


create table if not exists horsegpt.stablebook_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  animal_id uuid not null,
  registered_name text not null,
  barn_name text,
  registry_ref text,
  registry_locked boolean not null default false,
  current_owner text,
  claim_status text not null default 'claimed' check (claim_status in ('unclaimed', 'pending_verification', 'claimed', 'disputed')),
  claim_token text,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now()
);
create index if not exists idx_stablebook_profiles_owner_id on horsegpt.stablebook_profiles (owner_id);
alter table horsegpt.stablebook_profiles enable row level security;
alter table horsegpt.stablebook_profiles force row level security;
drop policy if exists stablebook_profiles_own on horsegpt.stablebook_profiles;
create policy stablebook_profiles_own on horsegpt.stablebook_profiles
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.stablebook_profiles from public, anon;
grant select, insert, update, delete on horsegpt.stablebook_profiles to authenticated;



create table if not exists horsegpt.stablebook_owner_history (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  animal_id uuid not null,
  owner_name text not null,
  started_on date not null,
  ended_on date,
  source text not null default 'papers',
  status text not null default 'current' check (status in ('current', 'past')),
  created_at timestamptz not null default now()
);
create index if not exists idx_stablebook_owner_history_owner_id on horsegpt.stablebook_owner_history (owner_id);
alter table horsegpt.stablebook_owner_history enable row level security;
alter table horsegpt.stablebook_owner_history force row level security;
drop policy if exists stablebook_owner_history_own on horsegpt.stablebook_owner_history;
create policy stablebook_owner_history_own on horsegpt.stablebook_owner_history
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.stablebook_owner_history from public, anon;
grant select, insert, update, delete on horsegpt.stablebook_owner_history to authenticated;



create table if not exists horsegpt.stablebook_share_rows (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  animal_id uuid not null,
  holder_kind text not null check (holder_kind in ('person', 'llc', 'family', 'co_owner')),
  holder_label text not null,
  share_bps integer not null check (share_bps between 1 and 10000),
  permission text not null default 'view' check (permission in ('view', 'add_records', 'edit')),
  ledger_cascade boolean not null default true,
  status text not null default 'active' check (status in ('active', 'ended')),
  created_at timestamptz not null default now()
);
create index if not exists idx_stablebook_share_rows_owner_id on horsegpt.stablebook_share_rows (owner_id);
alter table horsegpt.stablebook_share_rows enable row level security;
alter table horsegpt.stablebook_share_rows force row level security;
drop policy if exists stablebook_share_rows_own on horsegpt.stablebook_share_rows;
create policy stablebook_share_rows_own on horsegpt.stablebook_share_rows
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.stablebook_share_rows from public, anon;
grant select, insert, update, delete on horsegpt.stablebook_share_rows to authenticated;



create table if not exists horsegpt.stablebook_dna_prices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid,
  lab_key text not null unique,
  lab_label text not null,
  price_cents integer not null,
  delivers_pdf boolean not null default true,
  status text not null default 'active' check (status in ('active', 'retired')),
  created_at timestamptz not null default now()
);
create index if not exists idx_stablebook_dna_prices_lab_key on horsegpt.stablebook_dna_prices (lab_key);
alter table horsegpt.stablebook_dna_prices enable row level security;
alter table horsegpt.stablebook_dna_prices force row level security;
drop policy if exists stablebook_dna_prices_read on horsegpt.stablebook_dna_prices;
create policy stablebook_dna_prices_read on horsegpt.stablebook_dna_prices
  for select to authenticated
  using (status = 'active' or horsegpt.is_admin() or (select auth.uid()) is not null);
revoke all on horsegpt.stablebook_dna_prices from public, anon, authenticated;
grant select on horsegpt.stablebook_dna_prices to authenticated;



create table if not exists horsegpt.stablebook_dna_orders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  animal_id uuid not null,
  lab_key text not null,
  price_cents integer not null,
  papers_pdf_path text,
  status text not null default 'quoted' check (status in ('quoted', 'ordered', 'papers_ready')),
  created_at timestamptz not null default now()
);
create index if not exists idx_stablebook_dna_orders_owner_id on horsegpt.stablebook_dna_orders (owner_id);
alter table horsegpt.stablebook_dna_orders enable row level security;
alter table horsegpt.stablebook_dna_orders force row level security;
drop policy if exists stablebook_dna_orders_own on horsegpt.stablebook_dna_orders;
create policy stablebook_dna_orders_own on horsegpt.stablebook_dna_orders
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.stablebook_dna_orders from public, anon;
grant select, insert, update, delete on horsegpt.stablebook_dna_orders to authenticated;


create or replace function horsegpt.stablebook_keep_barn_name()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.barn_name is null and old.barn_name is not null then
    new.barn_name := old.barn_name;
  end if;
  if tg_op = 'UPDATE' and old.registry_locked and new.registry_ref is distinct from old.registry_ref then
    raise exception 'Verified registry number stays locked' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists stablebook_keep_barn_name on horsegpt.animals;
create trigger stablebook_keep_barn_name
  before update on horsegpt.animals
  for each row execute function horsegpt.stablebook_keep_barn_name();

create or replace function horsegpt.stablebook_record_owner(
  p_animal uuid, p_owner_name text, p_started date, p_source text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not exists (
    select 1 from horsegpt.animals a
     where a.id = p_animal and a.owner_id = v_uid
  ) then
    raise exception 'Only the owner can record owner history' using errcode = '42501';
  end if;
  update horsegpt.stablebook_owner_history
     set status = 'past', ended_on = coalesce(p_started, current_date)
   where animal_id = p_animal and status = 'current' and owner_id = v_uid;
  insert into horsegpt.stablebook_owner_history (owner_id, animal_id, owner_name, started_on, source, status)
  values (v_uid, p_animal, p_owner_name, coalesce(p_started, current_date), coalesce(p_source, 'papers'), 'current')
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.stablebook_owner_claim_token(p_animal uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_token text;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select a.claim_token into v_token
    from horsegpt.animals a
   where a.id = p_animal and a.owner_id = v_uid;
  return v_token;
end $$;

revoke all on function horsegpt.stablebook_keep_barn_name() from public, anon;
revoke all on function horsegpt.stablebook_record_owner(uuid, text, date, text) from public, anon;
grant execute on function horsegpt.stablebook_record_owner(uuid, text, date, text) to authenticated;
revoke all on function horsegpt.stablebook_owner_claim_token(uuid) from public, anon;
grant execute on function horsegpt.stablebook_owner_claim_token(uuid) to authenticated;

insert into horsegpt.stablebook_dna_prices (lab_key, lab_label, price_cents, delivers_pdf)
values ('uc_davis_vgl', 'UC Davis VGL', 0, true)
on conflict (lab_key) do nothing;
