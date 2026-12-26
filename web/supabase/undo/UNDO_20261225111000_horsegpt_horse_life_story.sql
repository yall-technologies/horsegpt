-- Undo of 20261225111000_horsegpt_horse_life_story.sql. Take the screens back first: they read these tables.
-- Milestones and story texts members saved are dropped with the tables, so the pipeline's backup must be kept.
drop table if exists horsegpt.horse_milestones;
drop table if exists horsegpt.horse_life;
drop function if exists horsegpt.horse_milestone_guard();
drop function if exists horsegpt.horse_life_stamp();
delete from core.graph_pathways where source_table in ('horse_milestones', 'horse_life');
delete from core.node_sources where home_table in ('horse_milestones', 'horse_life');
delete from horsegpt.setting_definitions where key in ('horse_milestones_max', 'horse_milestones_pinned_max', 'horse_milestone_kinds', 'horse_birthday_days_ahead', 'horse_story_rows');
delete from horsegpt.system_settings where key in ('horse_milestones_max', 'horse_milestones_pinned_max', 'horse_milestone_kinds', 'horse_birthday_days_ahead', 'horse_story_rows');
