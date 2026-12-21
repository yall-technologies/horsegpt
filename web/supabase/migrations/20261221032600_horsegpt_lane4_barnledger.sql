-- Lane 4: BarnLedger farm books, temporal co-owner splits, tax helper. Additive.
-- Undo: supabase/undo/UNDO_20261221032600_horsegpt_lane4_barnledger.sql

create table if not exists horsegpt.barnledger_categories (
  id uuid primary key default gen_random_uuid(),
  category_key text not null unique,
  label text not null,
  kind text not null check (kind in ('income', 'expense')),
  active boolean not null default true
);
create index if not exists idx_barnledger_categories_kind on horsegpt.barnledger_categories (kind, active);
alter table horsegpt.barnledger_categories enable row level security;
alter table horsegpt.barnledger_categories force row level security;
create policy barnledger_categories_read on horsegpt.barnledger_categories
  for select to authenticated
  using ((select auth.uid()) is not null);
revoke all on horsegpt.barnledger_categories from public, anon, authenticated;
grant select on horsegpt.barnledger_categories to authenticated;

insert into horsegpt.barnledger_categories (category_key, label, kind) values
  ('board', 'Board', 'income'),
  ('sale', 'Horse sale', 'income'),
  ('lesson', 'Lessons', 'income'),
  ('feed', 'Feed', 'expense'),
  ('vet', 'Veterinary', 'expense'),
  ('farrier', 'Farrier', 'expense'),
  ('mileage', 'Mileage', 'expense')
on conflict (category_key) do nothing;

create table if not exists horsegpt.barnledger_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  barn_uuid uuid,
  horse_uuid uuid,
  category_key text not null,
  amount_cents integer not null,
  occurred_on date not null,
  memo text,
  source_order_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists idx_barnledger_entries_owner on horsegpt.barnledger_entries (owner_id, occurred_on);
create index if not exists idx_barnledger_entries_horse on horsegpt.barnledger_entries (horse_uuid, occurred_on);
alter table horsegpt.barnledger_entries enable row level security;
alter table horsegpt.barnledger_entries force row level security;
create policy barnledger_entries_own on horsegpt.barnledger_entries
  for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.barnledger_entries from public, anon, authenticated;
grant select on horsegpt.barnledger_entries to authenticated;

create table if not exists horsegpt.barnledger_invoices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  client_uuid uuid,
  horse_uuid uuid,
  amount_cents integer not null check (amount_cents > 0),
  status text not null default 'open' check (status in ('open', 'paid', 'void')),
  due_on date,
  created_at timestamptz not null default now()
);
create index if not exists idx_barnledger_invoices_owner on horsegpt.barnledger_invoices (owner_id, status);
alter table horsegpt.barnledger_invoices enable row level security;
alter table horsegpt.barnledger_invoices force row level security;
create policy barnledger_invoices_own on horsegpt.barnledger_invoices
  for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.barnledger_invoices from public, anon, authenticated;
grant select on horsegpt.barnledger_invoices to authenticated;

create table if not exists horsegpt.barnledger_mileage (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  horse_uuid uuid,
  miles numeric(10,2) not null check (miles > 0),
  occurred_on date not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_barnledger_mileage_owner on horsegpt.barnledger_mileage (owner_id, occurred_on);
alter table horsegpt.barnledger_mileage enable row level security;
alter table horsegpt.barnledger_mileage force row level security;
create policy barnledger_mileage_own on horsegpt.barnledger_mileage
  for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.barnledger_mileage from public, anon, authenticated;
grant select on horsegpt.barnledger_mileage to authenticated;

create table if not exists horsegpt.barnledger_receipts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  entry_id uuid,
  snap_status text not null default 'queued' check (snap_status in ('queued', 'read', 'failed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_barnledger_receipts_owner on horsegpt.barnledger_receipts (owner_id, snap_status);
alter table horsegpt.barnledger_receipts enable row level security;
alter table horsegpt.barnledger_receipts force row level security;
create policy barnledger_receipts_own on horsegpt.barnledger_receipts
  for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.barnledger_receipts from public, anon, authenticated;
grant select on horsegpt.barnledger_receipts to authenticated;

create or replace function horsegpt.lane4_coowner_splits(p_horse uuid, p_on date)
returns table (owner_uuid uuid, share_bps integer)
language sql stable security definer set search_path = '' as $$
  select e.to_uuid, coalesce((e.metadata ->> 'share_bps')::integer, 10000)
    from core.graph_edges e
   where e.from_uuid = p_horse
     and e.relation_type = 'owned_by'
     and e.is_active
     and e.valid_from::date <= p_on
     and (e.valid_to is null or e.valid_to::date > p_on);
$$;

create or replace function horsegpt.lane4_barn_pnl(p_owner uuid, p_from date, p_to date)
returns table (horse_uuid uuid, income_cents bigint, expense_cents bigint)
language sql stable security definer set search_path = '' as $$
  select e.horse_uuid,
         coalesce(sum(case when c.kind = 'income' then e.amount_cents else 0 end), 0),
         coalesce(sum(case when c.kind = 'expense' then e.amount_cents else 0 end), 0)
    from horsegpt.barnledger_entries e
    join horsegpt.barnledger_categories c on c.category_key = e.category_key
   where e.owner_id = p_owner
     and e.occurred_on between p_from and p_to
   group by e.horse_uuid;
$$;

create or replace function horsegpt.lane4_tax_package(p_owner uuid, p_year integer)
returns table (category_key text, amount_cents bigint, disclaimer text)
language sql stable security definer set search_path = '' as $$
  select e.category_key, coalesce(sum(e.amount_cents), 0),
         'tax helper is not tax advice'::text
    from horsegpt.barnledger_entries e
   where e.owner_id = p_owner
     and extract(year from e.occurred_on) = p_year
   group by e.category_key;
$$;

revoke all on function horsegpt.lane4_coowner_splits(uuid, date) from public, anon;
revoke all on function horsegpt.lane4_barn_pnl(uuid, date, date) from public, anon;
revoke all on function horsegpt.lane4_tax_package(uuid, integer) from public, anon;
grant execute on function horsegpt.lane4_coowner_splits(uuid, date) to authenticated;
grant execute on function horsegpt.lane4_barn_pnl(uuid, date, date) to authenticated;
grant execute on function horsegpt.lane4_tax_package(uuid, integer) to authenticated;
