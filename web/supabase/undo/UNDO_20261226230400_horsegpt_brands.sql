-- Undo of 20261226070400_horsegpt_brands.sql. Put the older web version back first. This removes what members saved in the new parts.
drop trigger if exists brandbook_marks_guard on horsegpt.brandbook_marks;
drop policy if exists brandbook_marks_team on horsegpt.brandbook_marks;
drop policy if exists brand_inspections_see on horsegpt.brand_inspections;
drop policy if exists brand_inspection_animals_see on horsegpt.brand_inspection_animals;
update horsegpt.calendar_events set status = 'cancelled' where source_table = 'brandbook_marks' and status = 'open';
delete from core.node_sources where home_table in ('brand_inspections', 'brand_inspection_animals');
alter table horsegpt.brandbook_marks drop column if exists barn_id, drop column if exists reads_as, drop column if exists sits_on, drop column if exists species, drop column if exists state, drop column if exists reg_number, drop column if exists registered_to, drop column if exists renews_on, drop column if exists drawing, drop column if exists notes, drop column if exists calendar_event_id, drop column if exists updated_at;
drop table if exists horsegpt.brand_inspection_animals, horsegpt.brand_inspections cascade;
drop function if exists horsegpt.brand_inspection_remove(uuid);
drop function if exists horsegpt.brand_inspection_save(uuid, jsonb, uuid[], uuid[]);
drop function if exists horsegpt.brand_remove(uuid);
drop function if exists horsegpt.brand_save(uuid, jsonb);
drop function if exists horsegpt.brand_guard();
