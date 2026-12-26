-- Undo for migrations/20261226090600_horsegpt_safehaven.sql: takes out only what that file added.
drop trigger if exists safehaven_cases_guard on horsegpt.safehaven_cases;
drop trigger if exists safehaven_cases_due on horsegpt.safehaven_cases;
drop trigger if exists safe_calendar_done on horsegpt.calendar_events;
drop policy if exists safehaven_cases_farm_see on horsegpt.safehaven_cases;
drop policy if exists safehaven_cases_farm_change on horsegpt.safehaven_cases;
delete from horsegpt.calendar_events where source_table in ('safehaven_cases', 'safehaven_retirees');
drop table if exists horsegpt.safehaven_programs, horsegpt.safehaven_help, horsegpt.safehaven_retirees, horsegpt.safehaven_agreements, horsegpt.safehaven_notes, horsegpt.safehaven_fosters cascade;
alter table horsegpt.safehaven_cases drop column if exists farm_id, drop column if exists horse_name, drop column if exists came_how, drop column if exists came_from, drop column if exists intake_on, drop column if exists stage, drop column if exists condition, drop column if exists foster_id, drop column if exists listing_id, drop column if exists fee_cents, drop column if exists adopted_on, drop column if exists next_check_on, drop column if exists check_done_at, drop column if exists tz, drop column if exists updated_at;
drop function if exists horsegpt.safe_program_save(uuid, text, text[], text[], text, text, text, text, boolean, text);
drop function if exists horsegpt.safe_calendar_done();
drop function if exists horsegpt.safe_board_paid(uuid);
drop function if exists horsegpt.safe_agreement_back(uuid);
drop function if exists horsegpt.safe_agreement_answer(uuid, boolean, text);
drop function if exists horsegpt.safe_agreement_send(uuid, text, bigint, text);
drop function if exists horsegpt.safe_case_can(uuid, text);
delete from core.node_sources where home_table in ('safehaven_fosters', 'safehaven_notes', 'safehaven_agreements', 'safehaven_retirees', 'safehaven_help', 'safehaven_programs');
delete from horsegpt.setting_definitions where key in ('safehaven_rows_per_day', 'safehaven_check_days', 'safehaven_soon_days', 'safehaven_terms');
delete from horsegpt.system_settings where key in ('safehaven_rows_per_day', 'safehaven_check_days', 'safehaven_soon_days', 'safehaven_terms');
