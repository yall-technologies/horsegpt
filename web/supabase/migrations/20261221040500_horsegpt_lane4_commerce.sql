-- Lane 4: TradingPost, CounterTop, CrewPay, StableCover, FarmFund, DealPapers, plan quotas. Additive.
-- Undo: supabase/undo/UNDO_20261221040500_horsegpt_lane4_commerce.sql

create table if not exists horsegpt.tradingpost_orders (
  id uuid primary key default gen_random_uuid(),
  listing_uuid uuid,
  horse_uuid uuid,
  seller_id uuid not null,
  buyer_id uuid not null,
  amount_cents integer not null check (amount_cents > 0),
  status text not null default 'open' check (status in ('open', 'paid', 'settled', 'refunded')),
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists idx_tradingpost_orders_seller on horsegpt.tradingpost_orders (seller_id, status);
create index if not exists idx_tradingpost_orders_buyer on horsegpt.tradingpost_orders (buyer_id, status);
alter table horsegpt.tradingpost_orders enable row level security;
alter table horsegpt.tradingpost_orders force row level security;
create policy tradingpost_orders_party on horsegpt.tradingpost_orders
  for select to authenticated
  using (seller_id = (select auth.uid()) or buyer_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.tradingpost_orders from public, anon, authenticated;
grant select on horsegpt.tradingpost_orders to authenticated;

create table if not exists horsegpt.tradingpost_leads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  horse_uuid uuid,
  kind text not null check (kind in ('sale_lead', 'ppe')),
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_tradingpost_leads_owner on horsegpt.tradingpost_leads (owner_id, status);
alter table horsegpt.tradingpost_leads enable row level security;
alter table horsegpt.tradingpost_leads force row level security;
create policy tradingpost_leads_own on horsegpt.tradingpost_leads
  for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.tradingpost_leads from public, anon, authenticated;
grant select on horsegpt.tradingpost_leads to authenticated;

create table if not exists horsegpt.countertop_tickets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  quote_cents integer not null default 0,
  status text not null default 'quoted' check (status in ('quoted', 'paid', 'void')),
  offline_key text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists idx_countertop_tickets_owner on horsegpt.countertop_tickets (owner_id, status);
alter table horsegpt.countertop_tickets enable row level security;
alter table horsegpt.countertop_tickets force row level security;
create policy countertop_tickets_own on horsegpt.countertop_tickets
  for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.countertop_tickets from public, anon, authenticated;
grant select on horsegpt.countertop_tickets to authenticated;

create table if not exists horsegpt.crewpay_runs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  worker_id uuid not null,
  amount_cents integer not null check (amount_cents > 0),
  status text not null default 'held' check (status in ('held', 'paid')),
  created_at timestamptz not null default now()
);
create index if not exists idx_crewpay_runs_owner on horsegpt.crewpay_runs (owner_id, status);
create index if not exists idx_crewpay_runs_worker on horsegpt.crewpay_runs (worker_id, status);
alter table horsegpt.crewpay_runs enable row level security;
alter table horsegpt.crewpay_runs force row level security;
create policy crewpay_runs_party on horsegpt.crewpay_runs
  for select to authenticated
  using (owner_id = (select auth.uid()) or worker_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.crewpay_runs from public, anon, authenticated;
grant select on horsegpt.crewpay_runs to authenticated;

create table if not exists horsegpt.stablecover_policies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  horse_uuid uuid,
  status text not null default 'quoted' check (status in ('quoted', 'bound', 'lapsed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_stablecover_policies_owner on horsegpt.stablecover_policies (owner_id, status);
alter table horsegpt.stablecover_policies enable row level security;
alter table horsegpt.stablecover_policies force row level security;
create policy stablecover_policies_own on horsegpt.stablecover_policies
  for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.stablecover_policies from public, anon, authenticated;
grant select on horsegpt.stablecover_policies to authenticated;

create table if not exists horsegpt.farmfund_shares (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  lender_uuid uuid,
  horse_uuid uuid,
  status text not null default 'draft' check (status in ('draft', 'shared', 'revoked')),
  created_at timestamptz not null default now()
);
create index if not exists idx_farmfund_shares_owner on horsegpt.farmfund_shares (owner_id, status);
alter table horsegpt.farmfund_shares enable row level security;
alter table horsegpt.farmfund_shares force row level security;
create policy farmfund_shares_own on horsegpt.farmfund_shares
  for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.farmfund_shares from public, anon, authenticated;
grant select on horsegpt.farmfund_shares to authenticated;

create table if not exists horsegpt.dealpapers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  counterparty_id uuid,
  horse_uuid uuid,
  kind text not null check (kind in ('contract', 'waiver', 'bill_of_sale')),
  status text not null default 'draft' check (status in ('draft', 'signed', 'renewal_due')),
  renews_on date,
  signed_at timestamptz,
  order_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists idx_dealpapers_owner on horsegpt.dealpapers (owner_id, status);
alter table horsegpt.dealpapers enable row level security;
alter table horsegpt.dealpapers force row level security;
create policy dealpapers_party on horsegpt.dealpapers
  for select to authenticated
  using (
    owner_id = (select auth.uid())
    or counterparty_id = (select auth.uid())
    or horsegpt.is_admin()
  );
revoke all on horsegpt.dealpapers from public, anon, authenticated;
grant select on horsegpt.dealpapers to authenticated;

create table if not exists horsegpt.plan_quotas (
  id uuid primary key default gen_random_uuid(),
  plan_slug text not null unique,
  proactive_ai boolean not null default false,
  storage_gb integer not null default 1,
  apps_free boolean not null default true,
  records_free boolean not null default true
);
create index if not exists idx_plan_quotas_slug on horsegpt.plan_quotas (plan_slug);
alter table horsegpt.plan_quotas enable row level security;
alter table horsegpt.plan_quotas force row level security;
create policy plan_quotas_read on horsegpt.plan_quotas
  for select to authenticated
  using ((select auth.uid()) is not null);
revoke all on horsegpt.plan_quotas from public, anon, authenticated;
grant select on horsegpt.plan_quotas to authenticated;

insert into horsegpt.plan_quotas (plan_slug, proactive_ai, storage_gb, apps_free, records_free) values
  ('free', false, 1, true, true),
  ('starter', false, 5, true, true),
  ('plus', true, 20, true, true),
  ('pro', true, 50, true, true),
  ('max', true, 100, true, true),
  ('business', true, 200, true, true)
on conflict (plan_slug) do nothing;

create or replace function horsegpt.lane4_share_verified_records(p_horse uuid, p_grantee uuid)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
declare v_id uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into core.sharing_ledger (grantor_uuid, grantee_uuid, subject_uuid, scope, status)
  values (v_uid, p_grantee, p_horse, 'team', 'active')
  returning share_uuid into v_id;
  return v_id;
end $$;

revoke all on function horsegpt.lane4_share_verified_records(uuid, uuid) from public, anon;
grant execute on function horsegpt.lane4_share_verified_records(uuid, uuid) to authenticated;
