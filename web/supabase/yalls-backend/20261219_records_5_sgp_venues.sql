-- Adds the SGP (sgpevents.net) event list as a venue source in records.venue_mentions, then refreshes places and
-- asks. Add-only: the view keeps every column and every other source; one more source branch is added.
-- Undo: UNDO_20261219_records_5_sgp_venues.sql
do $$
declare d text; branch text := $b$
        UNION ALL
         SELECT 'raw.sgp_events_pull'::text, 'sgp'::text, sgp_events_pull.event_id, sgp_events_pull.venue,
            NULL::text, NULL::text,
            NULLIF(trim(split_part(sgp_events_pull.city_state, ',', 1)), ''::text),
            NULLIF(trim(split_part(sgp_events_pull.city_state, ',', 2)), ''::text),
            NULL::text, NULL::text, sgp_events_pull.event_name,
            CASE WHEN sgp_events_pull.dates_text ~ '^\d{1,2}/\d{1,2}/\d{4}'
                 THEN to_char(to_date(substring(sgp_events_pull.dates_text from '^\d{1,2}/\d{1,2}/\d{4}'), 'MM/DD/YYYY'), 'YYYY-MM-DD')
            END,
            sgp_events_pull.source_url, sgp_events_pull.source_url, sgp_events_pull.pulled_at
           FROM raw.sgp_events_pull
        )
 SELECT m.src_table$b$;
begin
  d := pg_get_viewdef('records.venue_mentions'::regclass, true);
  if position('raw.sgp_events_pull' in d) > 0 then return; end if;
  if position(E'\n        )\n SELECT m.src_table' in d) = 0 then raise exception 'view text not as expected'; end if;
  execute 'create or replace view records.venue_mentions as ' || replace(d, E'\n        )\n SELECT m.src_table', branch);
end $$;

insert into records.field_sources (source_table, source_column, entity_kind, field_key, how) values
  ('raw.sgp_events_pull', 'venue', 'place', 'name', 'as is'),
  ('raw.sgp_events_pull', 'city_state', 'place', 'city', 'split "City, ST"'),
  ('raw.sgp_events_pull', 'city_state', 'place', 'state', 'split "City, ST"')
on conflict do nothing;

select records.refresh_places();
select records.refresh_asks();
