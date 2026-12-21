-- Lane 4: Yalls Cash non-custodial wallet shell, P2P, onramp. Additive.
-- Undo: supabase/undo/UNDO_20261221032400_horsegpt_lane4_cash_wallet.sql

create table if not exists horsegpt.cash_wallets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique,
  display_name text not null default 'HorseGPT Wallet',
  custody text not null default 'non_custodial' check (custody = 'non_custodial'),
  asset text not null default 'USDC' check (asset = 'USDC'),
  handle text,
  created_at timestamptz not null default now()
);
create index if not exists idx_cash_wallets_owner on horsegpt.cash_wallets (owner_id);
create index if not exists idx_cash_wallets_handle on horsegpt.cash_wallets (handle);
alter table horsegpt.cash_wallets enable row level security;
alter table horsegpt.cash_wallets force row level security;
create policy cash_wallets_own on horsegpt.cash_wallets
  for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.cash_wallets from public, anon, authenticated;
grant select on horsegpt.cash_wallets to authenticated;

create table if not exists horsegpt.cash_transfers (
  id uuid primary key default gen_random_uuid(),
  from_owner_id uuid not null,
  to_owner_id uuid,
  to_handle text,
  kind text not null check (kind in ('send', 'request', 'split', 'pay_by_handle', 'onramp', 'sub_deduct')),
  amount_cents integer not null check (amount_cents > 0),
  idempotency_key text not null unique,
  status text not null default 'pending' check (status in ('pending', 'held', 'released', 'failed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_cash_transfers_from on horsegpt.cash_transfers (from_owner_id, status);
create index if not exists idx_cash_transfers_to on horsegpt.cash_transfers (to_owner_id, status);
alter table horsegpt.cash_transfers enable row level security;
alter table horsegpt.cash_transfers force row level security;
create policy cash_transfers_party on horsegpt.cash_transfers
  for select to authenticated
  using (
    from_owner_id = (select auth.uid())
    or to_owner_id = (select auth.uid())
    or horsegpt.is_admin()
  );
revoke all on horsegpt.cash_transfers from public, anon, authenticated;
grant select on horsegpt.cash_transfers to authenticated;

create or replace function horsegpt.lane4_ensure_wallet()
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
declare v_id uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt.cash_wallets (owner_id) values (v_uid)
  on conflict (owner_id) do update set display_name = horsegpt.cash_wallets.display_name
  returning id into v_id;
  insert into horsegpt.pay_accounts (owner_id, kind, onboarding_gate, payouts_held)
  values (v_uid, 'member', 1, true)
  on conflict (owner_id, kind) do nothing;
  return v_id;
end $$;

create or replace function horsegpt.lane4_cash_transfer(
  p_kind text, p_amount integer, p_to_handle text, p_idem text
) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
declare v_to uuid;
declare v_id uuid;
declare v_fresh text;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_fresh := horsegpt.lane4_require_idempotency(p_idem, 'cash.' || p_kind, v_uid);
  if v_fresh = 'replay' then
    select t.id into v_id from horsegpt.cash_transfers t where t.idempotency_key = p_idem;
    return v_id;
  end if;
  perform horsegpt.lane4_ensure_wallet();
  if p_to_handle is not null then
    select w.owner_id into v_to from horsegpt.cash_wallets w where w.handle = p_to_handle;
  end if;
  insert into horsegpt.cash_transfers (from_owner_id, to_owner_id, to_handle, kind, amount_cents, idempotency_key, status)
  values (v_uid, v_to, p_to_handle, p_kind, p_amount, p_idem, 'pending')
  returning id into v_id;
  perform horsegpt.lane4_post_ledger(v_id, 'wallet:' || v_uid::text, 'wallet:pending', p_amount);
  return v_id;
end $$;

create or replace function horsegpt.lane4_wallet_gate()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
declare v_sigs integer := 0;
declare v_need integer;
declare v_w8 boolean := false;
declare v_w9 boolean := false;
declare g horsegpt.affiliate_gate2%rowtype;
begin
  SET LOCAL statement_timeout = '5000';
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_need := coalesce(horsegpt.commerce_rule_int('payout_dual_key_count'), 2);
  select count(*) into v_sigs from horsegpt.payout_signatures s
   where s.payout_id in (select i.id from horsegpt.pay_intents i where i.owner_id = v_uid and i.kind = 'payout');
  select exists(select 1 from horsegpt_lockbox.tax_w8 w where w.user_id = v_uid and w.status = 'on_file') into v_w8;
  select exists(select 1 from horsegpt_lockbox.tax_w9 w where w.user_id = v_uid and w.status = 'on_file') into v_w9;
  select * into g from horsegpt.affiliate_gate2 where owner_id = v_uid;
  return jsonb_build_object(
    'signatures', v_sigs,
    'dual_key_count', v_need,
    'w8_on_file', v_w8,
    'w9_on_file', v_w9,
    'agreement_version', g.agreement_version,
    'agreement_signed', g.agreement_signed_at is not null,
    'lockbox_tax', coalesce(g.lockbox_tax, false) or v_w8 or v_w9,
    'kyc_kyb', coalesce(g.kyc_kyb, false),
    'ofac_clear', coalesce(g.ofac_clear, false),
    'admin_qualified', coalesce(g.admin_qualified, false),
    'hold_until', g.hold_until,
    'stage', g.stage,
    'now_ms', (extract(epoch from clock_timestamp()) * 1000)::bigint
  );
end $$;

revoke all on function horsegpt.lane4_ensure_wallet() from public, anon;
revoke all on function horsegpt.lane4_cash_transfer(text, integer, text, text) from public, anon;
revoke all on function horsegpt.lane4_wallet_gate() from public, anon;
grant execute on function horsegpt.lane4_ensure_wallet() to authenticated;
grant execute on function horsegpt.lane4_cash_transfer(text, integer, text, text) to authenticated;
grant execute on function horsegpt.lane4_wallet_gate() to authenticated;
grant execute on function horsegpt.lane4_reverse_ledger(uuid, text) to service_role, authenticated;
grant execute on function horsegpt.lane4_pool_guard(text) to service_role;
grant execute on function horsegpt.lane4_public_read_timeout() to service_role;
