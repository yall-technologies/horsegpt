-- StatBook run video (W42, RS-43): a video attached to a run must be the poster's own video upload, so a member can
-- never attach (and so share) someone else's file. The app signs a run's video only for viewers row security lets
-- read the run_media row (the poster's Who sees it) and only when this still holds.
-- Additive: two functions and one trigger. Undo: undo/UNDO_20261219074000_horsegpt_statbook_run_video.sql.
-- Touches only horsegpt.

create function horsegpt.run_media_own_video() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'video' and not exists (
    select 1 from horsegpt.uploads u
     where u.id = new.upload_id and u.owner_id = new.member_id and u.mime_type like 'video/%' and u.undone_at is null
  ) then
    raise exception 'HG_RUN_VIDEO: pick one of your own videos' using errcode = '42501';
  end if;
  return new;
end $$;
alter function horsegpt.run_media_own_video() owner to postgres;
revoke all on function horsegpt.run_media_own_video() from public;

create trigger run_media_own_video before insert on horsegpt.run_media
  for each row execute function horsegpt.run_media_own_video();

-- Take one of my own video, replay or splits rows off a run.
create function horsegpt.run_media_remove(p_id uuid) returns void
language sql security invoker set search_path = '' as $$
  delete from horsegpt.run_media where id = p_id and member_id = (select auth.uid());
$$;
alter function horsegpt.run_media_remove(uuid) owner to postgres;
revoke all on function horsegpt.run_media_remove(uuid) from public;
grant execute on function horsegpt.run_media_remove(uuid) to authenticated;
