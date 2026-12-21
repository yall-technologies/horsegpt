-- Lane 1 Business Owner Studio: discount codes, promo kit, scheduler. Additive.
-- Undo: supabase/undo/UNDO_20261221010900_horsegpt_lane1_studio.sql

create table if not exists horsegpt.studio_discount_codes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  code text not null check (code ~ '^[A-Z0-9]{4,16}$'),
  percent_off integer not null check (percent_off between 1 and 100),
  status text not null default 'active' check (status in ('active', 'paused')),
  created_at timestamptz not null default now(),
  unique (business_id, code)
);
create index if not exists idx_studio_discount_codes_business on horsegpt.studio_discount_codes (business_id, status);
alter table horsegpt.studio_discount_codes enable row level security;
alter table horsegpt.studio_discount_codes force row level security;
drop policy if exists studio_discount_codes_owner on horsegpt.studio_discount_codes;
create policy studio_discount_codes_owner on horsegpt.studio_discount_codes
  for select to authenticated
  using (business_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.studio_discount_codes from public, anon, authenticated;
grant select on horsegpt.studio_discount_codes to authenticated;

create table if not exists horsegpt.studio_promo_kits (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  tier text not null check (tier in ('starter', 'barn', 'ranch', 'circuit')),
  qr_path text,
  created_at timestamptz not null default now()
);
create index if not exists idx_studio_promo_kits_business on horsegpt.studio_promo_kits (business_id, tier);
alter table horsegpt.studio_promo_kits enable row level security;
alter table horsegpt.studio_promo_kits force row level security;
drop policy if exists studio_promo_kits_owner on horsegpt.studio_promo_kits;
create policy studio_promo_kits_owner on horsegpt.studio_promo_kits
  for select to authenticated
  using (business_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.studio_promo_kits from public, anon, authenticated;
grant select on horsegpt.studio_promo_kits to authenticated;

create table if not exists horsegpt.studio_channel_posts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  channel text not null check (channel in ('corral', 'site', 'facebook')),
  body text not null check (char_length(body) between 1 and 2000),
  scheduled_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'posted', 'cancelled')),
  created_at timestamptz not null default now()
);
create index if not exists idx_studio_channel_posts_business on horsegpt.studio_channel_posts (business_id, status, scheduled_at);
alter table horsegpt.studio_channel_posts enable row level security;
alter table horsegpt.studio_channel_posts force row level security;
drop policy if exists studio_channel_posts_owner on horsegpt.studio_channel_posts;
create policy studio_channel_posts_owner on horsegpt.studio_channel_posts
  for select to authenticated
  using (business_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.studio_channel_posts from public, anon, authenticated;
grant select on horsegpt.studio_channel_posts to authenticated;
