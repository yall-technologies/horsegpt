-- The site's own timed jobs run again: reminder emails, notice emails, the weekly look at each rule-book page, and the papers waiting to be read. Additive, except one
-- function that now reads which notice emails start on from a setting. Undo: supabase/undo/UNDO_20261225139910_horsegpt_site_jobs.sql
-- How it runs: the site's scheduler (web/vercel.json) calls the job addresses. Nothing here starts by itself.
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('member_emails', '"on"'::jsonb, false, true, 'on: reminders and notices also go out by email, as each member chose. off: none are sent; everything stays in the app. Turning this on never sends what is already waiting, only what comes after.', 'text', null, null, 3, false, 'Reminder and notice emails', 'Notifications', null),
  ('notice_email_wait_minutes', '5'::jsonb, false, true, 'A notice is emailed only if it is still unread in the app after this long.', 'integer', 0, 1440, null, false, 'Wait before emailing a notice', 'Notifications', 'minutes'),
  ('upload_reader_wait_minutes', '30'::jsonb, false, false, 'When the AI is down, how long a waiting file rests before it is tried again. The try doesn''t count against it.', 'integer', 1, 1440, null, false, 'Wait when the AI is down', 'Uploads', 'minutes'),
  ('upload_reader_give_up_hours', '72'::jsonb, false, false, 'When the AI has been down for a file this long, counted from its first try, each new try counts, and the file is marked as failed after the last one.', 'integer', 1, 720, null, false, 'Start counting tries after', 'Uploads', 'hours'),
  ('email_give_up_hours', '24'::jsonb, false, true, 'A reminder or notice that couldn''t be emailed for this long is not emailed any more. It stays in the app.', 'integer', 1, 168, null, false, 'Give up on an email after', 'Notifications', 'hours'),
  ('notice_emails_start_on', '"messages, safety, account"'::jsonb, false, true, 'Kinds of notice emailed to members who haven''t chosen for themselves. Use these words with commas: messages, follows, mentions, comments, reactions, results_alerts, invites, invite_reminders, reminders, safety, account. none: no kind.', 'text', null, null, 200, false, 'Notice emails that start on', 'Notifications', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, case when s.category = 'Uploads' then 'uploads-documents' else 'today-reminders' end, s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else jsonb_build_object('max_length', s.max_length) end,
       s.unit, s.label, s.description, 'medium'
  from horsegpt.system_settings s where s.key in ('member_emails', 'notice_email_wait_minutes', 'email_give_up_hours', 'upload_reader_wait_minutes', 'upload_reader_give_up_hours', 'notice_emails_start_on')
on conflict (key) do nothing;

-- What a member is told about, and how. Their own choice wins; before they choose, Admin's list says which kinds are emailed.
-- The settings page and every sender read this one function.
create or replace function horsegpt.notification_pref(p_user uuid, p_category text)
returns table (in_app boolean, email boolean) language sql stable security definer set search_path = '' as $$
  select coalesce(np.in_app, p_category <> 'invite_reminders'),
         coalesce(np.email, p_category = any (regexp_split_to_array(lower(coalesce(
           (select btrim(s.value #>> '{}') from horsegpt.system_settings s where s.key = 'notice_emails_start_on'), 'messages, safety, account')), '\s*,\s*')))
  from (select 1) one
  left join horsegpt.notification_prefs np on np.user_id = p_user and np.category = p_category;
$$;

create or replace function horsegpt.member_emails_on()
returns boolean language sql stable security definer set search_path = '' as $$
  -- Off means off however an admin types it: Off, OFF, no, false.
  select coalesce((select lower(btrim(value #>> '{}')) from horsegpt.system_settings where key = 'member_emails'), 'on') not in ('off', 'no', 'false', '0', '');
$$;

-- One row: when the email job first ran (asked_at) and when emails really began (started_at). Nothing from before the beginning is ever emailed,
-- so the first round, and the first one after emails were off, can't send a day of old notices at once.
create table if not exists horsegpt_lockbox.email_start (
  id uuid primary key default gen_random_uuid(),
  only_one boolean not null default true unique check (only_one),
  asked_at timestamptz,
  started_at timestamptz
);
comment on table horsegpt_lockbox.email_start is 'When reminder and notice emails began. Older ones stay in the app and are never emailed. No member data.';
alter table horsegpt_lockbox.email_start enable row level security;
alter table horsegpt_lockbox.email_start force row level security;
-- Nobody signed in is granted this table. If that ever changes, only an admin sees the row.
create policy email_start_admin on horsegpt_lockbox.email_start for select to authenticated
  using ((select auth.uid()) is not null and (select horsegpt.is_admin()));
revoke all on horsegpt_lockbox.email_start from public, anon, authenticated;
insert into horsegpt_lockbox.email_start default values on conflict (only_one) do nothing;

-- The email job calls this before every round. p_ready: the email service has its key. While the Admin switch is off the beginning is forgotten.
create or replace function horsegpt.svc_email_begin(p_ready boolean)
returns timestamptz language sql volatile security definer set search_path = '' as $$
  update horsegpt_lockbox.email_start e
     set asked_at = case when o.is_on then coalesce(e.asked_at, now()) end,
         started_at = case when o.is_on then coalesce(e.started_at, case when p_ready then now() end) end
    from (select horsegpt.member_emails_on() as is_on) o
   where e.only_one
  returning e.started_at;
$$;

-- When an email counts as too old to send. Empty until emails have begun, and then nothing counts as waiting.
create or replace function horsegpt.email_cutoff()
returns timestamptz language sql stable security definer set search_path = '' as $$
  select greatest(e.started_at, now() - make_interval(hours => coalesce(horsegpt.setting_int('email_give_up_hours'), 24)))
    from horsegpt_lockbox.email_start e where e.started_at is not null;
$$;

-- Reminders and safety alerts waiting to be emailed. due_at tells one alert from the next on the same ride: "not back yet", then "needs help".
create or replace function horsegpt.svc_reminder_emails(p_limit integer)
returns table (id uuid, email text, kind text, title text, due_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.id, u.email, n.kind, n.title, n.due_at
  from horsegpt.care_notifications n join auth.users u on u.id = n.user_id
  join horsegpt.accounts a on a.user_id = n.user_id and a.status = 'active'
  where n.status = 'due' and n.channel = 'email' and u.email is not null and n.due_at > horsegpt.email_cutoff() and horsegpt.member_emails_on()
    -- A safety email follows the member's own choice on the notification settings. The alert always shows in the app.
    and (n.kind <> 'safety' or (select p.email from horsegpt.notification_pref(n.user_id, 'safety') p))
  order by (n.kind = 'safety') desc, n.due_at limit greatest(1, least(coalesce(p_limit, 100), 1000));
$$;

-- Saves how one email went. A new alert raised while it was being sent has a later due_at, so it stays waiting and goes out next.
create or replace function horsegpt.svc_reminder_email_result(p_id uuid, p_due_at timestamptz, p_error text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.care_notifications n
     set status = case when p_error is null then 'sent' else 'failed' end, sent_at = now(), error = left(p_error, 500)
   where n.id = p_id and n.due_at = p_due_at and n.status = 'due';
  return found;
end $$;

-- Notices the member chose to get by email, still unread after the wait. Reading one in the app first means no email.
create or replace function horsegpt.svc_notice_emails(p_limit integer)
returns table (id uuid, email text, title text, body text, link text)
language sql stable security definer set search_path = '' as $$
  select n.id, u.email, n.title, n.body, n.link
  from horsegpt.notifications n join auth.users u on u.id = n.user_id
  join horsegpt.accounts a on a.user_id = n.user_id and a.status = 'active'
  where n.email_state = 'pending' and n.read_at is null and u.email is not null and horsegpt.member_emails_on()
    and n.created_at > horsegpt.email_cutoff()
    and n.created_at <= now() - make_interval(mins => coalesce(horsegpt.setting_int('notice_email_wait_minutes'), 5))
  order by (n.category = 'safety') desc, n.created_at limit greatest(1, least(coalesce(p_limit, 100), 1000));
$$;

create or replace function horsegpt.svc_notice_email_result(p_ids uuid[], p_sent boolean)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  update horsegpt.notifications set email_state = case when p_sent then 'sent' else 'failed' end
   where id = any (p_ids) and email_state = 'pending';
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Rule-book pages due for a look. The Imports switch for this job stops it, and its rate caps one run.
create or replace function horsegpt.svc_rule_pages_due()
returns table (url text, timeout_ms integer) language sql stable security definer set search_path = '' as $$
  select p.url, s.timeout_ms
  from horsegpt.rulebook_watch_pages p join horsegpt.ingest_scrapers s on s.slug = 'rulebook_watch' and s.enabled
  where p.active and p.next_check <= now()
  order by p.next_check
  limit least((select s2.rate_per_minute from horsegpt.ingest_scrapers s2 where s2.slug = 'rulebook_watch'),
              coalesce((select nullif(r.value, '')::int from horsegpt.rulebook_settings r where r.key = 'watch.pages_per_run'), 150));
$$;

-- Saves one look at a page, keeps a run row for it, and tells every admin when the page changed or is gone.
create or replace function horsegpt.svc_rule_page_read(p_url text, p_status integer, p_hash text, p_excerpt text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_seen uuid[]; v_job uuid; v_exit text := case when p_status = 0 then 'timeout' else 'worked' end; c record; ad record;
begin
  select array_agg(id) into v_seen from horsegpt.rulebook_changes where url = p_url;
  perform horsegpt.rulebook_record_page_check(p_url, p_status, p_hash, p_excerpt);
  -- A page that didn't open is tried again tomorrow, not next week.
  if p_hash is null and p_status not in (404, 410) then
    update horsegpt.rulebook_watch_pages set next_check = least(next_check, now() + interval '1 day') where url = p_url;
  end if;
  update horsegpt.ingest_scrapers set last_exit = v_exit, updated_at = now() where slug = 'rulebook_watch' returning id into v_job;
  insert into horsegpt.ingest_runs (scraper_id, source_url, exit_gate, status)
  values (v_job, p_url, v_exit, case when p_hash is null then 'failed' else 'done' end);
  select x.id, x.kind into c from horsegpt.rulebook_changes x where x.url = p_url and x.id <> all (coalesce(v_seen, '{}')) limit 1;
  if c.id is null then return false; end if;
  for ad in select user_id from horsegpt.admins loop
    perform horsegpt.notify(ad.user_id, 'account', 'rule_page', case c.kind when 'rule page gone' then 'A rule-book page is gone' else 'A rule-book page changed' end,
      p_url, '/admin/rulebook', null, 'rulebook_change', c.id);
  end loop;
  return true;
end $$;

-- The AI was down, so the file was never looked at: back in line, with the try given back.
alter table horsegpt.extraction_jobs add column if not exists ai_down_since timestamptz;
comment on column horsegpt.extraction_jobs.ai_down_since is 'When this file was first put back because the AI was down.';
create or replace function horsegpt.extraction_put_back(p_job uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_upload uuid;
begin
  -- A paper the AI has kept stumbling on for this long since its first try: from here each try counts, and it fails after the last one.
  if exists (select 1 from horsegpt.extraction_jobs j where j.id = p_job and j.status = 'running'
             and j.ai_down_since < now() - make_interval(hours => coalesce(horsegpt.setting_int('upload_reader_give_up_hours'), 72))) then
    perform horsegpt.extraction_fail(p_job, 'The AI could not read it', true);
    return true;
  end if;
  update horsegpt.extraction_jobs j
     set status = 'queued', attempts = greatest(j.attempts - 1, 0), started_at = null, error = 'The AI was down', ai_down_since = coalesce(j.ai_down_since, now()),
         run_after = now() + make_interval(mins => coalesce(horsegpt.setting_int('upload_reader_wait_minutes'), 30))
   where j.id = p_job and j.status = 'running' returning j.upload_id into v_upload;
  if v_upload is null then return false; end if;
  update horsegpt.uploads u set status = 'queued' where u.id = v_upload and u.status = 'reading';
  return true;
end $$;

revoke all on function horsegpt.member_emails_on(), horsegpt.svc_email_begin(boolean), horsegpt.email_cutoff(), horsegpt.svc_reminder_emails(integer), horsegpt.svc_reminder_email_result(uuid, timestamptz, text), horsegpt.svc_notice_emails(integer),
  horsegpt.svc_notice_email_result(uuid[], boolean), horsegpt.svc_rule_pages_due(), horsegpt.svc_rule_page_read(text, integer, text, text), horsegpt.extraction_put_back(uuid)
  from public, anon, authenticated;
grant execute on function horsegpt.svc_email_begin(boolean), horsegpt.svc_reminder_emails(integer), horsegpt.svc_reminder_email_result(uuid, timestamptz, text), horsegpt.svc_notice_emails(integer), horsegpt.svc_notice_email_result(uuid[], boolean),
  horsegpt.svc_rule_pages_due(), horsegpt.svc_rule_page_read(text, integer, text, text), horsegpt.extraction_put_back(uuid) to service_role;
