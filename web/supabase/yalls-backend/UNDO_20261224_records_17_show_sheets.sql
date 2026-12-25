-- Undo of 20261224_records_17_show_sheets.sql: the old lines come back, the new ones go, every reader is as it was. Before the undo of records_16.
begin;
set local statement_timeout = 0;
select records.undo_show_sheets();
do $do$ declare b text; begin
  for b in select body from records.fn_before where fn like '17 %' loop execute b; end loop;
end $do$;
delete from records.fn_before where fn like '17 %';
drop function records.apply_show_sheets(), records.undo_show_sheets(), records.plain_name(text), records.reg_key(text);
drop table records.sheet_changes, raw.show_sheet_lines, raw.show_sheets;
delete from pipeline.settings where key = 'sheet_min_pct';
commit;
