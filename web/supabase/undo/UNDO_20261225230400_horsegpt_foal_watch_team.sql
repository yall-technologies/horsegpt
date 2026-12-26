-- Undo of 20261225230400_horsegpt_foal_watch_team.sql. Take the screens back first: they read this. Watch teams, alarms and device codes go with it.
drop table if exists horsegpt_lockbox.foal_devices;
drop table if exists horsegpt.foal_alarms;
drop table if exists horsegpt.foal_watch_people;
drop function if exists horsegpt.my_foal_watches(uuid);
drop function if exists horsegpt.foal_device_call(text, boolean);
drop function if exists horsegpt.foal_device(uuid, boolean, boolean);
drop function if exists horsegpt.foal_alarm_end(uuid, text);
drop function if exists horsegpt.foal_alarm_take(uuid);
drop function if exists horsegpt.foal_alarm_raise(uuid, text);
drop function if exists horsegpt.foal_alarm_start(uuid, text, uuid, text);
drop function if exists horsegpt.foal_watch_tell(uuid, text, text, text, uuid);
drop function if exists horsegpt.foal_watch_who(uuid);
drop function if exists horsegpt.foal_watch_remove(uuid, uuid);
drop function if exists horsegpt.foal_watch_add(uuid, uuid);
drop function if exists horsegpt.foal_watch_level(uuid);
delete from core.graph_pathways where source_table in ('foal_watch_people', 'foal_alarms');
delete from core.node_sources where home_table in ('foal_watch_people', 'foal_alarms');
