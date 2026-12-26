-- Undo of 20261225119200_horsegpt_horse_merges.sql. Take the screens back first. Horses already put together stay together; the list of what was moved is kept in the pipeline's backup.
drop policy if exists animals_not_a_copy on horsegpt.animals;
drop function if exists horsegpt.my_merged_copies();
drop function if exists horsegpt.horse_unmerge(uuid);
drop function if exists horsegpt.horse_merge(uuid, uuid);
drop function if exists horsegpt.horse_merge_move(text, uuid, uuid, uuid);
drop function if exists horsegpt.horse_merge_busy(uuid);
drop function if exists horsegpt.horse_merge_lines(uuid);
drop table if exists horsegpt.horse_merges;
delete from core.graph_pathways where source_table = 'horse_merges';
delete from core.node_sources where home_table = 'horse_merges';
delete from horsegpt.setting_definitions where key = 'horse_merge_on';
delete from horsegpt.system_settings where key = 'horse_merge_on';
