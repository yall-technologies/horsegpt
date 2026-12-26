-- Undo of 20261226_records_37_swapped_and_numbered.sql: the words stand where the office printed them again. Before the undo of records_36.
begin;
set local statement_timeout = 0;
select records.unmend_lines('swapped_and_numbered');
drop function records.unmend_lines(text);
drop function records.mend_lines(text);
alter table records.columns_kept drop column source;
commit;
