-- Lane 3 StallionRow: breeding, tank/straw inventory, mare-to-foal matching, public stallion pages.
-- Undo: supabase/undo/UNDO_20261221030500_lane3_stallionrow.sql


create table if not exists horsegpt.stallionrow_tanks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  stallion_id uuid not null,
  tank_label text not null,
  straw_count integer not null default 0,
  status text not null default 'active' check (status in ('active', 'empty')),
  created_at timestamptz not null default now()
);
create index if not exists idx_stallionrow_tanks_owner_id on horsegpt.stallionrow_tanks (owner_id);
alter table horsegpt.stallionrow_tanks enable row level security;
alter table horsegpt.stallionrow_tanks force row level security;
drop policy if exists stallionrow_tanks_own on horsegpt.stallionrow_tanks;
create policy stallionrow_tanks_own on horsegpt.stallionrow_tanks
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.stallionrow_tanks from public, anon;
grant select, insert, update, delete on horsegpt.stallionrow_tanks to authenticated;



create table if not exists horsegpt.stallionrow_breedings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  stallion_id uuid not null,
  mare_id uuid not null,
  bred_on date,
  foal_id uuid,
  status text not null default 'bred' check (status in ('bred', 'in_foal', 'foaled', 'open')),
  created_at timestamptz not null default now()
);
create index if not exists idx_stallionrow_breedings_owner_id on horsegpt.stallionrow_breedings (owner_id);
alter table horsegpt.stallionrow_breedings enable row level security;
alter table horsegpt.stallionrow_breedings force row level security;
drop policy if exists stallionrow_breedings_own on horsegpt.stallionrow_breedings;
create policy stallionrow_breedings_own on horsegpt.stallionrow_breedings
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.stallionrow_breedings from public, anon;
grant select, insert, update, delete on horsegpt.stallionrow_breedings to authenticated;



create table if not exists horsegpt.stallionrow_public_pages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  stallion_id uuid not null,
  public_slug text not null unique,
  summary text,
  claim_status text not null default 'unclaimed' check (claim_status in ('unclaimed', 'claimed')),
  claim_token text,
  status text not null default 'listed' check (status in ('listed', 'hidden')),
  created_at timestamptz not null default now()
);
create index if not exists idx_stallionrow_public_pages_owner_id on horsegpt.stallionrow_public_pages (owner_id);
create index if not exists idx_stallionrow_public_pages_stallion_id on horsegpt.stallionrow_public_pages (stallion_id);
alter table horsegpt.stallionrow_public_pages enable row level security;
alter table horsegpt.stallionrow_public_pages force row level security;
drop policy if exists stallionrow_public_pages_own on horsegpt.stallionrow_public_pages;
create policy stallionrow_public_pages_own on horsegpt.stallionrow_public_pages
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.stallionrow_public_pages from public, anon;
grant select, insert, update, delete on horsegpt.stallionrow_public_pages to authenticated;

