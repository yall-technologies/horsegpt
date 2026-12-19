-- Undo of 20261219074000_horsegpt_statbook_run_video.sql (run video must be the poster's own upload).
drop trigger if exists run_media_own_video on horsegpt.run_media;
drop function if exists horsegpt.run_media_own_video();
drop function if exists horsegpt.run_media_remove(uuid);
