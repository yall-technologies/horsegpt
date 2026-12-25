-- Money only moves forward, one real step at a time (SAAS-159). A finished order could be set back to open by any
-- server code; now the database refuses a step that isn't on that table's list, whoever asks. No row changes.
-- UNDO: supabase/undo/UNDO_20261224209000_horsegpt_money_steps.sql

-- The allowed steps are the trigger's own arguments, written "from>to", so each list sits beside its table below.
create or replace function horsegpt.guard_money_step() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status
     and not (coalesce(old.status, '') || '>' || coalesce(new.status, '') = any (tg_argv)) then
    raise exception 'HG_BAD_STEP: % can''t go from % to %', tg_table_name, old.status, new.status using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function horsegpt.guard_money_step() from public, anon, authenticated;

drop trigger if exists tradingpost_orders_steps on horsegpt.tradingpost_orders;
create trigger tradingpost_orders_steps before update of status on horsegpt.tradingpost_orders
  for each row execute function horsegpt.guard_money_step('open>paid', 'paid>settled', 'paid>refunded', 'settled>refunded');
drop trigger if exists event_ticket_orders_steps on horsegpt.event_ticket_orders;
create trigger event_ticket_orders_steps before update of status on horsegpt.event_ticket_orders
  for each row execute function horsegpt.guard_money_step('paid>refunded');
drop trigger if exists learn_purchases_steps on horsegpt.learn_purchases;
create trigger learn_purchases_steps before update of status on horsegpt.learn_purchases
  for each row execute function horsegpt.guard_money_step('pending>paid', 'pending>canceled', 'canceled>paid', 'paid>refunded');
drop trigger if exists listing_feature_orders_steps on horsegpt.listing_feature_orders;
create trigger listing_feature_orders_steps before update of status on horsegpt.listing_feature_orders
  for each row execute function horsegpt.guard_money_step('pending>paid', 'pending>cancelled', 'cancelled>paid');
drop trigger if exists fundraiser_donations_steps on horsegpt.fundraiser_donations;
create trigger fundraiser_donations_steps before update of status on horsegpt.fundraiser_donations
  for each row execute function horsegpt.guard_money_step('pending>paid', 'pending>failed', 'failed>paid', 'paid>refunded');
drop trigger if exists client_invoices_steps on horsegpt.client_invoices;
create trigger client_invoices_steps before update of status on horsegpt.client_invoices
  for each row execute function horsegpt.guard_money_step('draft>sent', 'draft>void', 'sent>paid', 'sent>overdue', 'sent>void', 'overdue>paid', 'overdue>void');
drop trigger if exists barnledger_invoices_steps on horsegpt.barnledger_invoices;
create trigger barnledger_invoices_steps before update of status on horsegpt.barnledger_invoices
  for each row execute function horsegpt.guard_money_step('open>paid', 'open>void');
drop trigger if exists countertop_tickets_steps on horsegpt.countertop_tickets;
create trigger countertop_tickets_steps before update of status on horsegpt.countertop_tickets
  for each row execute function horsegpt.guard_money_step('quoted>paid', 'quoted>void');
drop trigger if exists crewpay_runs_steps on horsegpt.crewpay_runs;
create trigger crewpay_runs_steps before update of status on horsegpt.crewpay_runs
  for each row execute function horsegpt.guard_money_step('held>paid');
drop trigger if exists affiliate_ledger_steps on horsegpt.affiliate_ledger;
create trigger affiliate_ledger_steps before update of status on horsegpt.affiliate_ledger
  for each row execute function horsegpt.guard_money_step('held>payable', 'held>reversed', 'payable>held', 'payable>reversed', 'payable>paid');
drop trigger if exists pay_intents_steps on horsegpt.pay_intents;
create trigger pay_intents_steps before update of status on horsegpt.pay_intents
  for each row execute function horsegpt.guard_money_step('started>paid', 'started>failed', 'started>held', 'held>started', 'held>paid', 'held>failed', 'failed>started');
drop trigger if exists cash_transfers_steps on horsegpt.cash_transfers;
create trigger cash_transfers_steps before update of status on horsegpt.cash_transfers
  for each row execute function horsegpt.guard_money_step('pending>held', 'pending>released', 'pending>failed', 'held>released', 'held>failed');
