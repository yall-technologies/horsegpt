-- Undo of 20261225114000_horsegpt_horse_lists.sql. Take the screens back first: they read these tables.
-- Stars, groups and saved searches are dropped with the tables, so the pipeline's backup must be kept. No horse is changed.
drop function if exists horsegpt.horse_star(uuid, boolean);
drop table if exists horsegpt.horse_list_items;
drop table if exists horsegpt.horse_lists;
drop function if exists horsegpt.horse_list_guard();
delete from horsegpt.setting_definitions where key in ('horse_groups_max', 'horse_searches_max', 'horse_bulk_add_max', 'horse_search_on');
delete from horsegpt.system_settings where key in ('horse_groups_max', 'horse_searches_max', 'horse_bulk_add_max', 'horse_search_on');
delete from core.graph_pathways where source_table in ('horse_lists', 'horse_list_items');
delete from core.node_sources where home_table in ('horse_lists', 'horse_list_items');
