-- Takes the event file and ride video rules off again. No file and no saved row changes.
drop policy if exists horsegpt_event_media_follow_event on storage.objects;
drop trigger if exists training_logs_video_attach on horsegpt.training_logs;
drop trigger if exists event_sanctions_file_attach on horsegpt.event_sanctions;
drop function if exists horsegpt.ride_video_may_attach();
drop function if exists horsegpt.event_file_open(text);
