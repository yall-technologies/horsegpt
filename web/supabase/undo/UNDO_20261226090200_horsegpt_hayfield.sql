-- Undo for migrations/20261226090200_horsegpt_hayfield.sql: takes out only what that file added.
drop trigger if exists hayfield_lots_guard on horsegpt.hayfield_lots;
drop trigger if exists hay_calendar_done on horsegpt.calendar_events;
drop policy if exists hayfield_lots_farm_see on horsegpt.hayfield_lots;
drop policy if exists hayfield_lots_farm_change on horsegpt.hayfield_lots;
delete from horsegpt.calendar_events where source_table in ('hayfield_jobs', 'hayfield_waters');
drop table if exists horsegpt.hayfield_water_logs, horsegpt.hayfield_waters, horsegpt.hayfield_grazing, horsegpt.hayfield_jobs, horsegpt.hayfield_fields cascade;
alter table horsegpt.hayfield_lots drop column if exists farm_id, drop column if exists field_id, drop column if exists cutting_no, drop column if exists cut_on, drop column if exists baled_on, drop column if exists bales, drop column if exists bale_lb, drop column if exists bale_kind, drop column if exists moisture_pct, drop column if exists test_on, drop column if exists test_lab, drop column if exists protein_pct, drop column if exists adf_pct, drop column if exists ndf_pct, drop column if exists sugar_starch_pct, drop column if exists feed_value, drop column if exists cost_cents, drop column if exists stored_at, drop column if exists inventory_item_id, drop column if exists notes, drop column if exists gone_on, drop column if exists gone_how, drop column if exists updated_at;
drop function if exists horsegpt.hay_calendar_done();
drop function if exists horsegpt.hay_next_turn(date, integer, date);
drop function if exists horsegpt.hay_field_moved();
drop function if exists horsegpt.hay_job_farm();
drop function if exists horsegpt.hay_turn_done(uuid, date, numeric);
drop function if exists horsegpt.hay_water_can(uuid, text);
drop function if exists horsegpt.hay_field_can(uuid, text);
delete from core.node_sources where home_table in ('hayfield_fields', 'hayfield_jobs', 'hayfield_grazing', 'hayfield_waters', 'hayfield_water_logs');
delete from horsegpt.setting_definitions where key in ('hayfield_rows_per_day', 'hayfield_rest_days', 'hayfield_grass_lb_inch', 'hayfield_grass_leave_in', 'hayfield_grass_use_pct', 'hayfield_intake_pct', 'hayfield_horse_lb', 'hayfield_wind_low', 'hayfield_wind_high', 'hayfield_dry_days', 'hayfield_rain_pct', 'hayfield_bale_wet_pct');
delete from horsegpt.system_settings where key in ('hayfield_rows_per_day', 'hayfield_rest_days', 'hayfield_grass_lb_inch', 'hayfield_grass_leave_in', 'hayfield_grass_use_pct', 'hayfield_intake_pct', 'hayfield_horse_lb', 'hayfield_wind_low', 'hayfield_wind_high', 'hayfield_dry_days', 'hayfield_rain_pct', 'hayfield_bale_wet_pct');
