-- Undo for 20261226151000_horsegpt_seller_notices.sql. Put the older app code back first: the newer code calls this function.
-- Loses only the note of which seller a notice came from; the notices stay.
drop function if exists horsegpt.svc_seller_account_known(text);
drop function if exists horsegpt.tell_staff(text, text, text, text, text);
drop index if exists horsegpt.idx_pay_accounts_stripe;
alter table horsegpt.webhook_events drop column if exists account;
