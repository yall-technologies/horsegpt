-- Undo of 20261224_records_14_prca.sql: every run, rodeo and reader goes back as it was. Run records.undo_recount() first if the lists were counted again.
-- Before the undo of records_13.
begin;
set local statement_timeout = 0;
select records.undo_run_fixes('prca');
delete from records.run_fixes where source = 'prca';
delete from prca_db.rodeos r using records.prca_named n where n.rodeo_id = r.rodeo_id;
do $do$ declare b text; begin
  for b in select body from records.fn_before where fn like '14 %' loop execute b; end loop;
end $do$;
delete from records.fn_before where fn like '14 %';
drop function records.plan_prca_fixes(), records.name_prca_rodeos(), records.prca_round(text);
drop table records.prca_named;
alter table records.run_fixes drop constraint run_fixes_how_check, add constraint run_fixes_how_check
  check (how in ('same row', 'only match', 'first name only', 'horse was the rider', 'columns were off', 'whole line was the rider'));
commit;
