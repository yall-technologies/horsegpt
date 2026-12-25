-- Undo of 20261225_records_21_pages.sql: takes back only the pages and links the job made and puts the old totals back. Before the undo of records_20.
begin;
set local statement_timeout = 0;
do $do$ declare b text; begin
  for b in select body from records.fn_before where fn like '21 %' loop execute b; end loop;
end $do$;
delete from records.fn_before where fn like '21 %';
select records.undo_pages();
delete from horsegpt_read.ent_no_person where note = 'records_21';
delete from horsegpt_read.ent_word where list = 'not_a_person' and word = 'non member|scratch(ed)?( scratch| rider)?';
drop function records.undo_pages();
drop function records.read_pages();
drop function records.is_line(text, text);
drop table records.no_page;
drop table records.page_links;
drop table records.page_changes;
commit;
