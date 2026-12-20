-- Day-1 affiliate ledger, tax W9 lockbox, idempotency, webhook events, outbound DLQ. Additive.
-- Undo: supabase/undo/UNDO_20261220180800_horsegpt_day1_ledger.sql

create table if not exists horsegpt.affiliate_ledger (
  id uuid primary key default gen_random_uuid(),
  tx_id uuid not null,
  recipient_id uuid not null,
  dual_recipient_business_id uuid,
  tier smallint not null check (tier between 1 and 4),
  split_bps integer not null check (split_bps in (4000, 3000, 2000, 1000)),
  amount_cents integer not null,
  hold_until timestamptz not null default (now() + interval '14 days'),
  status text not null default 'held' check (status in ('held', 'payable', 'paid', 'reversed')),
  tax_year integer not null default extract(year from now())::int,
  created_at timestamptz not null default now()
);
create index if not exists idx_affiliate_ledger_recipient on horsegpt.affiliate_ledger (recipient_id, status);
create index if not exists idx_affiliate_ledger_tx on horsegpt.affiliate_ledger (tx_id);
alter table horsegpt.affiliate_ledger enable row level security;
alter table horsegpt.affiliate_ledger force row level security;
create policy affiliate_ledger_own on horsegpt.affiliate_ledger
  for select to authenticated using (recipient_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.affiliate_ledger from public, anon, authenticated;
grant select on horsegpt.affiliate_ledger to authenticated;

create table if not exists horsegpt.affiliate_tax_year (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  tax_year integer not null,
  paid_cents integer not null default 0,
  threshold_cents integer not null default 200000,
  status text not null default 'under' check (status in ('under', 'over', 'filed')),
  unique (user_id, tax_year)
);
create index if not exists idx_affiliate_tax_year_user on horsegpt.affiliate_tax_year (user_id, status);
alter table horsegpt.affiliate_tax_year enable row level security;
alter table horsegpt.affiliate_tax_year force row level security;
create policy affiliate_tax_year_own on horsegpt.affiliate_tax_year
  for select to authenticated using (user_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.affiliate_tax_year from public, anon, authenticated;
grant select on horsegpt.affiliate_tax_year to authenticated;

create table if not exists horsegpt_lockbox.tax_w9 (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique,
  legal_name text not null,
  tin_last4 text not null check (tin_last4 ~ '^[0-9]{4}$'),
  status text not null default 'on_file' check (status in ('on_file', 'rejected')),
  created_at timestamptz not null default now()
);
alter table horsegpt_lockbox.tax_w9 enable row level security;
alter table horsegpt_lockbox.tax_w9 force row level security;
create policy tax_w9_none on horsegpt_lockbox.tax_w9 for select to authenticated using (false);
revoke all on horsegpt_lockbox.tax_w9 from public, anon, authenticated;

create table if not exists horsegpt.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  tx_id uuid not null,
  account_code text not null,
  debit_cents integer not null default 0 check (debit_cents >= 0),
  credit_cents integer not null default 0 check (credit_cents >= 0),
  status text not null default 'posted' check (status in ('posted')),
  created_at timestamptz not null default now(),
  check (debit_cents = 0 or credit_cents = 0)
);
create index if not exists idx_ledger_entries_tx on horsegpt.ledger_entries (tx_id, status);
alter table horsegpt.ledger_entries enable row level security;
alter table horsegpt.ledger_entries force row level security;
create policy ledger_entries_admin on horsegpt.ledger_entries
  for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.ledger_entries from public, anon, authenticated;
grant select on horsegpt.ledger_entries to authenticated;

create or replace function horsegpt.ledger_entries_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'HG_LEDGER_IMMUTABLE: ledger rows cannot change' using errcode = '22023';
end $$;
revoke all on function horsegpt.ledger_entries_immutable() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'ledger_entries_no_update') then
    create trigger ledger_entries_no_update
      before update or delete on horsegpt.ledger_entries
      for each row execute function horsegpt.ledger_entries_immutable();
  end if;
end $$;

create or replace function horsegpt.ledger_tx_balanced(p_tx uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(sum(debit_cents), 0) = coalesce(sum(credit_cents), 0)
    from horsegpt.ledger_entries where tx_id = p_tx;
$$;
revoke all on function horsegpt.ledger_tx_balanced(uuid) from public, anon;
grant execute on function horsegpt.ledger_tx_balanced(uuid) to authenticated;

create table if not exists horsegpt.idempotency_keys (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  route text not null,
  user_id uuid,
  status text not null default 'started' check (status in ('started', 'done', 'failed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_idempotency_keys_user on horsegpt.idempotency_keys (user_id, status);
alter table horsegpt.idempotency_keys enable row level security;
alter table horsegpt.idempotency_keys force row level security;
create policy idempotency_keys_admin on horsegpt.idempotency_keys
  for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.idempotency_keys from public, anon, authenticated;
grant select on horsegpt.idempotency_keys to authenticated;

create table if not exists horsegpt.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  payload_hash text not null,
  status text not null default 'received' check (status in ('received', 'processed', 'failed', 'dead')),
  attempts integer not null default 0,
  next_retry_at timestamptz,
  created_at timestamptz not null default now(),
  unique (provider, event_id)
);
create index if not exists idx_webhook_events_status on horsegpt.webhook_events (status, next_retry_at);
alter table horsegpt.webhook_events enable row level security;
alter table horsegpt.webhook_events force row level security;
create policy webhook_events_admin on horsegpt.webhook_events
  for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.webhook_events from public, anon, authenticated;
grant select on horsegpt.webhook_events to authenticated;

alter table horsegpt.outbound_events add column if not exists dead_lettered_at timestamptz;
alter table horsegpt.outbound_events add column if not exists retry_count integer not null default 0;
alter table horsegpt.outbound_events add column if not exists next_retry_at timestamptz;
alter table horsegpt.outbound_events add column if not exists last_error text;

create or replace function horsegpt.studio_retry_webhook(p_id uuid, p_reason text)
returns horsegpt.webhook_events
language plpgsql volatile security definer set search_path = '' as $$
declare v_row horsegpt.webhook_events;
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can retry a webhook' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: reason' using errcode = '22023';
  end if;
  update horsegpt.webhook_events
     set status = 'received', next_retry_at = now(), attempts = attempts + 1
   where id = p_id
   returning * into v_row;
  if v_row.id is null then
    raise exception 'HG_NOT_FOUND: webhook' using errcode = '22023';
  end if;
  perform horsegpt.audit_write('studio.webhook_retry', 'webhook_event', v_row.id::text, null,
    jsonb_build_object('status', v_row.status), btrim(p_reason));
  return v_row;
end $$;
revoke all on function horsegpt.studio_retry_webhook(uuid, text) from public, anon;
grant execute on function horsegpt.studio_retry_webhook(uuid, text) to authenticated;
