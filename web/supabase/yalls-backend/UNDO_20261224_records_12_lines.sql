-- Undo of 20261224_records_12_lines.sql: puts every name back as it was, then drops the rules. Run records.undo_recount() first if the lists were counted again.
begin;
set local statement_timeout = 0;
select records.undo_run_fixes('line');
delete from records.run_fixes where source = 'line';
drop function records.plan_line_fixes();
drop table records.line_rules;
alter table records.run_fixes drop constraint run_fixes_how_check, add constraint run_fixes_how_check
  check (how in ('same row', 'only match', 'first name only', 'horse was the rider', 'columns were off'));
commit;
