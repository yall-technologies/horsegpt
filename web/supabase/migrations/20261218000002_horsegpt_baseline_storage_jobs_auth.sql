-- Clean starting file, part 2 of 3 (read from live HorseGPT APP, Dec 17, 2026, read only): what the
-- structure dump of horsegpt, horsegpt_lockbox and public leaves out: extensions the app uses, storage
-- buckets and their access rules, and HorseGPT's scheduled jobs. Other systems' jobs (mail-sweep) are
-- left out on purpose. Every statement checks first, so it builds an empty copy and changes nothing on live.
create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;

-- Storage buckets (10)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('care-files', 'care-files', false, 524288000, array['image/jpeg','image/png','image/webp','image/heic','application/pdf','video/mp4','video/quicktime']) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('dm-media', 'dm-media', false, 52428800, array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','application/pdf']) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('event-media', 'event-media', false, 10485760, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('learn-media', 'learn-media', false, 209715200, array['audio/mpeg','audio/mp4','audio/x-m4a','audio/aac','audio/webm','audio/ogg','audio/wav','audio/x-wav','video/mp4','video/quicktime','video/webm','application/pdf','image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('listings', 'listings', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic']) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('photos', 'photos', false, 5242880, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('post-media', 'post-media', false, 52428800, array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime']) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('records', 'records', false, 524288000, array['image/jpeg','image/png','image/heic','image/heif','image/webp','video/mp4','video/quicktime','application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/csv']) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('result-files', 'result-files', false, 20971520, array['text/csv','text/plain','application/pdf','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('support', 'support', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf']) on conflict (id) do nothing;

-- Storage access rules on storage.objects (37)
drop policy if exists "horsegpt_care_files_coach_select" on storage.objects;
create policy "horsegpt_care_files_coach_select" on storage.objects as permissive for select to authenticated
  using (((bucket_id = 'care-files'::text) AND horsegpt.coach_video_can(name)));
drop policy if exists "horsegpt_care_files_delete" on storage.objects;
create policy "horsegpt_care_files_delete" on storage.objects as permissive for delete to authenticated
  using (((bucket_id = 'care-files'::text) AND horsegpt.care_file_can(name, true)));
drop policy if exists "horsegpt_care_files_insert" on storage.objects;
create policy "horsegpt_care_files_insert" on storage.objects as permissive for insert to authenticated
  with check (((bucket_id = 'care-files'::text) AND horsegpt.care_file_can(name, true)));
drop policy if exists "horsegpt_care_files_select" on storage.objects;
create policy "horsegpt_care_files_select" on storage.objects as permissive for select to authenticated
  using (((bucket_id = 'care-files'::text) AND horsegpt.care_file_can(name, false)));
drop policy if exists "horsegpt_care_files_update" on storage.objects;
create policy "horsegpt_care_files_update" on storage.objects as permissive for update to authenticated
  using (((bucket_id = 'care-files'::text) AND horsegpt.care_file_can(name, true)))
  with check (((bucket_id = 'care-files'::text) AND horsegpt.care_file_can(name, true)));
drop policy if exists "horsegpt_dm_media_delete" on storage.objects;
create policy "horsegpt_dm_media_delete" on storage.objects as permissive for delete to authenticated
  using (((bucket_id = 'dm-media'::text) AND ((storage.foldername(name))[2] = (( SELECT auth.uid() AS uid))::text)));
drop policy if exists "horsegpt_dm_media_insert" on storage.objects;
create policy "horsegpt_dm_media_insert" on storage.objects as permissive for insert to authenticated
  with check (((bucket_id = 'dm-media'::text) AND ((storage.foldername(name))[2] = (( SELECT auth.uid() AS uid))::text) AND horsegpt.dm_folder_ok((storage.foldername(name))[1])));
drop policy if exists "horsegpt_dm_media_select" on storage.objects;
create policy "horsegpt_dm_media_select" on storage.objects as permissive for select to authenticated
  using (((bucket_id = 'dm-media'::text) AND horsegpt.dm_folder_ok((storage.foldername(name))[1])));
drop policy if exists "horsegpt_event_media_delete" on storage.objects;
create policy "horsegpt_event_media_delete" on storage.objects as permissive for delete to authenticated
  using (((bucket_id = 'event-media'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
drop policy if exists "horsegpt_event_media_insert" on storage.objects;
create policy "horsegpt_event_media_insert" on storage.objects as permissive for insert to authenticated
  with check (((bucket_id = 'event-media'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) AND horsegpt.is_member()));
drop policy if exists "horsegpt_event_media_select" on storage.objects;
create policy "horsegpt_event_media_select" on storage.objects as permissive for select to authenticated
  using (((bucket_id = 'event-media'::text) AND horsegpt.is_member()));
drop policy if exists "horsegpt_learn_media_delete" on storage.objects;
create policy "horsegpt_learn_media_delete" on storage.objects as permissive for delete to authenticated
  using (((bucket_id = 'learn-media'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
drop policy if exists "horsegpt_learn_media_insert" on storage.objects;
create policy "horsegpt_learn_media_insert" on storage.objects as permissive for insert to authenticated
  with check (((bucket_id = 'learn-media'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) AND horsegpt.is_member()));
drop policy if exists "horsegpt_learn_media_select" on storage.objects;
create policy "horsegpt_learn_media_select" on storage.objects as permissive for select to authenticated
  using (((bucket_id = 'learn-media'::text) AND ((((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) AND horsegpt.is_member()) OR horsegpt.learn_file_ok(name))));
drop policy if exists "horsegpt_learn_media_update" on storage.objects;
create policy "horsegpt_learn_media_update" on storage.objects as permissive for update to authenticated
  using (((bucket_id = 'learn-media'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)))
  with check (((bucket_id = 'learn-media'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
drop policy if exists "horsegpt_listings_delete" on storage.objects;
create policy "horsegpt_listings_delete" on storage.objects as permissive for delete to authenticated
  using (((bucket_id = 'listings'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
drop policy if exists "horsegpt_listings_insert" on storage.objects;
create policy "horsegpt_listings_insert" on storage.objects as permissive for insert to authenticated
  with check (((bucket_id = 'listings'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) AND horsegpt.is_member()));
drop policy if exists "horsegpt_listings_select" on storage.objects;
create policy "horsegpt_listings_select" on storage.objects as permissive for select to authenticated
  using (((bucket_id = 'listings'::text) AND horsegpt.listing_photo_visible(name)));
drop policy if exists "horsegpt_listings_update" on storage.objects;
create policy "horsegpt_listings_update" on storage.objects as permissive for update to authenticated
  using (((bucket_id = 'listings'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)))
  with check (((bucket_id = 'listings'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
drop policy if exists "horsegpt_photos_delete" on storage.objects;
create policy "horsegpt_photos_delete" on storage.objects as permissive for delete to authenticated
  using (((bucket_id = 'photos'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
drop policy if exists "horsegpt_photos_insert" on storage.objects;
create policy "horsegpt_photos_insert" on storage.objects as permissive for insert to authenticated
  with check (((bucket_id = 'photos'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) AND horsegpt.is_member()));
drop policy if exists "horsegpt_photos_select" on storage.objects;
create policy "horsegpt_photos_select" on storage.objects as permissive for select to authenticated
  using (((bucket_id = 'photos'::text) AND horsegpt.is_member()));
drop policy if exists "horsegpt_photos_update" on storage.objects;
create policy "horsegpt_photos_update" on storage.objects as permissive for update to authenticated
  using (((bucket_id = 'photos'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)))
  with check (((bucket_id = 'photos'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
drop policy if exists "horsegpt_post_media_delete" on storage.objects;
create policy "horsegpt_post_media_delete" on storage.objects as permissive for delete to authenticated
  using (((bucket_id = 'post-media'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
drop policy if exists "horsegpt_post_media_insert" on storage.objects;
create policy "horsegpt_post_media_insert" on storage.objects as permissive for insert to authenticated
  with check (((bucket_id = 'post-media'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) AND horsegpt.is_member()));
drop policy if exists "horsegpt_post_media_select" on storage.objects;
create policy "horsegpt_post_media_select" on storage.objects as permissive for select to authenticated
  using (((bucket_id = 'post-media'::text) AND horsegpt.is_member() AND (((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) OR horsegpt.post_media_ok(name))));
drop policy if exists "horsegpt_records_delete" on storage.objects;
create policy "horsegpt_records_delete" on storage.objects as permissive for delete to authenticated
  using (((bucket_id = 'records'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
drop policy if exists "horsegpt_records_insert" on storage.objects;
create policy "horsegpt_records_insert" on storage.objects as permissive for insert to authenticated
  with check (((bucket_id = 'records'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) AND horsegpt.is_member()));
drop policy if exists "horsegpt_records_select" on storage.objects;
create policy "horsegpt_records_select" on storage.objects as permissive for select to authenticated
  using (((bucket_id = 'records'::text) AND ((((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) AND horsegpt.is_member()) OR horsegpt.can_see_record_file(name) OR (EXISTS ( SELECT 1
   FROM horsegpt.training_logs l
  WHERE (l.video_path = objects.name))))));
drop policy if exists "horsegpt_records_update" on storage.objects;
create policy "horsegpt_records_update" on storage.objects as permissive for update to authenticated
  using (((bucket_id = 'records'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)))
  with check (((bucket_id = 'records'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
drop policy if exists "horsegpt_result_files_delete" on storage.objects;
create policy "horsegpt_result_files_delete" on storage.objects as permissive for delete to authenticated
  using (((bucket_id = 'result-files'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
drop policy if exists "horsegpt_result_files_insert" on storage.objects;
create policy "horsegpt_result_files_insert" on storage.objects as permissive for insert to authenticated
  with check (((bucket_id = 'result-files'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) AND horsegpt.is_member()));
drop policy if exists "horsegpt_result_files_select" on storage.objects;
create policy "horsegpt_result_files_select" on storage.objects as permissive for select to authenticated
  using (((bucket_id = 'result-files'::text) AND (((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) OR horsegpt.is_admin())));
drop policy if exists "horsegpt_result_files_update" on storage.objects;
create policy "horsegpt_result_files_update" on storage.objects as permissive for update to authenticated
  using (((bucket_id = 'result-files'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)))
  with check (((bucket_id = 'result-files'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
drop policy if exists "horsegpt_support_delete" on storage.objects;
create policy "horsegpt_support_delete" on storage.objects as permissive for delete to authenticated
  using (((bucket_id = 'support'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
drop policy if exists "horsegpt_support_insert" on storage.objects;
create policy "horsegpt_support_insert" on storage.objects as permissive for insert to authenticated
  with check (((bucket_id = 'support'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) AND horsegpt.is_member()));
drop policy if exists "horsegpt_support_select" on storage.objects;
create policy "horsegpt_support_select" on storage.objects as permissive for select to authenticated
  using (((bucket_id = 'support'::text) AND (((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) OR horsegpt.is_admin())));

-- HorseGPT scheduled jobs (11); only where pg_cron exists (the test stand-in has none)
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt_chat_housekeeping';
    perform cron.schedule('horsegpt_chat_housekeeping', '17 * * * *', 'select horsegpt.chat_housekeeping()');
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-booking-reminders';
    perform cron.schedule('horsegpt-booking-reminders', '7 * * * *', 'select horsegpt.run_booking_reminders()');
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-care-tick';
    perform cron.schedule('horsegpt-care-tick', '*/5 * * * *', 'select horsegpt.care_tick()');
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-daily-reminders';
    perform cron.schedule('horsegpt-daily-reminders', '0 15 * * *', 'select horsegpt.run_daily_reminders()');
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-extract-upload';
    perform cron.schedule('horsegpt-extract-upload', '* * * * *', 'select horsegpt.extraction_kick()');
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-market-tick';
    perform cron.schedule('horsegpt-market-tick', '* * * * *', 'select horsegpt.market_tick()');
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-publish-due';
    perform cron.schedule('horsegpt-publish-due', '*/10 * * * *', 'select horsegpt.publish_due_uploads()');
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-purge-closed-accounts';
    perform cron.schedule('horsegpt-purge-closed-accounts', '20 9 * * *', 'select horsegpt.service_purge_closed_accounts(500)');
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-rate-hits-cleanup';
    perform cron.schedule('horsegpt-rate-hits-cleanup', '17 * * * *', 'delete from horsegpt_lockbox.rate_hits where hit_at < now() - interval ''1 day''');
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-wiki-index-full';
    perform cron.schedule('horsegpt-wiki-index-full', '40 9 * * *', 'select horsegpt.wiki_index_refresh(true)');
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-wiki-index-refresh';
    perform cron.schedule('horsegpt-wiki-index-refresh', '*/10 * * * *', 'select horsegpt.wiki_index_refresh()');
  end if;
end $$;

-- Sign-up triggers on auth.users that call HorseGPT functions (auth is not in the structure dump)
drop trigger if exists horsegpt_on_auth_user_created on auth.users;
create trigger horsegpt_on_auth_user_created after insert on auth.users for each row execute function horsegpt.handle_new_user();
drop trigger if exists horsegpt_on_auth_user_email on auth.users;
create trigger horsegpt_on_auth_user_email after update of email on auth.users for each row execute function horsegpt.log_email_change();
