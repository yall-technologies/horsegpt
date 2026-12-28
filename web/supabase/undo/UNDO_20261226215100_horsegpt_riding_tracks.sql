-- Undoes 20261226215100. Rides stay; their who-sees-it choice, weather, climb and day type are lost, and so are tracks, markers, runs, devices and heart rate.
drop trigger if exists training_logs_unasked on horsegpt.training_logs;
drop function if exists horsegpt._ride_unasked();
drop policy if exists training_logs_only_me on horsegpt.training_logs;
alter table horsegpt.training_logs drop constraint if exists training_logs_track_fkey;
alter table horsegpt.training_logs drop column if exists day_type, drop column if exists visibility, drop column if exists started_at, drop column if exists climb_m,
  drop column if exists weather, drop column if exists track_id, drop column if exists plan_id, drop column if exists gait_edit;
drop table if exists horsegpt.ride_heart;
drop table if exists horsegpt.ride_devices;
drop table if exists horsegpt.ride_runs;
drop table if exists horsegpt.ride_markers;
drop table if exists horsegpt.ride_places;
drop table if exists horsegpt.ride_tracks;
delete from core.node_sources where home_table in ('ride_heart', 'ride_devices', 'ride_runs', 'ride_markers', 'ride_places', 'ride_tracks');
