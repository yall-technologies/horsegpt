-- An event's map, flyer, logo or sanction paper opens for the people who can open the row it is on, and a ride log takes
-- a video only from the member's own files. Adds a stricter rule beside the one that is there, changes no saved row and
-- moves no file. Uses photo_may_attach() from 20261225139905.
create or replace function horsegpt.event_file_open(p_name text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select split_part(coalesce(p_name, ''), '/', 1) = (select auth.uid())::text
      or exists (select 1 from horsegpt.events e where e.venue_map_path = p_name)
      or exists (select 1 from horsegpt.events e where e.flyer_path = p_name)
      or exists (select 1 from horsegpt.event_sponsors s where s.logo_path = p_name)
      or exists (select 1 from horsegpt.event_sanctions s where s.document_path = p_name);
$$;
create policy horsegpt_event_media_follow_event on storage.objects as restrictive for select to authenticated using (bucket_id <> 'event-media' or horsegpt.event_file_open(name));
create trigger event_sanctions_file_attach before insert or update of document_path on horsegpt.event_sanctions for each row execute function horsegpt.photo_may_attach('document_path');

-- A ride's video opens the file it names, so it may only name one the member can change: in their own folder, or in a
-- horse's, barn's or their own care files.
create or replace function horsegpt.ride_video_may_attach()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare v_me text := (select auth.uid())::text;
begin
  if v_me is null or new.video_path is null or (tg_op = 'UPDATE' and new.video_path = old.video_path) then return new; end if;
  if split_part(new.video_path, '/', 1) = v_me or new.video_path ~* '^https?://' or horsegpt.care_file_can(new.video_path, true) then return new; end if;
  raise exception 'HG_NOT_YOURS: add the video from your own phone or computer' using errcode = '42501';
end $$;
create trigger training_logs_video_attach before insert or update of video_path on horsegpt.training_logs for each row execute function horsegpt.ride_video_may_attach();

revoke all on function horsegpt.event_file_open(text), horsegpt.ride_video_may_attach() from public, anon;
grant execute on function horsegpt.event_file_open(text) to authenticated, service_role;
