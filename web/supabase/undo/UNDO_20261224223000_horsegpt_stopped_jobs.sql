-- Undo of 20261224223000_horsegpt_stopped_jobs.sql. Removes the watch and its own lines, and puts the hourly clean-up back as it was.
create or replace function horsegpt.chat_housekeeping()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt_lockbox.conversations c where c.is_temporary and c.updated_at < now() - interval '1 day';
  delete from horsegpt_lockbox.question_log q where q.asked_at < now() - interval '2 days';
  delete from horsegpt.answer_cache a where a.expires_at < now() - interval '1 day';
end $$;
drop function if exists horsegpt.run_jobs_check();
drop function if exists horsegpt.job_work_left();
drop table if exists horsegpt.job_watch;
delete from core.node_sources where home_table = 'job_watch';
delete from horsegpt.setting_definitions where key in ('job_late_minutes', 'job_tell_again_hours');
delete from horsegpt.system_settings where key in ('job_late_minutes', 'job_tell_again_hours');
