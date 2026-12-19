-- Undo for 20261219122000_horsegpt_messages_location_checkin.sql (Messages M10 / W21). Removes the functions, switches
-- and settings rows. The location and Check In tables stay (unused); remove them only with Kinnon's go.
drop function if exists horsegpt.dm_locations_run();
drop function if exists horsegpt.checkins_run(integer);
drop function if exists horsegpt.checkins_mine();
drop function if exists horsegpt.checkin_view(uuid);
drop function if exists horsegpt.checkin_close(uuid, boolean);
drop function if exists horsegpt.checkin_ping(uuid, double precision, double precision);
drop function if exists horsegpt.checkin_start(uuid, timestamptz, text, text);
drop function if exists horsegpt.dm_locations_for(uuid[]);
drop function if exists horsegpt.dm_location_stop(uuid);
drop function if exists horsegpt.dm_location_update(uuid, double precision, double precision);
drop function if exists horsegpt.dm_location_share(uuid, double precision, double precision, text, integer, uuid);
delete from horsegpt.feature_switches where key in ('messages_location_on', 'messages_live_location_on', 'messages_checkin_on');
delete from horsegpt.system_settings where key in ('messages_checkin_grace_minutes', 'messages_live_location_choices');
