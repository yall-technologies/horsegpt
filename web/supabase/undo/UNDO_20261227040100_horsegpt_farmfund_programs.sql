-- Undo of 20261227040100_horsegpt_farmfund_programs.sql. The programs and members' answers go; run the later undo files first.
drop function if exists horsegpt.fund_check_save(uuid, jsonb);
drop function if exists horsegpt.admin_fund_program(uuid, jsonb, text);
drop table if exists horsegpt.fund_checks;
drop table if exists horsegpt.fund_programs;
delete from core.node_sources where home_table in ('fund_checks', 'fund_programs');
