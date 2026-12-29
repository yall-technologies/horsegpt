-- Undo of 20261226155500_horsegpt_ai_choice.sql. Put the older code back FIRST: the new code needs these settings, and without them it reads nothing.
-- The older code uses the built-in cloud accounts again whenever no account is added in Admin. What Admin changed in these settings is lost.
drop function if exists horsegpt.ai_use_give_back(uuid, text);
drop function if exists horsegpt.upload_read_again(uuid, uuid[]);
drop function if exists horsegpt.extraction_wait(uuid);
drop function if exists horsegpt.admin_set_ai_account_place(uuid, text, text);
alter table horsegpt.ai_accounts drop constraint if exists ai_accounts_own_plain_address;
alter table horsegpt.ai_accounts drop column if exists runs_on;
alter table horsegpt.system_settings drop constraint if exists system_settings_ai_own;
alter table horsegpt.system_settings drop constraint if exists system_settings_ai_use;
delete from horsegpt.setting_definitions where key like 'ai\_use\_%' or key like 'ai\_builtin\_model\_%' or key like 'ai\_own\_%';
delete from horsegpt.system_settings where key like 'ai\_use\_%' or key like 'ai\_builtin\_model\_%' or key like 'ai\_own\_%';
delete from horsegpt.feature_flags where key = 'cloud_ai';
-- The list of work left, as it was (20261225139920).
create or replace function horsegpt.job_work_left()
returns table (job_name text, label text, every_minutes integer, waiting_since timestamptz, drops_after interval, mark uuid)
language sql stable security definer set search_path = '' as $$
  select 'care-reminders', 'Care reminders', 5,
    (select min(n.due_at) from horsegpt.care_notifications n where n.status = 'pending' and n.due_at <= now()), null::interval, null::uuid
  union all select 'booking-reminders', 'Booking reminders', 60,
    (select min(greatest(b.starts_at - interval '24 hours', b.updated_at)) from horsegpt.offer_bookings b
      where b.status = 'confirmed' and b.reminded_at is null and b.starts_at between now() and now() + interval '24 hours'), interval '24 hours', null
  union all select 'daily-reminders', 'Invite and profile reminders', 1440,
    least((select min(greatest(i.expires_at - interval '3 days', i.created_at)) from horsegpt.invite_links i
            where i.used_at is null and i.revoked_at is null and i.expiry_reminded_at is null and i.created_by is not null
              and i.expires_at between now() and now() + interval '3 days'),
          (select min(a.remind_at) from horsegpt.add_later a where a.done_at is null and a.remind_at <= now() and a.reminded_at is null)), interval '3 days', null
  union all select 'sales-closing', 'Closing ended auctions and ads', 1,
    least((select min(l.ends_at) from horsegpt.auction_lots l join horsegpt.auctions a on a.id = l.auction_id
            where l.status = 'open' and a.status = 'live' and l.ends_at <= now()),
          (select min(s.expires_at) from horsegpt.listings s where s.status = 'active' and s.expires_at <= now())), null, null
  union all select 'results-publishing', 'Publishing results on time', 10,
    (select min(u.publish_at) from horsegpt.result_uploads u where u.status = 'confirmed' and u.publish_at <= now()), null, null
  union all select 'chat-clean-up', 'Clearing old chat data', 60,
    least((select min(c.updated_at) + interval '1 day' from horsegpt_lockbox.conversations c where c.is_temporary and c.updated_at < now() - interval '1 day'),
          (select min(q.asked_at) + interval '2 days' from horsegpt_lockbox.question_log q where q.asked_at < now() - interval '2 days'),
          (select min(a.expires_at) + interval '1 day' from horsegpt.answer_cache a where a.expires_at < now() - interval '1 day')), null, null
  union all select 'limit-clean-up', 'Clearing old limit counts', 60,
    (select min(h.hit_at) + interval '1 day' from horsegpt_lockbox.rate_hits h where h.hit_at < now() - interval '1 day'), null, null
  union all select 'search-index', 'Updating the search index', 10,
    case when k.kept then w.waiting_since when exists (select 1 from horsegpt.wiki_dirty) then now() end, null,
    case when k.kept then w.mark else (select d.row_uuid from horsegpt.wiki_dirty d limit 1) end
    from (select 1) one left join horsegpt.job_watch w on w.job_name = 'search-index'
    cross join lateral (select exists (select 1 from horsegpt.wiki_dirty d where d.row_uuid = w.mark) as kept) k
  union all select 'closed-accounts', 'Removing closed accounts', 1440,
    (select min(a.reactivate_until) from horsegpt.accounts a where a.status = 'closed' and a.reactivate_until <= now()), null, null
    where coalesce((select (s.value #>> '{}')::boolean from horsegpt.system_settings s where s.key = 'delete_closed_accounts'), false)
  union all select 'paper-reading', 'Reading uploaded papers', 5,
    case when horsegpt.setting_int('upload_reader_batch') > 0 and not horsegpt.flag_on('stop_ai') then
      (select min(j.created_at) from horsegpt.extraction_jobs j where j.status = 'queued' or (j.status = 'running' and j.started_at < now() - interval '15 minutes')) end, null, null
  union all select 'emails', 'Reminder and notice emails', 5,
    case when horsegpt.member_emails_on() then
      -- A job that runs but has no key for the email service has never begun: that counts as waiting since it first ran.
      least((select e.asked_at from horsegpt_lockbox.email_start e where e.started_at is null),
            (select min(b.due_at) from horsegpt.svc_reminder_emails(1000) b),
            (select min(n.created_at + make_interval(mins => coalesce(horsegpt.setting_int('notice_email_wait_minutes'), 5)))
               from horsegpt.notifications n join auth.users u on u.id = n.user_id and u.email is not null
               join horsegpt.accounts a on a.user_id = n.user_id and a.status = 'active'
              where n.email_state = 'pending' and n.read_at is null and n.created_at > horsegpt.email_cutoff()
                and n.created_at <= now() - make_interval(mins => coalesce(horsegpt.setting_int('notice_email_wait_minutes'), 5)))) end,
    now() - horsegpt.email_cutoff(), null
  union all select 'rule-pages', 'Looking at rule-book pages', 60,
    (select min(p.next_check) from horsegpt.rulebook_watch_pages p join horsegpt.ingest_scrapers s on s.slug = 'rulebook_watch' and s.enabled
      where p.active and p.next_check <= now()), null, null
  union all select 'phone-alerts', 'Alerts on phones', 1,
    case when horsegpt.phone_alerts_on() then (select min(q.next_at) from horsegpt_lockbox.push_queue q where q.next_at <= now()) end, null, null
$$;
