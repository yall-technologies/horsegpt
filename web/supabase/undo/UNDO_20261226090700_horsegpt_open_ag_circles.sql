-- Undo for migrations/20261226090700_horsegpt_open_ag_circles.sql: takes out only what that file added.
drop policy if exists open_ag_circle_people_in on horsegpt.open_ag_circle_people;
drop policy if exists open_ag_circles_in on horsegpt.open_ag_circles;
drop table if exists horsegpt.open_ag_key_asks, horsegpt.open_ag_circle_items, horsegpt.open_ag_circle_people cascade;
drop function if exists horsegpt.ag_key_stop(uuid);
drop function if exists horsegpt.ag_key_make(uuid, text);
drop function if exists horsegpt.ag_key_answer(uuid, boolean, text);
drop function if exists horsegpt.ag_circle_names(uuid);
drop function if exists horsegpt.ag_circle_change(uuid, text);
drop function if exists horsegpt.ag_circle_leave(uuid, uuid);
drop function if exists horsegpt.ag_circle_join(text);
drop function if exists horsegpt.ag_circle_new(text);
drop function if exists horsegpt.ag_circle_code();
drop function if exists horsegpt.ag_circle_in(uuid);
drop function if exists horsegpt.ag_circle_fits(uuid, uuid);
delete from core.node_sources where home_table in ('open_ag_circle_people', 'open_ag_circle_items', 'open_ag_key_asks');
delete from horsegpt.setting_definitions where key in ('open_ag_circles_max', 'open_ag_circle_people_max', 'open_ag_shares_per_day', 'open_ag_tries_per_day', 'open_ag_key_asks_per_day');
delete from horsegpt.system_settings where key in ('open_ag_circles_max', 'open_ag_circle_people_max', 'open_ag_shares_per_day', 'open_ag_tries_per_day', 'open_ag_key_asks_per_day');
