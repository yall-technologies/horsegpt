-- Undo: sending goes back to how it was. Payments already made stay on the list, without their notes and partner references.
drop function if exists horsegpt.cash_send_facts(uuid);
drop function if exists horsegpt.cash_account(uuid);
drop function if exists horsegpt.cash_balance_save(uuid, text, bigint);
drop function if exists horsegpt.cash_send_finish(uuid, boolean, text, text);
drop function if exists horsegpt.cash_send(text, integer, text, uuid, text);
drop function if exists horsegpt.cash_spendable(uuid);
drop function if exists horsegpt.cash_old_enough(uuid);
alter table horsegpt.cash_transfers drop column if exists accepted_at;
alter table horsegpt.cash_transfers drop column if exists failure;
alter table horsegpt.cash_transfers drop column if exists finished_at;
alter table horsegpt.cash_transfers drop column if exists partner_ref;
alter table horsegpt.cash_transfers drop column if exists note;
alter table horsegpt.cash_wallets drop column if exists partner_balance_at;
alter table horsegpt.cash_wallets drop column if exists partner_balance_cents;
alter table horsegpt.cash_wallets drop column if exists partner_account;
delete from horsegpt.setting_definitions where key in ('cash_send_max_cents', 'cash_send_day_max_cents', 'cash_send_age', 'cash_notice');
delete from horsegpt.system_settings where key in ('cash_send_max_cents', 'cash_send_day_max_cents', 'cash_send_age', 'cash_notice');
delete from horsegpt.feature_flags where key = 'cash_money_on';
