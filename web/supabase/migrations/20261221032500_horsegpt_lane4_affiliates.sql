-- Lane 4: unified people+business 4-tier affiliates, outbox, Gate 2 lock. Additive.
-- Undo: supabase/undo/UNDO_20261221032500_horsegpt_lane4_affiliates.sql

create table if not exists horsegpt.affiliate_downline (
  id uuid primary key default gen_random_uuid(),
  member_identity_id uuid not null unique,
  inviter_identity_id uuid,
  node_kind text not null check (node_kind in ('person', 'organization')),
  created_at timestamptz not null default now(),
  check (inviter_identity_id is distinct from member_identity_id)
);
create index if not exists idx_affiliate_downline_inviter on horsegpt.affiliate_downline (inviter_identity_id);
create index if not exists idx_affiliate_downline_yalls on horsegpt.affiliate_downline (member_identity_id);
alter table horsegpt.affiliate_downline enable row level security;
alter table horsegpt.affiliate_downline force row level security;
create policy affiliate_downline_own on horsegpt.affiliate_downline
  for select to authenticated
  using (
    member_identity_id = (select auth.uid())
    or inviter_identity_id = (select auth.uid())
    or horsegpt.is_admin()
  );
revoke all on horsegpt.affiliate_downline from public, anon, authenticated;
grant select on horsegpt.affiliate_downline to authenticated;

create table if not exists horsegpt.lane4_outbox (
  id uuid primary key default gen_random_uuid(),
  seq bigint not null default 0,
  dedupe_key text not null unique,
  kind text not null check (kind in (
    'sale_paid', 'subscription_renewed', 'marketplace_order_settled', 'refund', 'chargeback'
  )),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'sent', 'dead')),
  created_at timestamptz not null default now()
);
create index if not exists idx_lane4_outbox_status on horsegpt.lane4_outbox (status, seq);
alter table horsegpt.lane4_outbox enable row level security;
alter table horsegpt.lane4_outbox force row level security;
create policy lane4_outbox_admin on horsegpt.lane4_outbox
  for select to authenticated
  using (horsegpt.is_admin() and (select auth.uid()) is not null);
revoke all on horsegpt.lane4_outbox from public, anon, authenticated;
grant select on horsegpt.lane4_outbox to authenticated;

create or replace function horsegpt.lane4_outbox_seq()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.seq is null or new.seq = 0 then
    select coalesce(max(o.seq), 0) + 1 into new.seq from horsegpt.lane4_outbox o;
  end if;
  return new;
end $$;
create trigger lane4_outbox_seq before insert on horsegpt.lane4_outbox
  for each row execute function horsegpt.lane4_outbox_seq();

create table if not exists horsegpt.affiliate_gate2 (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique,
  agreement_version text,
  agreement_signed_at timestamptz,
  lockbox_tax boolean not null default false,
  kyc_kyb boolean not null default false,
  ofac_clear boolean not null default false,
  admin_qualified boolean not null default false,
  hold_until timestamptz,
  stage text not null default 'pending' check (stage in ('pending', 'held', 'released')),
  created_at timestamptz not null default now()
);
create index if not exists idx_affiliate_gate2_owner on horsegpt.affiliate_gate2 (owner_id, stage);
alter table horsegpt.affiliate_gate2 enable row level security;
alter table horsegpt.affiliate_gate2 force row level security;
create policy affiliate_gate2_own on horsegpt.affiliate_gate2
  for select to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.affiliate_gate2 from public, anon, authenticated;
grant select on horsegpt.affiliate_gate2 to authenticated;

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
revoke all on function horsegpt.lane4_wallet_gate() from public, anon;
grant execute on function horsegpt.lane4_wallet_gate() to authenticated;

create or replace function horsegpt.lane4_tier_bps(p_tier integer)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare v_tiers jsonb;
begin
  select s.value into v_tiers from horsegpt.system_settings s where s.key = 'learn_affiliate_tier_bps';
  if v_tiers is null then
    v_tiers := '[4000, 3000, 2000, 1000]'::jsonb;
  end if;
  return coalesce((v_tiers ->> (p_tier - 1))::integer, 0);
end $$;

create or replace function horsegpt.lane4_hold_until()
returns timestamptz language sql stable security definer set search_path = '' as $$
  select now() + make_interval(days => horsegpt.setting_int('learn_earnings_hold_days', 14));
$$;

create or replace function horsegpt.lane4_self_referral(p_yalls uuid, p_inviter uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_yalls is not null and p_yalls = p_inviter;
$$;

create or replace function horsegpt.lane4_bind_downline(p_yalls uuid, p_inviter uuid, p_kind text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if horsegpt.lane4_self_referral(p_yalls, p_inviter) then
    raise exception 'HG_SELF_REFERRAL' using errcode = '22023';
  end if;
  insert into horsegpt.affiliate_downline (member_identity_id, inviter_identity_id, node_kind)
  values (p_yalls, p_inviter, p_kind)
  on conflict (member_identity_id) do nothing
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.lane4_accrue_tiers(p_tx uuid, p_spender uuid, p_cents integer)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare v_cursor uuid := p_spender;
declare v_tier integer := 1;
declare v_inviter uuid;
declare v_pool integer;
declare v_bps integer;
declare v_share integer;
declare v_rows integer := 0;
begin
  v_pool := horsegpt.setting_int('learn_affiliate_pool_bps', 10000);
  while v_tier <= 4 loop
    select d.inviter_identity_id into v_inviter
      from horsegpt.affiliate_downline d where d.member_identity_id = v_cursor;
    exit when v_inviter is null;
    v_bps := horsegpt.lane4_tier_bps(v_tier);
    v_share := (p_cents * v_pool * v_bps) / 100000000;
    insert into horsegpt.affiliate_ledger (tx_id, recipient_id, tier, split_bps, amount_cents, hold_until, status)
    values (p_tx, v_inviter, v_tier, v_bps, v_share, horsegpt.lane4_hold_until(), 'held');
    insert into horsegpt.affiliate_gate2 (owner_id, hold_until, stage)
    values (v_inviter, horsegpt.lane4_hold_until(), 'held')
    on conflict (owner_id) do update set stage = case
      when horsegpt.affiliate_gate2.stage = 'released' then 'released' else 'held' end;
    v_cursor := v_inviter;
    v_tier := v_tier + 1;
    v_rows := v_rows + 1;
  end loop;
  return v_rows;
end $$;

create or replace function horsegpt.lane4_enqueue_outbox(p_kind text, p_dedupe text, p_payload jsonb)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  insert into horsegpt.lane4_outbox (dedupe_key, kind, payload)
  values (p_dedupe, p_kind, coalesce(p_payload, '{}'::jsonb))
  on conflict (dedupe_key) do update set kind = horsegpt.lane4_outbox.kind
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.lane4_gate2_ready(p_owner uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare g horsegpt.affiliate_gate2%rowtype;
begin
  SET LOCAL statement_timeout = '5000';
  select * into g from horsegpt.affiliate_gate2 where owner_id = p_owner;
  if g.id is null then return false; end if;
  if g.agreement_signed_at is null or g.agreement_version is null then return false; end if;
  if not g.lockbox_tax or not g.kyc_kyb or not g.ofac_clear or not g.admin_qualified then return false; end if;
  if g.hold_until is not null and g.hold_until > now() then return false; end if;
  return true;
end $$;

create or replace function horsegpt.lane4_release_payout(p_owner uuid, p_payout uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_need integer;
declare v_sigs integer;
declare v_ofac text;
begin
  if not horsegpt.lane4_gate2_ready(p_owner) then
    return 'held';
  end if;
  select s.ofac_status into v_ofac from horsegpt.payout_screens s
   where s.payout_id = p_payout order by s.created_at desc limit 1;
  if v_ofac is distinct from 'clear' then return 'held'; end if;
  v_need := coalesce(horsegpt.commerce_rule_int('payout_dual_key_count'), 2);
  select count(*) into v_sigs from horsegpt.payout_signatures where payout_id = p_payout;
  if v_sigs < v_need then return 'held'; end if;
  update horsegpt.affiliate_gate2 set stage = 'released' where owner_id = p_owner;
  update horsegpt.affiliate_ledger set status = 'payable'
   where recipient_id = p_owner and status = 'held' and hold_until <= now();
  return 'released';
end $$;

create or replace function horsegpt.lane4_track_1099(p_owner uuid, p_cents integer)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_year integer := extract(year from now())::integer;
declare v_threshold integer;
declare v_paid integer;
begin
  v_threshold := coalesce(horsegpt.commerce_rule_int('nec_1099_threshold_cents'), 200000);
  insert into horsegpt.affiliate_tax_year (user_id, tax_year, paid_cents, threshold_cents, status)
  values (p_owner, v_year, p_cents, v_threshold, 'under')
  on conflict (user_id, tax_year) do update
    set paid_cents = horsegpt.affiliate_tax_year.paid_cents + excluded.paid_cents,
        threshold_cents = v_threshold;
  select paid_cents into v_paid from horsegpt.affiliate_tax_year
   where user_id = p_owner and tax_year = v_year;
  update horsegpt.affiliate_tax_year
     set status = case when v_paid >= v_threshold then 'over' else 'under' end
   where user_id = p_owner and tax_year = v_year;
  return case when v_paid >= v_threshold then 'over' else 'under' end;
end $$;

revoke all on function horsegpt.lane4_tier_bps(integer) from public, anon;
revoke all on function horsegpt.lane4_hold_until() from public, anon;
revoke all on function horsegpt.lane4_self_referral(uuid, uuid) from public, anon;
revoke all on function horsegpt.lane4_bind_downline(uuid, uuid, text) from public, anon;
revoke all on function horsegpt.lane4_accrue_tiers(uuid, uuid, integer) from public, anon;
revoke all on function horsegpt.lane4_enqueue_outbox(text, text, jsonb) from public, anon;
revoke all on function horsegpt.lane4_gate2_ready(uuid) from public, anon;
revoke all on function horsegpt.lane4_release_payout(uuid, uuid) from public, anon;
revoke all on function horsegpt.lane4_track_1099(uuid, integer) from public, anon;
grant execute on function horsegpt.lane4_gate2_ready(uuid) to authenticated;
grant execute on function horsegpt.lane4_tier_bps(integer) to authenticated;
grant execute on function horsegpt.lane4_bind_downline(uuid, uuid, text) to authenticated;
grant execute on function horsegpt.lane4_release_payout(uuid, uuid) to authenticated;
grant execute on function horsegpt.lane4_track_1099(uuid, integer) to authenticated;
grant execute on function horsegpt.lane4_self_referral(uuid, uuid) to authenticated;
grant execute on function horsegpt.lane4_enqueue_outbox(text, text, jsonb) to service_role;
grant execute on function horsegpt.lane4_accrue_tiers(uuid, uuid, integer) to service_role;
