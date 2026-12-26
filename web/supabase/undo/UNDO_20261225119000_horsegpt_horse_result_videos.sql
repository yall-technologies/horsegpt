-- Undo of 20261225119000_horsegpt_horse_result_videos.sql. Take the screens back first. The videos stay; which result each one shows is lost, and so are the links to videos on other sites.
drop table if exists horsegpt.horse_video_links;
drop function if exists horsegpt.guard_horse_video_link();
delete from core.graph_pathways where source_table = 'horse_video_links';
delete from core.node_sources where home_table = 'horse_video_links';
drop function if exists horsegpt.horse_video_tie(uuid, uuid);
drop table if exists horsegpt.horse_result_videos;
delete from core.graph_pathways where source_table = 'horse_result_videos';
delete from core.node_sources where home_table = 'horse_result_videos';
delete from horsegpt.setting_definitions where key = 'horse_videos_first';
delete from horsegpt.system_settings where key = 'horse_videos_first';
