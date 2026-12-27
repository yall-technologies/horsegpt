-- Undo for migrations/20261226090500_horsegpt_barnpets.sql: takes out only what that file added.
drop trigger if exists barnpets_animals_guard on horsegpt.barnpets_animals;
drop trigger if exists pet_calendar_done on horsegpt.calendar_events;
drop policy if exists barnpets_animals_page on horsegpt.barnpets_animals;
drop policy if exists barnpets_animals_farm_change on horsegpt.barnpets_animals;
delete from horsegpt.calendar_events where source_table in ('barnpets_care');
drop table if exists horsegpt.barnpets_care, horsegpt.barnpets_private, horsegpt.barnpets_sits cascade;
alter table horsegpt.barnpets_animals drop column if exists farm_id, drop column if exists name, drop column if exists breed, drop column if exists sex, drop column if exists born_on, drop column if exists color, drop column if exists about, drop column if exists photo_path, drop column if exists visibility, drop column if exists passed_on, drop column if exists lost_at, drop column if exists lost_place, drop column if exists lost_state, drop column if exists lost_note, drop column if exists found_at, drop column if exists updated_at;
drop function if exists horsegpt.pet_sit_start(text, uuid[], date, date, text, text, text);
drop function if exists horsegpt.pet_lost_contact(uuid);
drop function if exists horsegpt.pet_sits_ahead();
drop function if exists horsegpt.pet_calendar_done();
drop function if exists horsegpt.pet_care_log(uuid, text, text, text, text);
drop function if exists horsegpt.pet_care_done(uuid);
drop function if exists horsegpt.pet_care_next(uuid, uuid);
drop function if exists horsegpt.pet_can(uuid, text);
delete from core.node_sources where home_table in ('barnpets_sits', 'barnpets_private', 'barnpets_care');
delete from horsegpt.setting_definitions where key in ('barnpets_rows_per_day', 'barnpets_sit_days', 'barnpets_soon_days', 'barnpets_lost_days', 'barnpets_kinds');
delete from horsegpt.system_settings where key in ('barnpets_rows_per_day', 'barnpets_sit_days', 'barnpets_soon_days', 'barnpets_lost_days', 'barnpets_kinds');
-- Pets saved without a horse record can't exist under the old rule.
delete from horsegpt.barnpets_animals where animal_id is null;
alter table horsegpt.barnpets_animals alter column animal_id set not null;
