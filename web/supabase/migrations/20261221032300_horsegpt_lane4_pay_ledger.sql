-- Lane 4: Yalls Pay ledger, commerce rules, webhook backoff, pool/timeouts. Additive.
-- Undo: supabase/undo/UNDO_20261221032300_horsegpt_lane4_pay_ledger.sql

create table if not exists horsegpt.commerce_rules (
  id uuid primary key default gen_random_uuid(),
  rule_key text not null unique,
  value_int integer,
  value_json jsonb not null default '{}'::jsonb,
  label text not null,
  help_text text not null,
  updated_at timestamptz not null default now()
);
create index if not exists idx_commerce_rules_key on horsegpt.commerce_rules (rule_key);
alter table horsegpt.commerce_rules enable row level security;
alter table horsegpt.commerce_rules force row level security;
create policy commerce_rules_read on horsegpt.commerce_rules
  for select to authenticated
  using ((select auth.uid()) is not null);
revoke all on horsegpt.commerce_rules from public, anon, authenticated;
grant select on horsegpt.commerce_rules to authenticated;

insert into horsegpt.commerce_rules (rule_key, value_int, value_json, label, help_text) values
  ('nec_1099_threshold_cents', 200000, '{}'::jsonb, '1099-NEC tracker', 'Year-to-date affiliate payouts at or over this amount flag 1099-NEC.'),
  ('payout_dual_key_count', 2, '{}'::jsonb, 'Dual-key payout', 'Distinct admin signatures required before a payout releases.'),
  ('webhook_backoff_base_seconds', 2, '{}'::jsonb, 'Webhook backoff base', 'Exponential backoff base in seconds for Stripe webhook retries.'),
  ('webhook_max_attempts', 8, '{}'::jsonb, 'Webhook max attempts', 'Attempts before a Stripe webhook is dead-lettered.'),
  ('public_rpc_timeout_ms', 5000, '{}'::jsonb, 'Public RPC timeout', 'Statement timeout for public search and read RPCs.'),
  ('pool_port', 6543, '{}'::jsonb, 'Supavisor pool port', 'Vercel must use Supavisor transaction pooling on this port.'),
  ('ofac_required', 1, '{}'::jsonb, 'Per-payout OFAC', 'Each payout requires a fresh OFAC screen.')
on conflict (rule_key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
values
  ('learn_affiliate_tier_bps', 'plans-billing', 'Affiliates', 'json', '{}'::jsonb, null, 'Affiliate tier split', 'Four-tier residual split in basis points.', 'high'),
  ('learn_earnings_hold_days', 'plans-billing', 'Affiliates', 'integer', '{"min":0,"max":365}'::jsonb, 'days', 'Affiliate hold days', 'Days earnings stay held before Gate 2 release.', 'high'),
  ('learn_affiliate_pool_bps', 'plans-billing', 'Affiliates', 'integer', '{"min":0,"max":10000}'::jsonb, 'bps', 'Affiliate pool share', 'Pool share of platform take paid as residuals.', 'high'),
  ('attribution_window_days', 'invites-affiliates', 'Affiliates', 'integer', '{"min":1,"max":365}'::jsonb, 'days', 'Attribution window', 'Days an invite stays attributed.', 'low'),
  ('business_lead_hold_days', 'invites-affiliates', 'Affiliates', 'integer', '{"min":1,"max":90}'::jsonb, 'days', 'Lead hold', 'Days a business lead stays held.', 'low')
on conflict (key) do nothing;

create table if not exists horsegpt.pay_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  kind text not null check (kind in ('member', 'seller', 'platform')),
  stripe_account_id text,
  onboarding_gate integer not null default 1 check (onboarding_gate in (1, 2)),
  payouts_held boolean not null default true,
  created_at timestamptz not null default now(),
  unique (owner_id, kind)
);
create index if not exists idx_pay_accounts_owner on horsegpt.pay_accounts (owner_id, kind);
alter table horsegpt.pay_accounts enable row level security;
alter table horsegpt.pay_accounts force row level security;
create policy pay_accounts_own on horsegpt.pay_accounts
  for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.pay_accounts from public, anon, authenticated;
grant select on horsegpt.pay_accounts to authenticated;

create table if not exists horsegpt.pay_intents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  kind text not null check (kind in ('checkout', 'entry_cart', 'p2p_send', 'payout')),
  amount_cents integer not null check (amount_cents > 0),
  currency text not null default 'usd',
  idempotency_key text not null unique,
  status text not null default 'started' check (status in ('started', 'paid', 'failed', 'held')),
  created_at timestamptz not null default now()
);
create index if not exists idx_pay_intents_owner on horsegpt.pay_intents (owner_id, status);
alter table horsegpt.pay_intents enable row level security;
alter table horsegpt.pay_intents force row level security;
create policy pay_intents_own on horsegpt.pay_intents
  for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.pay_intents from public, anon, authenticated;
grant select on horsegpt.pay_intents to authenticated;

create table if not exists horsegpt.payout_screens (
  id uuid primary key default gen_random_uuid(),
  payout_id uuid not null,
  owner_id uuid not null,
  ofac_status text not null default 'pending' check (ofac_status in ('pending', 'clear', 'hit')),
  tin_on_file boolean not null default false,
  w9_or_w8 boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_payout_screens_owner on horsegpt.payout_screens (owner_id, ofac_status);
create index if not exists idx_payout_screens_payout on horsegpt.payout_screens (payout_id);
alter table horsegpt.payout_screens enable row level security;
alter table horsegpt.payout_screens force row level security;
create policy payout_screens_own on horsegpt.payout_screens
  for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.payout_screens from public, anon, authenticated;
grant select on horsegpt.payout_screens to authenticated;

create table if not exists horsegpt.payout_signatures (
  id uuid primary key default gen_random_uuid(),
  payout_id uuid not null,
  signer_id uuid not null,
  created_at timestamptz not null default now(),
  unique (payout_id, signer_id)
);
create index if not exists idx_payout_signatures_signer on horsegpt.payout_signatures (signer_id, payout_id);
alter table horsegpt.payout_signatures enable row level security;
alter table horsegpt.payout_signatures force row level security;
create policy payout_signatures_admin on horsegpt.payout_signatures
  for select to authenticated
  using (horsegpt.is_admin() and (select auth.uid()) is not null);
revoke all on horsegpt.payout_signatures from public, anon, authenticated;
grant select on horsegpt.payout_signatures to authenticated;

create table if not exists horsegpt_lockbox.tax_w8 (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique,
  tin_last4 text not null check (tin_last4 ~ '^[0-9]{4}$'),
  status text not null default 'on_file' check (status in ('on_file', 'rejected')),
  created_at timestamptz not null default now()
);
alter table horsegpt_lockbox.tax_w8 enable row level security;
alter table horsegpt_lockbox.tax_w8 force row level security;
create policy tax_w8_none on horsegpt_lockbox.tax_w8
  for select to authenticated using ((select auth.uid()) is not null and false);
revoke all on horsegpt_lockbox.tax_w8 from public, anon, authenticated;

create or replace function horsegpt.commerce_rule_int(p_key text)
returns integer language sql stable security definer set search_path = '' as $$
  select r.value_int from horsegpt.commerce_rules r where r.rule_key = p_key;
$$;

create or replace function horsegpt.lane4_post_ledger(
  p_tx uuid, p_debit_account text, p_credit_account text, p_cents integer
) returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_cents is null or p_cents <= 0 then
    raise exception 'HG_BAD_VALUE: amount' using errcode = '22023';
  end if;
  insert into horsegpt.ledger_entries (tx_id, account_code, debit_cents, credit_cents)
  values (p_tx, p_debit_account, p_cents, 0), (p_tx, p_credit_account, 0, p_cents);
  if not horsegpt.ledger_tx_balanced(p_tx) then
    raise exception 'HG_LEDGER_UNBALANCED' using errcode = '22023';
  end if;
  return true;
end $$;

create or replace function horsegpt.lane4_reverse_ledger(p_tx uuid, p_reason text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_rev uuid := gen_random_uuid();
declare r record;
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can reverse a ledger tx' using errcode = '42501';
  end if;
  for r in select account_code, debit_cents, credit_cents from horsegpt.ledger_entries where tx_id = p_tx
  loop
    insert into horsegpt.ledger_entries (tx_id, account_code, debit_cents, credit_cents)
    values (v_rev, r.account_code, r.credit_cents, r.debit_cents);
  end loop;
  perform horsegpt.audit_write('lane4.ledger_reverse', 'ledger_tx', p_tx::text, null,
    jsonb_build_object('reversal', v_rev), coalesce(p_reason, 'reverse'));
  return v_rev;
end $$;

create or replace function horsegpt.lane4_reconcile_ledger()
returns table (tx_id uuid, debit_cents bigint, credit_cents bigint, balanced boolean)
language plpgsql volatile security definer set search_path = '' as $$
begin
  SET LOCAL statement_timeout = '5000';
  return query
    select e.tx_id, coalesce(sum(e.debit_cents), 0), coalesce(sum(e.credit_cents), 0),
           coalesce(sum(e.debit_cents), 0) = coalesce(sum(e.credit_cents), 0)
      from horsegpt.ledger_entries e
     group by e.tx_id;
end $$;

create or replace function horsegpt.lane4_require_idempotency(p_key text, p_route text, p_user uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_key is null or char_length(btrim(p_key)) = 0 then
    raise exception 'HG_IDEMPOTENCY_REQUIRED' using errcode = '22023';
  end if;
  insert into horsegpt.idempotency_keys (key, route, user_id, status)
  values (btrim(p_key), p_route, p_user, 'started')
  on conflict (key) do nothing;
  if not found then
    return 'replay';
  end if;
  return 'fresh';
end $$;

create or replace function horsegpt.lane4_webhook_fail(p_id uuid, p_error text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_attempts integer;
declare v_max integer;
declare v_base integer;
begin
  v_max := coalesce(horsegpt.commerce_rule_int('webhook_max_attempts'), 8);
  v_base := coalesce(horsegpt.commerce_rule_int('webhook_backoff_base_seconds'), 2);
  update horsegpt.webhook_events
     set attempts = attempts + 1,
         status = case when attempts + 1 >= v_max then 'dead' else 'failed' end,
         next_retry_at = now() + make_interval(secs => (v_base ^ least(attempts + 1, v_max)))
   where id = p_id
   returning attempts into v_attempts;
  if v_attempts >= v_max then
    insert into core.event_dlq (dedupe_key, payload, error, status)
    values ('stripe-webhook-' || p_id::text, jsonb_build_object('webhook_id', p_id), coalesce(p_error, 'webhook failed'), 'open')
    on conflict (dedupe_key) do nothing;
  end if;
end $$;

create or replace function horsegpt.lane4_public_read_timeout()
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  SET LOCAL statement_timeout = '5000';
end $$;

create or replace function horsegpt.lane4_pool_guard(p_url text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_port integer;
begin
  SET LOCAL statement_timeout = '5000';
  v_port := coalesce(horsegpt.commerce_rule_int('pool_port'), 6543);
  if p_url is null then return false; end if;
  if position(':5432' in p_url) > 0 then return false; end if;
  return position(':' || v_port::text in p_url) > 0;
end $$;

revoke all on function horsegpt.commerce_rule_int(text) from public, anon;
revoke all on function horsegpt.lane4_post_ledger(uuid, text, text, integer) from public, anon;
revoke all on function horsegpt.lane4_reverse_ledger(uuid, text) from public, anon;
revoke all on function horsegpt.lane4_reconcile_ledger() from public, anon;
revoke all on function horsegpt.lane4_require_idempotency(text, text, uuid) from public, anon;
revoke all on function horsegpt.lane4_webhook_fail(uuid, text) from public, anon;
revoke all on function horsegpt.lane4_public_read_timeout() from public, anon;
revoke all on function horsegpt.lane4_pool_guard(text) from public, anon;
grant execute on function horsegpt.commerce_rule_int(text) to authenticated;
grant execute on function horsegpt.lane4_reconcile_ledger() to authenticated;
grant execute on function horsegpt.lane4_public_read_timeout() to authenticated, anon;
grant execute on function horsegpt.lane4_pool_guard(text) to authenticated;
grant execute on function horsegpt.lane4_require_idempotency(text, text, uuid) to authenticated;
grant execute on function horsegpt.lane4_webhook_fail(uuid, text) to service_role;
grant execute on function horsegpt.lane4_post_ledger(uuid, text, text, integer) to service_role;

-- Grant service_role access for server-side pay-intent and Stripe webhook routes
grant select, insert, update on horsegpt.pay_intents, horsegpt.webhook_events to service_role;
