-- Undo of 20261225_records_23_show_numbers.sql: the Italian shows get their bare numbers back. Before the undo of records_22.
begin;
set local statement_timeout = 0;
do $do$
declare refs text[] := (select array_agg(distinct substr(source_event_id, 6)) from barrel_db.results where source_platform = 'bpitaly' and source_event_id ~ '^bpit-[0-9]+$');
begin
  update barrel_db.results set source_event_id = substr(source_event_id, 6) where source_platform = 'bpitaly' and source_event_id ~ '^bpit-[0-9]+$';
  perform horsegpt_read.count_events(refs || (select array_agg('bpit-' || x) from unnest(refs) x));
end $do$;
drop function horsegpt_read.count_events(text[]);
drop function horsegpt_read.shared_event_numbers();
commit;
