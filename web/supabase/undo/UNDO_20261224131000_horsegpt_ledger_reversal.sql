-- Undo 20261224131000: puts the old function back. Entries made while it was live stay, because the ledger is never edited.
-- The column goes only when no undo line uses it, so the link between an undo and its sale is never lost.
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

do $$ begin
  if not exists (select 1 from horsegpt.ledger_entries where reverses_tx is not null) then
    drop index if exists horsegpt.idx_ledger_entries_reverses;
    alter table horsegpt.ledger_entries drop column if exists reverses_tx;
  end if;
end $$;
do $$ begin
  if not exists (select 1 from horsegpt.affiliate_ledger where share_bps is not null) then
    alter table horsegpt.affiliate_ledger drop column if exists share_bps;
  end if;
end $$;
