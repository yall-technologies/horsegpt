-- Undo of 20261224191000_horsegpt_request_id: the request numbers saved so far are lost with their columns. Nothing else changes.
alter table horsegpt.audit_log drop column if exists request_id;
alter table horsegpt.webhook_events drop column if exists request_id;
alter table horsegpt.outbound_events drop column if exists request_id;
alter table horsegpt_lockbox.stripe_events drop column if exists request_id;
drop function if exists horsegpt.request_id();
