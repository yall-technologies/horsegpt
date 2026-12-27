-- Two rules for training logs and the comments under their videos. Changes no saved row.
-- Undo: supabase/undo/UNDO_20261225139903_horsegpt_ride_log_rules.sql

-- 1. A new comment on a ride video is refused while the writer and the rider have a block between them, either way.
--    One rule beside the ones there already; who else may comment stays the same.
create or replace function horsegpt.video_comment_unblocked(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from horsegpt.training_logs l where l.id = p_log and horsegpt.blocked_either(l.rider_id));
$$;
create policy video_comments_unblocked on horsegpt.video_comments as restrictive for insert to authenticated
  with check (horsegpt.video_comment_unblocked(training_log_id));

-- 2. A training log stays with the rider it was saved for. People who may edit the horse still change everything else on it.
--    Work the server does with nobody signed in is not held to this.
create or replace function horsegpt.guard_log_rider()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.rider_id is distinct from old.rider_id and (select auth.uid()) is not null then
    raise exception 'HG_NOT_YOURS: a ride stays with its rider' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger training_logs_rider_stays before update of rider_id on horsegpt.training_logs for each row execute function horsegpt.guard_log_rider();

revoke all on function horsegpt.video_comment_unblocked(uuid), horsegpt.guard_log_rider() from public, anon, authenticated;
grant execute on function horsegpt.video_comment_unblocked(uuid) to authenticated;
