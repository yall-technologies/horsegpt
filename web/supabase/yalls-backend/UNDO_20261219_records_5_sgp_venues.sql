-- Takes the SGP branch back out of records.venue_mentions, then removes the links, values and asks it made.
do $$
declare d text; i int; j int;
begin
  d := pg_get_viewdef('records.venue_mentions'::regclass, true);
  i := position(E'\n        UNION ALL\n         SELECT ''raw.sgp_events_pull''' in d);
  if i = 0 then return; end if;
  j := position(E'\n        )\n SELECT m.src_table' in substr(d, i));
  execute 'create or replace view records.venue_mentions as ' || substr(d, 1, i - 1) || substr(d, i + j - 1);
end $$;
delete from records.field_sources where source_table = 'raw.sgp_events_pull';
-- Remove what the SGP branch made: its links, its values, and its asks (answers people gave stay in place).
delete from records.field_values where src_table = 'raw.sgp_events_pull';
delete from records.place_links where src_table = 'raw.sgp_events_pull';
delete from records.asks where entity_ref like 'raw.sgp_events_pull:%' and status <> 'answered';
