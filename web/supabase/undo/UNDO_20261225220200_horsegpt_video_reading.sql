-- Undoes 20261225220200. Runs can only be opened by their rider again; nothing saved changes.
drop policy if exists video_comments_run_rule on horsegpt.video_comments;
drop policy if exists video_comments_run_insert on horsegpt.video_comments;
drop policy if exists video_comments_run_select on horsegpt.video_comments;
drop policy if exists video_run_notes_mine on horsegpt.video_run_notes;
drop policy if exists video_mark_edits_open on horsegpt.video_mark_edits;
drop policy if exists video_run_marks_mine on horsegpt.video_run_marks;
drop policy if exists horsegpt_records_video_open on storage.objects;
drop policy if exists training_logs_run_delete on horsegpt.training_logs;
drop policy if exists training_logs_video_locked on horsegpt.training_logs;
revoke select on horsegpt.video_run_marks, horsegpt.video_mark_edits, horsegpt.video_run_notes from authenticated;
drop function if exists horsegpt.video_model_ok(text);
drop function if exists horsegpt.video_official_matches(uuid);
drop function if exists horsegpt.video_on_this_day();
drop function if exists horsegpt.video_recap(date, date);
drop function if exists horsegpt.video_streak();
drop function if exists horsegpt.video_arenas(text, integer);
drop function if exists horsegpt.video_board(text, text, text);
drop function if exists horsegpt.video_run_get(uuid);
drop function if exists horsegpt.video_run_list(text, jsonb, integer, integer);
drop function if exists horsegpt.video_run_cards(uuid[]);
drop function if exists horsegpt.video_comment_list(uuid);
drop function if exists horsegpt.video_file_open(text);
drop function if exists horsegpt.video_can_voice(uuid);
drop function if exists horsegpt.video_comment_ok(uuid);
drop function if exists horsegpt.video_can_comment(uuid);
drop function if exists horsegpt.video_log_open(uuid);
drop function if exists horsegpt.video_log_is_run(uuid);
drop function if exists horsegpt.video_log_locked(uuid);
drop function if exists horsegpt.video_run_open(uuid);
create or replace function horsegpt.coach_can(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.video_shares s
    where s.training_log_id = p_log and s.coach_id = (select auth.uid()) and s.revoked_at is null
      and horsegpt.account_active(s.owner_id) and not horsegpt.blocked_either(s.owner_id));
$$;
drop function if exists horsegpt.video_start_audience();
drop function if exists horsegpt.video_me_ok();
drop function if exists horsegpt.video_owner_ok(uuid);
