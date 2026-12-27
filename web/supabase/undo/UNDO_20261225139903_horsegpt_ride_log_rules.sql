-- Undoes 20261225139903. Both rules come off again; nothing saved changes.
drop trigger if exists training_logs_rider_stays on horsegpt.training_logs;
drop function if exists horsegpt.guard_log_rider();
drop policy if exists video_comments_unblocked on horsegpt.video_comments;
drop function if exists horsegpt.video_comment_unblocked(uuid);
