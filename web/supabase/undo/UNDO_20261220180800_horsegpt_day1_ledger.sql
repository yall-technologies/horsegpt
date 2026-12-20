-- Undo Day-1 ledger.
drop function if exists horsegpt.studio_retry_webhook(uuid, text);
drop function if exists horsegpt.ledger_tx_balanced(uuid);
drop trigger if exists ledger_entries_no_update on horsegpt.ledger_entries;
drop function if exists horsegpt.ledger_entries_immutable();
drop table if exists horsegpt.webhook_events;
drop table if exists horsegpt.idempotency_keys;
drop table if exists horsegpt.ledger_entries;
drop table if exists horsegpt_lockbox.tax_w9;
drop table if exists horsegpt.affiliate_tax_year;
drop table if exists horsegpt.affiliate_ledger;
