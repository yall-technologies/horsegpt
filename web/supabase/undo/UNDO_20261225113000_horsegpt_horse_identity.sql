-- Undo of 20261225113000_horsegpt_horse_identity.sql. Take the screens back first: they read these tables.
-- Heights and marks members saved are dropped with the tables, so the pipeline's backup must be kept. The photos themselves stay.
drop function if exists horsegpt.horse_by_chip(text);
drop table if exists horsegpt.horse_heights;
drop table if exists horsegpt.horse_id_photos;
drop function if exists horsegpt.horse_id_photo_guard();
delete from core.graph_pathways where source_table in ('horse_heights', 'horse_id_photos');
delete from core.node_sources where home_table in ('horse_heights', 'horse_id_photos');
delete from horsegpt.setting_definitions where key in ('horse_id_marks_max', 'horse_mark_kinds', 'horse_colors', 'horse_paper_soon_days', 'horse_chip_lookups_per_day');
delete from horsegpt.system_settings where key in ('horse_id_marks_max', 'horse_mark_kinds', 'horse_colors', 'horse_paper_soon_days', 'horse_chip_lookups_per_day');
