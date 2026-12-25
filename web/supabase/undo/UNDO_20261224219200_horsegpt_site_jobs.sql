-- Undoes 20261224219200. Reminder and notice emails stop, and rule-book pages are not looked at. Notices stay in the app; saved looks and changes stay.
-- The pg_net extension stays installed, because other jobs may use it.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('horsegpt-emails', 'horsegpt-rule-pages');
  end if;
end $$;
create or replace function horsegpt.reminders_email_batch(p_limit integer default 100)
returns table (id uuid, email text, kind text, title text, occurs_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.id, u.email, n.kind, n.title, n.occurs_at
  from horsegpt.care_notifications n join auth.users u on u.id = n.user_id
  join horsegpt.accounts a on a.user_id = n.user_id and a.status = 'active'
  where n.status = 'due' and n.channel = 'email'
  order by n.due_at limit greatest(1, least(coalesce(p_limit, 100), 1000));
$$;
drop function if exists horsegpt.rule_pages_tick();
drop function if exists horsegpt.svc_rule_page_read(text, integer, text, text);
drop function if exists horsegpt.svc_rule_pages_due();
drop function if exists horsegpt.emails_tick();
drop function if exists horsegpt.svc_notice_email_result(uuid[], boolean);
drop function if exists horsegpt.svc_notice_emails(integer);
drop function if exists horsegpt.email_cutoff();
drop function if exists horsegpt.member_emails_on();
drop function if exists horsegpt.svc_site_job_ok(text, text);
drop function if exists horsegpt.wake_site_job(text);
drop table if exists horsegpt_lockbox.site_jobs;
delete from horsegpt.setting_definitions where key in ('member_emails', 'site_job_address', 'notice_email_wait_minutes', 'email_give_up_hours');
delete from horsegpt.system_settings where key in ('member_emails', 'site_job_address', 'notice_email_wait_minutes', 'email_give_up_hours');
