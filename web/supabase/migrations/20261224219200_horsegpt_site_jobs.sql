-- The site's own timed jobs run again: reminder emails, notice emails, and the weekly look at each rule-book page. Additive, except one
-- function that now also skips emails too old to send. Undo: supabase/undo/UNDO_20261224219200_horsegpt_site_jobs.sql
-- How it runs: the database clock calls the site's job address with that job's own word. No key has to be set by hand.
create table if not exists horsegpt_lockbox.site_jobs (
  id uuid primary key default gen_random_uuid(),
  job text not null unique,
  path text not null check (path ~ '^/api/cron/[a-z-]+$'),
  wake_word text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  last_woken timestamptz
);
alter table horsegpt_lockbox.site_jobs enable row level security;
alter table horsegpt_lockbox.site_jobs force row level security;
-- Nobody is given the right to read this table. If that ever changes by mistake, only an admin gets through.
drop policy if exists site_jobs_admin on horsegpt_lockbox.site_jobs;
create policy site_jobs_admin on horsegpt_lockbox.site_jobs for select to authenticated using (horsegpt.is_admin() and (select auth.uid()) is not null);
revoke all on horsegpt_lockbox.site_jobs from public, anon, authenticated;
insert into horsegpt_lockbox.site_jobs (job, path) values ('emails', '/api/cron/reminders'), ('rule_pages', '/api/cron/rulebook') on conflict (job) do nothing;

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('member_emails', '"on"'::jsonb, false, true, 'on: reminders and notices also go out by email, as each member chose. off: none are sent; everything stays in the app.', 'text', null, null, 3, false, 'Reminder and notice emails', 'Notifications', null),
  ('site_job_address', '"https://horsegpt.com"'::jsonb, false, true, 'The site the database wakes for its timed jobs. Change it only if the site''s address changes.', 'text', null, null, 200, false, 'Address for timed jobs', 'Notifications', null),
  ('notice_email_wait_minutes', '5'::jsonb, false, true, 'A notice is emailed only if it is still unread in the app after this long.', 'integer', 0, 1440, null, false, 'Wait before emailing a notice', 'Notifications', 'minutes'),
  ('email_give_up_hours', '24'::jsonb, false, true, 'A reminder or notice that couldn''t be emailed for this long is not emailed any more. It stays in the app.', 'integer', 1, 168, null, false, 'Give up on an email after', 'Notifications', 'hours')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'today-reminders', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else jsonb_build_object('max_length', s.max_length) end,
       s.unit, s.label, s.description, 'medium'
  from horsegpt.system_settings s where s.key in ('member_emails', 'site_job_address', 'notice_email_wait_minutes', 'email_give_up_hours')
on conflict (key) do nothing;

create or replace function horsegpt.wake_site_job(p_job text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_site text; v_job horsegpt_lockbox.site_jobs;
begin
  select * into v_job from horsegpt_lockbox.site_jobs where job = p_job;
  if v_job.id is null then return 'no_job'; end if;
  if to_regnamespace('net') is null then return 'no_net'; end if;
  select rtrim(value #>> '{}', '/') into v_site from horsegpt.system_settings where key = 'site_job_address';
  if coalesce(v_site, '') !~ '^https://' then return 'no_address'; end if;
  execute 'select net.http_get(url := $1, headers := $2)'
    using v_site || v_job.path, jsonb_build_object('Authorization', 'Bearer ' || v_job.wake_word);
  update horsegpt_lockbox.site_jobs set last_woken = now() where id = v_job.id;
  return 'woken';
end $$;

create or replace function horsegpt.svc_site_job_ok(p_job text, p_word text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt_lockbox.site_jobs j where j.job = p_job
    and extensions.digest(j.wake_word, 'sha256') = extensions.digest(coalesce(p_word, ''), 'sha256'));
$$;

create or replace function horsegpt.member_emails_on()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select value #>> '{}' from horsegpt.system_settings where key = 'member_emails'), 'on') <> 'off';
$$;

-- When an email counts as too old to send.
create or replace function horsegpt.email_cutoff()
returns timestamptz language sql stable security definer set search_path = '' as $$
  select now() - make_interval(hours => coalesce(horsegpt.setting_int('email_give_up_hours'), 24));
$$;

create or replace function horsegpt.reminders_email_batch(p_limit integer default 100)
returns table (id uuid, email text, kind text, title text, occurs_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.id, u.email, n.kind, n.title, n.occurs_at
  from horsegpt.care_notifications n join auth.users u on u.id = n.user_id
  join horsegpt.accounts a on a.user_id = n.user_id and a.status = 'active'
  where n.status = 'due' and n.channel = 'email' and n.due_at > horsegpt.email_cutoff() and horsegpt.member_emails_on()
  order by n.due_at limit greatest(1, least(coalesce(p_limit, 100), 1000));
$$;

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
  order by n.created_at limit greatest(1, least(coalesce(p_limit, 100), 1000));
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

create or replace function horsegpt.emails_tick()
returns text language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from horsegpt.reminders_email_batch(1)) and not exists (select 1 from horsegpt.svc_notice_emails(1)) then return 'idle'; end if;
  return horsegpt.wake_site_job('emails');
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

create or replace function horsegpt.rule_pages_tick()
returns text language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from horsegpt.svc_rule_pages_due()) then return 'idle'; end if;
  return horsegpt.wake_site_job('rule_pages');
end $$;

revoke all on function horsegpt.wake_site_job(text), horsegpt.svc_site_job_ok(text, text), horsegpt.member_emails_on(), horsegpt.email_cutoff(),
  horsegpt.reminders_email_batch(integer), horsegpt.svc_notice_emails(integer), horsegpt.svc_notice_email_result(uuid[], boolean),
  horsegpt.emails_tick(), horsegpt.svc_rule_pages_due(), horsegpt.svc_rule_page_read(text, integer, text, text), horsegpt.rule_pages_tick()
  from public, anon, authenticated;
grant execute on function horsegpt.svc_site_job_ok(text, text), horsegpt.reminders_email_batch(integer), horsegpt.svc_notice_emails(integer),
  horsegpt.svc_notice_email_result(uuid[], boolean), horsegpt.svc_rule_pages_due(), horsegpt.svc_rule_page_read(text, integer, text, text) to service_role;

-- The two parts only the hosted database has: the caller, and the clock.
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then create extension if not exists pg_net; end if;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('horsegpt-emails', '*/5 * * * *', 'select horsegpt.emails_tick()');
    perform cron.schedule('horsegpt-rule-pages', '23 * * * *', 'select horsegpt.rule_pages_tick()');
  end if;
end $$;
