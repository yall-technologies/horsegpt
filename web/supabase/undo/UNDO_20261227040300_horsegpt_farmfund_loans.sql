-- Undo of 20261227040300_horsegpt_farmfund_loans.sql. Loans and their payment plans go for good; interest already written in Money and debts listed there stay.
delete from horsegpt.calendar_events where source_table = 'fund_loans';
drop trigger if exists horsegpt_fund_handover on auth.users;
drop trigger if exists barn_members_fund_reminders on horsegpt.barn_members;
drop function if exists horsegpt.fund_barn_handover();
drop function if exists horsegpt.fund_barn_reminders();
drop function if exists horsegpt.fund_loan_drop(uuid);
drop function if exists horsegpt.fund_loan_unpay(uuid);
drop function if exists horsegpt.fund_loan_pay(uuid, date, text);
drop function if exists horsegpt.fund_loan_save(uuid, jsonb);
drop function if exists horsegpt.fund_loan_calendar(uuid);
drop function if exists horsegpt.fund_every_months(text);
drop table if exists horsegpt.fund_loan_payments;
drop table if exists horsegpt.fund_loans;
delete from core.node_sources where home_table in ('fund_loan_payments', 'fund_loans');
