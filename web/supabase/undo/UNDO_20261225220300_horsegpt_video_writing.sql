-- Undoes 20261225220300. Runs can't be saved or changed; notices about video comments open the coaching page again. Saved rows stay.
drop trigger if exists training_logs_own_video on horsegpt.training_logs;
drop trigger if exists training_logs_run_rider on horsegpt.training_logs;
drop trigger if exists video_comments_guard on horsegpt.video_comments;
drop function if exists horsegpt.video_clip_claim(uuid, uuid);
drop function if exists horsegpt.video_clip_list(text, boolean);
drop function if exists horsegpt.video_run_report(uuid, text, text);
drop function if exists horsegpt.guard_video_comment();
drop function if exists horsegpt.video_mark_set(uuid, text, text, integer, numeric, numeric);
drop function if exists horsegpt.video_run_official(uuid, text, uuid, integer);
drop function if exists horsegpt.video_run_edit(uuid, jsonb);
drop function if exists horsegpt.video_run_audience(uuid, text);
drop function if exists horsegpt.video_run_save(jsonb);
drop function if exists horsegpt.video_clean_tags(jsonb);
drop function if exists horsegpt.video_audience_rank(text);
drop function if exists horsegpt.guard_training_video();
drop function if exists horsegpt.guard_run_log();
update storage.buckets set allowed_mime_types = array(select t from unnest(allowed_mime_types) t where t not in ('video/webm', 'audio/webm', 'audio/mp4', 'audio/ogg')) where id = 'records';
CREATE OR REPLACE FUNCTION horsegpt.on_video_comment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_rider uuid; r record;
begin
  select l.rider_id into v_rider from horsegpt.training_logs l where l.id = new.training_log_id;
  if v_rider is distinct from new.author_id then
    perform horsegpt.notify(v_rider, 'comments', 'video_comment', horsegpt.display_name(new.author_id) || ' commented on your ride video',
      left(new.body, 300), '/coaching/' || new.training_log_id, new.author_id, 'training_log', new.training_log_id);
  else
    for r in select s.coach_id from horsegpt.video_shares s where s.training_log_id = new.training_log_id and s.revoked_at is null loop
      perform horsegpt.notify(r.coach_id, 'comments', 'video_comment', horsegpt.display_name(new.author_id) || ' replied on a ride video',
        left(new.body, 300), '/coaching/' || new.training_log_id, new.author_id, 'training_log', new.training_log_id);
    end loop;
  end if;
  return new;
end $function$

;
