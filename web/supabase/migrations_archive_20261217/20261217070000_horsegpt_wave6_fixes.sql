-- Wave 6 fixes (job F, Dec 16): (1) the two web-address checks used {3,300} and {3,500}, which Postgres rejects
-- at insert time (repeat limit 255); (2) people a ride is shared with can play its video (training_logs read rules decide).
-- UNDO:
--   alter table horsegpt.travel_stops drop constraint travel_stops_website_check,
--     add constraint travel_stops_website_check check (website is null or website ~ '^https://[^ ]{3,300}$');
--   alter table horsegpt.barn_cameras drop constraint barn_cameras_stream_url_check,
--     add constraint barn_cameras_stream_url_check check (stream_url ~ '^https://[^ ]{3,500}$');
--   alter policy horsegpt_records_select on storage.objects using (bucket_id = 'records' and
--     (((storage.foldername(name))[1] = (select auth.uid())::text and horsegpt.is_member()) or horsegpt.can_see_record_file(name)));
alter table horsegpt.travel_stops drop constraint if exists travel_stops_website_check,
  add constraint travel_stops_website_check
  check (website is null or (website ~ '^https://[^ ]+$' and char_length(website) between 11 and 308));
alter table horsegpt.barn_cameras drop constraint if exists barn_cameras_stream_url_check,
  add constraint barn_cameras_stream_url_check
  check (stream_url ~ '^https://[^ ]+$' and char_length(stream_url) between 11 and 508);
alter policy horsegpt_records_select on storage.objects using (bucket_id = 'records' and (
  ((storage.foldername(name))[1] = (select auth.uid())::text and horsegpt.is_member())
  or horsegpt.can_see_record_file(name)
  or exists (select 1 from horsegpt.training_logs l where l.video_path = name)));
