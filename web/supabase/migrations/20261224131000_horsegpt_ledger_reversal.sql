-- Undoing a settled sale in the money ledger. Three faults found in the Dec 24 2026 check:
-- 1. Every undo failed, because the log refuses a digit in the action name and the old name had one.
-- 2. The same sale could be undone again and again, an undo could itself be undone, and an unknown id looked like a success.
-- 3. Only the ledger was undone: inviters kept their shares, the order stayed settled and the seller's books kept the income.
-- Changes no member data. The horse's owner and the bill of sale are left alone: a refund doesn't prove the horse went back.
-- Undo: web/supabase/undo/UNDO_20261224131000_horsegpt_ledger_reversal.sql

alter table horsegpt.ledger_entries add column if not exists reverses_tx uuid;
comment on column horsegpt.ledger_entries.reverses_tx is 'On an undo line: the ledger entry it takes back. Empty on every other line.';
alter table horsegpt.affiliate_ledger add column if not exists share_bps integer check (share_bps between 0 and 10000);
comment on column horsegpt.affiliate_ledger.share_bps is 'The share of the pool this line was paid at, as set in Admin that day. Empty on older lines: split_bps was the share.';
create index if not exists idx_ledger_entries_reverses on horsegpt.ledger_entries (reverses_tx) where reverses_tx is not null;

create or replace function horsegpt.lane4_reverse_ledger(p_tx uuid, p_reason text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_rev uuid := gen_random_uuid();
  v_order text;
  v_shares integer;
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can reverse a ledger tx' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('ledger_reverse:' || p_tx::text, 0));
  if not exists (select 1 from horsegpt.ledger_entries e where e.tx_id = p_tx) then
    raise exception 'HG_NOT_FOUND: ledger entry' using errcode = '22023';
  end if;
  if exists (select 1 from horsegpt.ledger_entries e where e.tx_id = p_tx and e.reverses_tx is not null) then
    raise exception 'HG_IS_REVERSAL: this entry is itself an undo' using errcode = '22023';
  end if;
  if exists (select 1 from horsegpt.ledger_entries e where e.reverses_tx = p_tx) then
    raise exception 'HG_ALREADY_REVERSED: ledger entry' using errcode = '22023';
  end if;

  insert into horsegpt.ledger_entries (tx_id, account_code, debit_cents, credit_cents, reverses_tx)
  select v_rev, e.account_code, e.credit_cents, e.debit_cents, p_tx
    from horsegpt.ledger_entries e where e.tx_id = p_tx;
  if not horsegpt.ledger_tx_balanced(v_rev) then
    raise exception 'HG_LEDGER_UNBALANCED' using errcode = '22023';
  end if;

  -- Shares already paid out come off the inviter's next payout; shares not paid yet are simply cancelled.
  insert into horsegpt.affiliate_ledger (tx_id, recipient_id, dual_recipient_business_id, tier, split_bps, share_bps, amount_cents, hold_until, status)
  select v_rev, a.recipient_id, a.dual_recipient_business_id, a.tier, a.split_bps, a.share_bps, -a.amount_cents, now(), 'held'
    from horsegpt.affiliate_ledger a where a.tx_id = p_tx and a.status = 'paid';
  update horsegpt.affiliate_ledger set status = 'reversed' where tx_id = p_tx and status in ('held', 'payable');
  get diagnostics v_shares = row_count;

  -- A marketplace sale posts under its own order id.
  update horsegpt.tradingpost_orders set status = 'refunded' where id = p_tx and status = 'settled' returning status into v_order;
  insert into horsegpt.barnledger_entries (owner_id, barn_uuid, horse_uuid, category_key, amount_cents, occurred_on, memo)
  select b.owner_id, b.barn_uuid, b.horse_uuid, b.category_key, -b.amount_cents, current_date, 'Refund of a TradingPost sale'
    from horsegpt.barnledger_entries b where b.source_order_id = p_tx;

  perform horsegpt.audit_write('wallet.ledger_reverse', 'ledger_tx', p_tx::text, null,
    jsonb_build_object('reversal', v_rev, 'order_status', v_order, 'shares_cancelled', v_shares), coalesce(p_reason, 'reverse'));
  return v_rev;
end $$;
