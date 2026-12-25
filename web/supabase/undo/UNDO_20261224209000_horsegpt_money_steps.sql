-- Undo 20261224209000: money steps are not checked by the database any more. No row changes.
drop trigger if exists tradingpost_orders_steps on horsegpt.tradingpost_orders;
drop trigger if exists event_ticket_orders_steps on horsegpt.event_ticket_orders;
drop trigger if exists learn_purchases_steps on horsegpt.learn_purchases;
drop trigger if exists listing_feature_orders_steps on horsegpt.listing_feature_orders;
drop trigger if exists fundraiser_donations_steps on horsegpt.fundraiser_donations;
drop trigger if exists client_invoices_steps on horsegpt.client_invoices;
drop trigger if exists barnledger_invoices_steps on horsegpt.barnledger_invoices;
drop trigger if exists countertop_tickets_steps on horsegpt.countertop_tickets;
drop trigger if exists crewpay_runs_steps on horsegpt.crewpay_runs;
drop trigger if exists affiliate_ledger_steps on horsegpt.affiliate_ledger;
drop trigger if exists pay_intents_steps on horsegpt.pay_intents;
drop trigger if exists cash_transfers_steps on horsegpt.cash_transfers;
drop function if exists horsegpt.guard_money_step();
