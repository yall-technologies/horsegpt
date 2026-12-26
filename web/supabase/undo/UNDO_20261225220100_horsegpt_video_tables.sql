-- Undoes 20261225220100. Runs, their marks, notes, reports and event clips are lost; each run's training log and its video stay. Replies and voice notes on comments are lost, the comments stay.
delete from core.node_sources where home_table in ('video_patterns', 'video_runs', 'video_run_marks', 'video_mark_edits', 'video_run_notes', 'video_run_reports', 'video_models', 'video_event_sources', 'video_clips');
drop table if exists horsegpt.video_clips;
drop table if exists horsegpt.video_event_sources;
drop table if exists horsegpt.video_models;
drop table if exists horsegpt.video_run_reports;
drop table if exists horsegpt.video_run_notes;
drop table if exists horsegpt.video_mark_edits;
drop table if exists horsegpt.video_run_marks;
drop table if exists horsegpt.video_runs;
drop table if exists horsegpt.video_patterns;
alter table horsegpt.video_comments drop column if exists voice_ms;
alter table horsegpt.video_comments drop column if exists voice_path;
alter table horsegpt.video_comments drop column if exists parent_id;
drop index if exists horsegpt.idx_training_logs_video;
