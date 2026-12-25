-- Undo of 20261225_records_24_show_facts.sql: the two readers go back to what they were; pages the new lists gave a name or producer lose them again.
-- Before the undo of records_23.
begin;
set local statement_timeout = 0;
do $do$
declare b text;
begin
  for b in select body from records.fn_before where fn like '24 %' loop execute b; end loop;
end $do$;
delete from records.fn_before where fn like '24 %';
delete from horsegpt_read.ent_event e where not e.made and e.wpra_id is null and not exists (select 1 from raw.events v where v.platform = e.platform and v.event_id = e.event_ref);
select horsegpt_read.names_events();
drop function horsegpt_read.read_event_facts();
drop function horsegpt_read.read_list_shows();
drop function horsegpt_read.pair(text, text);
drop function horsegpt_read.place_of(text);
drop function horsegpt_read.us_day(text);
drop table horsegpt_read.event_facts, horsegpt_read.list_shows, raw.bbr_shows;
delete from records.settings where key like 'list_show%';
commit;
