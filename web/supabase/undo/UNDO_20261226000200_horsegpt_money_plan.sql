-- Undo of 20261226000200_horsegpt_money_plan.sql. Put the older web version back first. Bills, budgets and goals added since are lost; expenses already written stay.
delete from core.node_sources where home_table in ('money_bills', 'money_bill_horses', 'money_budgets', 'money_goals', 'money_goal_adds');
delete from horsegpt.calendar_events where source_table = 'money_bills';
drop function if exists horsegpt.money_bill_drop(uuid);
drop function if exists horsegpt.money_bill_reopen(uuid);
drop function if exists horsegpt.money_bill_done(uuid, boolean, date, bigint, text);
drop function if exists horsegpt.money_bill_save(uuid, jsonb);
drop function if exists horsegpt.money_bill_calendar(uuid);
drop table if exists horsegpt.money_goal_adds;
drop table if exists horsegpt.money_goals;
drop table if exists horsegpt.money_budgets;
drop table if exists horsegpt.money_bill_horses;
drop table if exists horsegpt.money_bills;
drop function if exists horsegpt.money_next_due(date, text, integer);
