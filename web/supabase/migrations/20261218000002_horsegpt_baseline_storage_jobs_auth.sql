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

-- yalls_id read-only views over HorseGPT tables (read from live Dec 17). The test stand-in's auth.users
-- lacks some columns, so a view that can't be built there is skipped with a notice.
do $$ begin
  execute $v$create or replace view yalls_id.members with (security_barrier = true) as
 SELECT a.user_id AS yalls_id, a.member_no, a.invited_by AS inviter_yalls_id, a.invite_id, a.status, a.created_at,
        CASE WHEN COALESCE(a.age_group, ''::text) <> 'under_13'::text THEN u.email ELSE NULL::character varying END AS email,
        CASE WHEN COALESCE(a.age_group, ''::text) <> 'under_13'::text AND u.phone_confirmed_at IS NOT NULL THEN u.phone ELSE NULL::text END AS phone
   FROM horsegpt.accounts a LEFT JOIN auth.users u ON u.id = a.user_id$v$;
  execute 'grant select on yalls_id.members to yalls_id_reader';
exception when undefined_column or undefined_table then raise notice 'yalls_id.members skipped: %', sqlerrm;
end $$;
do $$ begin
  execute $v$create or replace view yalls_id.events with (security_barrier = true) as
 SELECT seq, kind, dedupe_key,
    COALESCE(( SELECT jsonb_object_agg(k.key, k.value) FROM jsonb_each(e.payload) k(key, value)
          WHERE k.key = ANY (ARRAY['schema_version','source_app','invite_id','yalls_id','member_no','inviter_yalls_id','inviter_member_no','old_inviter_yalls_id','new_inviter_yalls_id','changed_by_yalls_id','old_status','new_status','channel','expires_at','gross_cents','fee_cents','tax_cents','net_cents','currency','plan','invoice_id','stripe_invoice_id','stripe_id','test_mode','source','item_kind','earning_id','affiliate_pool_cents','affiliate_tiers']::text[])), '{}'::jsonb) AS payload,
    occurred_at
   FROM horsegpt.outbound_events e$v$;
  execute 'grant select on yalls_id.events to yalls_id_reader';
exception when undefined_column or undefined_table then raise notice 'yalls_id.events skipped: %', sqlerrm;
end $$;
do $$ begin
  execute $v$create or replace view yalls_id.learn_earnings with (security_barrier = true) as
 SELECT e.id AS earning_id, e.creator_id AS yalls_id, a.member_no, e.entry_kind, e.source_kind, e.gross_cents, e.platform_fee_bps,
    e.platform_fee_cents, e.net_cents, e.currency, e.creator_age_group, e.payout_route, e.available_on, e.test_mode, e.stripe_ref,
    e.payout_id, e.paid_out_at, e.created_at
   FROM horsegpt.creator_earnings e LEFT JOIN horsegpt.accounts a ON a.user_id = e.creator_id$v$;
  execute 'grant select on yalls_id.learn_earnings to yalls_id_reader';
exception when undefined_column or undefined_table then raise notice 'yalls_id.learn_earnings skipped: %', sqlerrm;
end $$;
do $$ begin
  execute $v$create or replace view yalls_id.learn_affiliate_earnings with (security_barrier = true) as
 SELECT x.id AS affiliate_earning_id, x.earning_id, x.tier, x.affiliate_id AS yalls_id, a.member_no, x.entry_kind, x.source_kind,
    x.platform_fee_cents, x.pool_bps, x.pool_cents, x.tier_bps, x.amount_cents, x.currency, x.affiliate_age_group, x.payout_route,
    x.available_on, x.test_mode, x.stripe_ref, x.payout_id, x.paid_out_at, x.created_at
   FROM horsegpt.learn_affiliate_earnings x LEFT JOIN horsegpt.accounts a ON a.user_id = x.affiliate_id$v$;
  execute 'grant select on yalls_id.learn_affiliate_earnings to yalls_id_reader';
exception when undefined_column or undefined_table then raise notice 'yalls_id.learn_affiliate_earnings skipped: %', sqlerrm;
end $$;
