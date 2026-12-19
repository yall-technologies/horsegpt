-- Undo 20261219111300 (Corral W27-W29). Removes videos, the editor data, sounds, series and watch events.
begin;
drop function if exists horsegpt.video_stats(uuid);
drop function if exists horsegpt.videos_feed(text, integer);
drop table if exists horsegpt.watch_events;
drop table if exists horsegpt.video_chapters;
drop trigger if exists videos_length_ok on horsegpt.videos;
drop table if exists horsegpt.videos;
drop function if exists horsegpt.video_visible(uuid);
drop function if exists horsegpt.video_length_ok();
drop table if exists horsegpt.video_series;
drop table if exists horsegpt.audio_tracks;
delete from horsegpt.feature_flags where key in ('social_videos_tab', 'social_editor', 'social_remix');
delete from horsegpt.system_settings where key in ('social_video_max_minutes', 'social_short_max_seconds', 'social_rank_watch_time', 'social_rank_finish_rate', 'social_rank_sends', 'social_rank_saves');
commit;
