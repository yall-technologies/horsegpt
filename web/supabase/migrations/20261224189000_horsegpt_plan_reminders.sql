-- Failed plan payments and cancelled plans (SAAS-216): reminders inside the app, once a day.
-- Reads subscriptions and writes notifications through notify(), so blocked, closed and opted-out members are handled as everywhere else.
-- Stripe keeps retrying the card by itself; nothing here charges, cancels or changes a plan.
-- Undo: supabase/undo/UNDO_20261224189000_horsegpt_plan_reminders.sql

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('yearly_plan_first', true, false, 'The Plans page opens on yearly prices. Off: it opens on monthly.')
on conflict (key) do nothing;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('failed_payment_reminders', '3'::jsonb, false, false, 'How many reminders a member gets while a failed plan payment is open. 0 turns them off.', 'integer', 0, 10, null, false, 'Failed payment reminders', 'Plans', 'reminders'),
  ('failed_payment_reminder_gap_days', '3'::jsonb, false, false, 'Days between failed payment reminders.', 'integer', 1, 30, null, false, 'Days between payment reminders', 'Plans', 'days'),
  ('win_back_after_days', '7'::jsonb, false, false, 'Days after a paid plan ends before one come-back message in the app. 0 turns it off.', 'integer', 0, 90, null, false, 'Come-back message after', 'Plans', 'days')
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'plans-billing', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('failed_payment_reminders', 'failed_payment_reminder_gap_days', 'win_back_after_days')
on conflict (key) do nothing;

create or replace function horsegpt.run_plan_reminders()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r record; v_n int := 0;
  v_max int := horsegpt.setting_int('failed_payment_reminders', 3);
  v_gap int := horsegpt.setting_int('failed_payment_reminder_gap_days', 3);
  v_back int := horsegpt.setting_int('win_back_after_days', 7);
begin
  -- The payer, while the plan is still open. The link carries the last day to pay, which stays the same for one failed
  -- payment and is new for the next one, so each failure gets its own round of reminders.
  for r in
    select s.id, s.account_id, s.grace_until, p.name, f.link, count(n.id) sent, max(n.created_at) last_at
    from horsegpt.subscriptions s join horsegpt.plans p on p.slug = s.plan_slug
    cross join lateral (select '/plans#pay-by-' || to_char(s.grace_until, 'YYYY-MM-DD') link) f
    left join horsegpt.notifications n on n.user_id = s.account_id and n.kind = 'plan_payment_failed' and n.ref_id = s.id and n.link = f.link
    where s.status = 'past_due' and s.grace_until > now() and s.account_id is not null and not s.cancel_at_period_end
    group by s.id, p.name, f.link
  loop
    -- An hour of slack, so a daily run that starts a little early still counts as a day later.
    continue when r.sent >= v_max or r.last_at > now() - make_interval(days => v_gap) + interval '1 hour';
    if horsegpt.notify(r.account_id, 'account', 'plan_payment_failed', 'Your ' || r.name || ' payment did not go through',
         'Update your card by ' || to_char(r.grace_until, 'FMMonth FMDD') || ' to keep ' || r.name || '. Your horses and records stay yours either way.',
         r.link, null, 'subscription', r.id) is not null then
      v_n := v_n + 1;
    end if;
  end loop;

  -- One message after a plan ends, in the app only, and never to someone who has a paid plan again.
  if v_back > 0 then
    for r in
      select distinct on (s.account_id) s.id, s.account_id, p.name
      from horsegpt.subscriptions s join horsegpt.plans p on p.slug = s.plan_slug
      where s.status = 'canceled' and s.account_id is not null
        and s.canceled_at <= now() - make_interval(days => v_back) and s.canceled_at > now() - make_interval(days => v_back + 7)
        and not exists (select 1 from horsegpt.billing_plan_of(s.account_id) b where b.plan_slug <> 'free')
        and not exists (select 1 from horsegpt.notifications n where n.user_id = s.account_id and n.kind = 'plan_win_back' and n.ref_id = s.id)
      order by s.account_id, s.canceled_at desc
    loop
      if horsegpt.notify(r.account_id, 'reminders', 'plan_win_back', 'Want ' || r.name || ' back?',
           'Everything you saved is still here on Free. You can pick a plan again any time.', '/plans', null, 'subscription', r.id) is not null then
        v_n := v_n + 1;
      end if;
    end loop;
  end if;
  return v_n;
end $$;
revoke all on function horsegpt.run_plan_reminders() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-plan-reminders';
    perform cron.schedule('horsegpt-plan-reminders', '30 15 * * *', 'select horsegpt.run_plan_reminders()');
  end if;
end $$;
