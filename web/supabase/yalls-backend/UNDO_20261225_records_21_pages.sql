-- Undo of 20261225_records_21_pages.sql: takes back the pages, links, list names and page names the job added,
-- puts the old totals back, and lets go of any join, suggestion or split a later night built on one of its pages. Before the undo of records_20.
begin;
set local statement_timeout = 0;
do $do$ declare b text; begin
  for b in select body from records.fn_before where fn like '21 %' loop execute b; end loop;
end $do$;
delete from records.fn_before where fn like '21 %';
select records.undo_pages();
delete from horsegpt_read.ent_no_person where note = 'records_21';
delete from horsegpt_read.ent_word where list = 'not_a_person' and word = 'non member|scratch(ed)?( scratch| rider)?';
delete from records.settings where key in ('page_word_letters', 'page_foaled_from', 'page_age_from', 'page_age_to');
drop function records.undo_pages(), records.read_pages(), records.make_pages(), records.place_names(), records.on_page(), records.add_names(), records.no_mark(text, text, boolean), records.is_line(text, text);
drop table records.no_page, records.list_adds, records.page_waiting, records.page_names, records.page_links, records.page_changes;
commit;
