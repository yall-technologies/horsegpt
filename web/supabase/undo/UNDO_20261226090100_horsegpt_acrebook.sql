-- Undo for migrations/20261226090100_horsegpt_acrebook.sql: takes out only what that file added.
drop trigger if exists acrebook_parcels_guard on horsegpt.acrebook_parcels;
drop trigger if exists acre_calendar_done on horsegpt.calendar_events;
drop policy if exists acrebook_parcels_farm_see on horsegpt.acrebook_parcels;
drop policy if exists acrebook_parcels_farm_change on horsegpt.acrebook_parcels;
delete from horsegpt.calendar_events where source_table in ('acrebook_dates', 'acrebook_leases', 'acrebook_rents');
drop table if exists horsegpt.acrebook_photos, horsegpt.acrebook_values, horsegpt.acrebook_dates, horsegpt.acrebook_rents, horsegpt.acrebook_leases cascade;
alter table horsegpt.acrebook_parcels drop column if exists farm_id, drop column if exists acres, drop column if exists parcel_number, drop column if exists county, drop column if exists state, drop column if exists address, drop column if exists land_use, drop column if exists owner_name, drop column if exists owner_contact, drop column if exists owner_source, drop column if exists owner_source_url, drop column if exists owner_checked_on, drop column if exists notes, drop column if exists updated_at;
drop function if exists horsegpt.acre_rent_schedule(uuid);
drop function if exists horsegpt.acre_rents_ahead();
drop function if exists horsegpt.acre_calendar_done();
drop function if exists horsegpt.acre_date_done(uuid);
drop function if exists horsegpt.acre_can(uuid, text);
delete from core.node_sources where home_table in ('acrebook_leases', 'acrebook_rents', 'acrebook_dates', 'acrebook_values', 'acrebook_photos');
delete from horsegpt.setting_definitions where key in ('acrebook_rows_per_day', 'acrebook_rents_ahead', 'acrebook_renew_days', 'acrebook_soon_days', 'acrebook_sales_needed', 'acrebook_sales_years');
delete from horsegpt.system_settings where key in ('acrebook_rows_per_day', 'acrebook_rents_ahead', 'acrebook_renew_days', 'acrebook_soon_days', 'acrebook_sales_needed', 'acrebook_sales_years');
