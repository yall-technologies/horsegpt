-- The evening report writes itself and tells admins (SAAS-039). The table and the screen were here; nothing ever filled them.
-- Counts for today and the last 7 days, never who. Adds one setting, one job and two functions. Changes no saved row.
-- Needs 20261224192000 (days the app was opened, first horses). Undo: supabase/undo/UNDO_20261224195000_horsegpt_evening_report.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('evening_report_hour', '18'::jsonb, false, false, 'The hour the evening report is made and sent to admins, 0 to 23, on the same clock as the daily question limit. Empty turns it off.', 'integer', 0, 23, null, true, 'Evening report hour', 'Live numbers', 'hour')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-studio', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'evening_report_hour'
on conflict (key) do nothing;

-- Everything counted from p_from on. Test accounts are left out of the member counts; money and AI cost are whole.
create or replace function horsegpt.report_counts(p_from timestamptz)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'joined', (select count(*) from horsegpt.accounts a where a.created_at >= p_from and not coalesce(a.is_test, false)),
    'opened_app', (select count(distinct d.user_id) from horsegpt.member_active_days d join horsegpt.accounts a on a.user_id = d.user_id
                    where d.day >= horsegpt.app_day(p_from) and not coalesce(a.is_test, false)),
    'first_horses', (select count(*) from horsegpt.member_first_horses f join horsegpt.accounts a on a.user_id = f.user_id
                      where f.first_at >= p_from and not coalesce(a.is_test, false)),
    'page_claims', (select count(*) from horsegpt.page_claims c where c.created_at >= p_from) + (select count(*) from horsegpt.registry_claims c where c.created_at >= p_from),
    'invites_sent', (select count(*) from horsegpt.invite_links i where i.created_at >= p_from),
    'invites_used', (select count(*) from horsegpt.invite_links i where i.used_at >= p_from),
    'questions', (select count(*) from horsegpt.ai_usage u where u.created_at >= p_from),
    'ai_failed', (select count(*) from horsegpt.ai_usage u where u.created_at >= p_from and u.outcome = 'failed'),
    'ai_cost_cents', (select round(coalesce(sum(u.cost_usd), 0) * 100, 2) from horsegpt.ai_usage u where u.created_at >= p_from),
    'plan_money_cents', (select coalesce(sum(i.gross_cents), 0) from horsegpt.invoices i where i.status = 'paid' and i.paid_at >= p_from))
$$;

-- Run every hour by the job below. Makes today's report once, at the hour set in Admin, and puts it in each admin's bell.
create or replace function horsegpt.run_evening_report()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_tz text := coalesce(horsegpt.setting('quota_timezone') #>> '{}', 'UTC');
  v_hour integer := horsegpt.setting_int('evening_report_hour');
  v_now timestamp := now() at time zone v_tz;
  v_midnight timestamptz := date_trunc('day', v_now) at time zone v_tz;
  v_today jsonb; v_id uuid; v_sent integer := 0; r record;
begin
  if v_hour is null or extract(hour from v_now) < v_hour then return 0; end if;
  if exists (select 1 from horsegpt.evening_reports e where e.report_day = v_now::date) then return 0; end if;
  v_today := horsegpt.report_counts(v_midnight);
  insert into horsegpt.evening_reports (report_day, body) values (v_now::date, jsonb_build_object(
    'today', v_today, 'week', horsegpt.report_counts(v_midnight - interval '6 days'),
    'waiting', jsonb_build_object(
      'reports', (select count(*) from horsegpt.reports x where x.resolved_at is null),
      'tickets', (select count(*) from horsegpt.support_tickets x where x.closed_at is null),
      'failed_jobs', (select count(*) from horsegpt.webhook_events x where x.status in ('failed', 'dead'))),
    'plan_month_cents', (select coalesce(sum(case when s.billing_interval = 'year' then coalesce(p.yearly_price_cents, 0) / 12 else coalesce(p.price_cents, 0) end * s.seats), 0)
      from horsegpt.subscriptions s join horsegpt.plans p on p.slug = s.plan_slug where s.status = 'active')))
  on conflict (report_day) do nothing returning id into v_id;
  if v_id is null then return 0; end if;
  for r in select s.user_id from horsegpt.admins s loop
    if horsegpt.notify(r.user_id, 'reminders', 'evening_report',
         format('Today: %s joined, %s opened the app, %s AI questions', v_today ->> 'joined', v_today ->> 'opened_app', v_today ->> 'questions'),
         'Tap for the full evening report, with the last 7 days.', '/admin/evening', null, 'evening_report', v_id) is not null then v_sent := v_sent + 1; end if;
  end loop;
  if v_sent > 0 then update horsegpt.evening_reports set status = 'sent' where id = v_id; end if;
  return v_sent;
end $$;
revoke all on function horsegpt.report_counts(timestamptz), horsegpt.run_evening_report() from public, anon, authenticated;
grant execute on function horsegpt.run_evening_report() to service_role;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('horsegpt-evening-report', '3 * * * *', 'select horsegpt.run_evening_report()');
  end if;
end $$;
