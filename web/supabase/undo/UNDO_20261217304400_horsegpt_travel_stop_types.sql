-- Removes the stop types, map link and "we stayed here" dates. The stops themselves stay.
drop function if exists horsegpt.travel_stop_stats(uuid[]);
drop table if exists horsegpt.travel_stop_stays;
drop index if exists horsegpt.travel_stops_type_idx;
alter table horsegpt.travel_stops drop column if exists map_url;
alter table horsegpt.travel_stops drop column if exists stop_type;
