-- Undoes 20261224219200. Reminder and notice emails stop, and rule-book pages are not looked at. Notices stay in the app; saved looks and changes stay.
create or replace function horsegpt.reminders_email_batch(p_limit integer default 100)
returns table (id uuid, email text, kind text, title text, occurs_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.id, u.email, n.kind, n.title, n.occurs_at
  from horsegpt.care_notifications n join auth.users u on u.id = n.user_id
  join horsegpt.accounts a on a.user_id = n.user_id and a.status = 'active'
  where n.status = 'due' and n.channel = 'email'
  order by n.due_at limit greatest(1, least(coalesce(p_limit, 100), 1000));
$$;
create or replace function horsegpt.notification_pref(p_user uuid, p_category text)
returns table (in_app boolean, email boolean) language sql stable security definer set search_path = '' as $$
  select coalesce(np.in_app, p_category <> 'invite_reminders'),
         coalesce(np.email, p_category in ('messages', 'safety', 'account'))
  from (select 1) one
  left join horsegpt.notification_prefs np on np.user_id = p_user and np.category = p_category;
$$;
drop function if exists horsegpt.extraction_put_back(uuid);
drop function if exists horsegpt.svc_rule_page_read(text, integer, text, text);
drop function if exists horsegpt.svc_rule_pages_due();
drop function if exists horsegpt.svc_notice_email_result(uuid[], boolean);
drop function if exists horsegpt.svc_notice_emails(integer);
drop function if exists horsegpt.email_cutoff();
drop function if exists horsegpt.member_emails_on();
delete from horsegpt.setting_definitions where key in ('member_emails', 'notice_email_wait_minutes', 'email_give_up_hours', 'upload_reader_wait_minutes', 'notice_emails_start_on');
delete from horsegpt.system_settings where key in ('member_emails', 'notice_email_wait_minutes', 'email_give_up_hours', 'upload_reader_wait_minutes', 'notice_emails_start_on');
