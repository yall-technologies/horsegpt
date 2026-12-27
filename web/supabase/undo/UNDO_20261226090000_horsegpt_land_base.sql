-- Undo for migrations/20261226090000_horsegpt_land_base.sql: takes out only what that file added.
drop table if exists horsegpt.land_day_counts cascade;
drop function if exists horsegpt.land_member_by_handle(text);
drop function if exists horsegpt.land_due_sync();
drop function if exists horsegpt.land_blocked(uuid, uuid);
drop function if exists horsegpt.land_row_guard();
drop function if exists horsegpt.land_can(uuid, uuid, text);
delete from core.node_sources where home_table in ('land_day_counts');
delete from horsegpt.feature_flags where key in ('app_acrebook', 'app_hayfield', 'app_homestead', 'app_ranchwatch', 'app_barnpets', 'app_safehaven', 'app_open_ag', 'ranch_gadget_posts', 'ranch_quiet_timer', 'ai_land_tools');
