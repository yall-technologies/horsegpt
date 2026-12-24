-- Undo SAAS-047. The tries go with the table; payouts keep the status they have, and notices already sent stay.
drop function if exists horsegpt.payout_retry(uuid);
drop function if exists horsegpt.my_payouts();
drop function if exists horsegpt.svc_payout_result(text, text, text, text, uuid);
drop table if exists horsegpt_lockbox.payout_tries;
delete from horsegpt.setting_definitions where key = 'payout_retry_per_day';
delete from horsegpt.system_settings where key = 'payout_retry_per_day';
