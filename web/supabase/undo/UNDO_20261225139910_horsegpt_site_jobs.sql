-- Undoes 20261225139910. Reminder and notice emails stop, and rule-book pages are not looked at. Notices stay in the app; saved looks and changes stay.
create or replace function horsegpt.notification_pref(p_user uuid, p_category text)
returns table (in_app boolean, email boolean) language sql stable security definer set search_path = '' as $$
  select coalesce(np.in_app, p_category <> 'invite_reminders'),
         coalesce(np.email, p_category in ('messages', 'safety', 'account'))
  from (select 1) one
  left join horsegpt.notification_prefs np on np.user_id = p_user and np.category = p_category;
$$;
drop function if exists horsegpt.extraction_put_back(uuid);
alter table horsegpt.extraction_jobs drop column if exists ai_down_since;
drop function if exists horsegpt.svc_rule_page_read(text, integer, text, text);
drop function if exists horsegpt.svc_rule_pages_due();
drop function if exists horsegpt.svc_reminder_email_result(uuid, timestamptz, text);
drop function if exists horsegpt.svc_reminder_emails(integer);
drop function if exists horsegpt.svc_notice_email_result(uuid[], boolean);
drop function if exists horsegpt.svc_notice_emails(integer);
drop function if exists horsegpt.email_cutoff();
drop function if exists horsegpt.svc_email_begin(boolean);
drop table if exists horsegpt_lockbox.email_start;
drop function if exists horsegpt.member_emails_on();
delete from horsegpt.setting_definitions where key in ('member_emails', 'notice_email_wait_minutes', 'email_give_up_hours', 'upload_reader_wait_minutes', 'upload_reader_give_up_hours', 'notice_emails_start_on');
delete from horsegpt.system_settings where key in ('member_emails', 'notice_email_wait_minutes', 'email_give_up_hours', 'upload_reader_wait_minutes', 'upload_reader_give_up_hours', 'notice_emails_start_on');
