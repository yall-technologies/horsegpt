-- Undo of 20261226000500_horsegpt_money_reports.sql. Put the older web version back first.
delete from core.node_sources where home_table = 'money_skips';
drop function if exists horsegpt.money_horse_names(uuid, uuid);
drop function if exists horsegpt.money_found_add(text, uuid, uuid);
drop function if exists horsegpt.money_found();
drop function if exists horsegpt.money_lines(uuid, uuid, date, date, text, uuid, uuid, text, integer, integer);
drop function if exists horsegpt.money_totals(uuid, uuid, date, date);
drop function if exists horsegpt.money_all_lines(uuid, uuid, date, date);
drop table if exists horsegpt.money_skips;
