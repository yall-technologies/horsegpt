-- Warns the admins when work that runs on a timer is left undone past its time. It looks at the work itself, never at the timer,
-- so a job that says it ran but did nothing is caught too.
-- Adds one table, two functions and two admin settings. One hourly clean-up also runs the check, so either timer can report the other.
-- Runs after the site jobs file (20261225139910) and the phone alerts file (20261224163000).
-- Undo: supabase/undo/UNDO_20261225139920_horsegpt_stopped_jobs.sql

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('job_late_minutes', '15'::jsonb, false, false, 'How many minutes past its due time timed work can be before the admins are told.', 'integer', 5, 1440, null, false, 'Timed work counts as stopped after', 'Health', 'minutes'),
  ('job_tell_again_hours', '24'::jsonb, false, false, 'How long to wait before telling the admins about the same stopped job again.', 'integer', 1, 168, null, false, 'Tell admins again after', 'Health', 'hours')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-studio', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('job_late_minutes', 'job_tell_again_hours')
on conflict (key) do nothing;

create table horsegpt.job_watch (
  id uuid primary key default gen_random_uuid(),
  job_name text not null unique,
  label text not null,
  every_minutes integer not null check (every_minutes > 0),
  state text not null default 'ok' check (state in ('ok', 'late')),
  waiting_since timestamptz,
  mark uuid,
  first_seen timestamptz not null default now(),
  moved_at timestamptz,
  told_at timestamptz,
  checked_at timestamptz not null default now()
);
comment on table horsegpt.job_watch is 'One line per timed job: the oldest work it has left undone, and if that is late. No member data.';
alter table horsegpt.job_watch enable row level security;
alter table horsegpt.job_watch force row level security;
create policy job_watch_admin on horsegpt.job_watch for select to authenticated
  using ((select auth.uid()) is not null and (select horsegpt.is_admin()));
revoke all on horsegpt.job_watch from public, anon, authenticated;
grant select on horsegpt.job_watch to authenticated;
grant all on horsegpt.job_watch to service_role;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('job_watch', 'id', '{id}', 'document_artifact', 'job_watch', null, 'job_name', null, 'belongs_to', true, false, 'One timed job being watched')
on conflict (home_table) do nothing;
create trigger job_watch_node after insert or delete or update of job_name on horsegpt.job_watch
  for each row execute function core.sync_node_trigger();

-- Each timed job, how often it runs, and since when its oldest piece of work has been due. Null means nothing is waiting.
-- drops_after: work this old falls out by itself, so its leaving doesn't mean the job did it.
-- mark: the search index keeps no times, so one waiting line is remembered and looked for again at the next check.
create function horsegpt.job_work_left()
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

-- Saves what is waiting and tells each admin when a job falls behind. A long queue that is moving is not late.
create function horsegpt.run_jobs_check()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_grace interval := make_interval(mins => coalesce(horsegpt.setting_int('job_late_minutes'), 15));
  v_again interval := make_interval(hours => coalesce(horsegpt.setting_int('job_tell_again_hours'), 24));
  v_bad integer := 0; v_late boolean; v_moved timestamptz; v_tell boolean; r record; a record;
begin
  perform pg_advisory_xact_lock(hashtextextended('job_watch', 0));
  -- A job switched off in Admin is not watched, so its line can't stay on "stopped".
  update horsegpt.job_watch w set state = 'ok', waiting_since = null, checked_at = now()
   where w.state = 'late' and not exists (select 1 from horsegpt.job_work_left() l where l.job_name = w.job_name);
  for r in select l.*, w.id, w.waiting_since as was_waiting, w.first_seen, w.moved_at, w.told_at
             from horsegpt.job_work_left() l left join horsegpt.job_watch w on w.job_name = l.job_name loop
    if r.id is null then
      insert into horsegpt.job_watch (job_name, label, every_minutes, waiting_since, mark) values (r.job_name, r.label, r.every_minutes, r.waiting_since, r.mark);
      continue;
    end if;
    v_moved := case when r.was_waiting is not null and (r.waiting_since is null or r.waiting_since > r.was_waiting)
                     and (r.drops_after is null or r.was_waiting > now() - r.drops_after) then now() else r.moved_at end;
    v_late := r.waiting_since is not null
      and now() > greatest(r.waiting_since, r.first_seen, v_moved) + make_interval(mins => r.every_minutes) + v_grace;
    v_tell := v_late and (r.told_at is null or r.told_at < now() - v_again);
    update horsegpt.job_watch w
       set label = r.label, every_minutes = r.every_minutes, waiting_since = r.waiting_since, mark = r.mark, moved_at = v_moved,
           state = case when v_late then 'late' else 'ok' end, told_at = case when v_tell then now() else w.told_at end, checked_at = now()
     where w.id = r.id;
    if v_late then v_bad := v_bad + 1; end if;
    if v_tell then
      for a in select x.user_id from horsegpt.admins x loop
        perform horsegpt.notify(a.user_id, 'safety', 'job_stopped', format('Timed work has stopped: %s', r.label),
          'Work is waiting past its time. Tap to see it.', '/admin/dlq', null, 'job_watch', r.id);
      end loop;
    end if;
  end loop;
  return v_bad;
end $$;

-- The hourly clean-up also runs the check. If the check fails, the clean-up still counts.
create or replace function horsegpt.chat_housekeeping()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt_lockbox.conversations c where c.is_temporary and c.updated_at < now() - interval '1 day';
  delete from horsegpt_lockbox.question_log q where q.asked_at < now() - interval '2 days';
  delete from horsegpt.answer_cache a where a.expires_at < now() - interval '1 day';
  begin
    perform horsegpt.run_jobs_check();
  exception when others then
    raise warning 'timed work check failed: %', sqlerrm;
  end;
end $$;

revoke all on function horsegpt.job_work_left(), horsegpt.run_jobs_check() from public, anon, authenticated;
grant execute on function horsegpt.run_jobs_check() to service_role;
