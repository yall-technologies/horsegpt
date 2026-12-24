-- Watch for texts that never arrive (SAAS-190). Twilio tells us how each text ended; when too many fail, every admin
-- gets a notice that day. No phone number and no message text is ever saved here, only Twilio's own number for the text.
-- Undo: supabase/undo/UNDO_20261224202000_horsegpt_text_watch.sql

create table if not exists horsegpt_lockbox.text_outcomes (
  id uuid primary key default gen_random_uuid(),
  text_ref text not null unique check (text_ref ~ '^[A-Za-z0-9]{10,64}$'),
  outcome text not null check (outcome in ('sending', 'delivered', 'failed')),
  error_code integer check (error_code between 1 and 999999),
  first_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists text_outcomes_updated_idx on horsegpt_lockbox.text_outcomes (updated_at desc);
alter table horsegpt_lockbox.text_outcomes enable row level security;
alter table horsegpt_lockbox.text_outcomes force row level security;
revoke all on horsegpt_lockbox.text_outcomes from public, anon, authenticated;
create policy text_outcomes_admin on horsegpt_lockbox.text_outcomes for select to authenticated using ((select auth.uid()) is not null and (select horsegpt.is_admin()));
comment on table horsegpt_lockbox.text_outcomes is 'How each text ended, as Twilio reported it. Never holds a phone number or the words of a text.';

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('text_fail_alert_percent', '2'::jsonb, false, false, 'Admins get a notice when more than this share of texts fail to arrive.', 'integer', 1, 100, null, false, 'Failed texts before a notice', 'Sign-in', 'percent'),
  ('text_fail_min_count', '20'::jsonb, false, false, 'How many texts must have finished before the share is judged, so one bad number doesn''t set it off.', 'integer', 1, 100000, null, false, 'Texts needed to judge', 'Sign-in', 'texts'),
  ('text_fail_window_hours', '24'::jsonb, false, false, 'How far back failed texts are counted.', 'integer', 1, 720, null, false, 'Hours of texts counted', 'Sign-in', 'hours')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('text_fail_alert_percent', 'text_fail_min_count', 'text_fail_window_hours')
on conflict (key) do nothing;

alter table horsegpt.admin_alerts drop constraint if exists admin_alerts_kind_check;
alter table horsegpt.admin_alerts add constraint admin_alerts_kind_check
  check (kind in ('payment_failed', 'webhook_failed', 'chargeback', 'text_failed', 'other'));

-- Counts for the watched hours. Server only; the two functions below use it, so the notice and the screen always agree.
create or replace function horsegpt.text_counts()
returns table (delivered bigint, failed bigint, sending bigint, over_limit boolean)
language sql stable security definer set search_path = '' as $$
  with c as (
    select count(*) filter (where t.outcome = 'delivered') d, count(*) filter (where t.outcome = 'failed') f,
           count(*) filter (where t.outcome = 'sending') s
      from horsegpt_lockbox.text_outcomes t
     where t.updated_at > now() - make_interval(hours => horsegpt.setting_int('text_fail_window_hours')))
  select c.d, c.f, c.s,
         c.d + c.f >= horsegpt.setting_int('text_fail_min_count')
           and c.f * 100 > (c.d + c.f) * horsegpt.setting_int('text_fail_alert_percent')
    from c;
$$;

-- Saves what Twilio said about one text. Reports can come late or twice, so a finished text never goes back to "sending".
create or replace function horsegpt.svc_text_outcome(p_ref text, p_outcome text, p_error integer default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_c record; v_alert uuid; v_msg text;
begin
  insert into horsegpt_lockbox.text_outcomes as t (text_ref, outcome, error_code)
  values (p_ref, p_outcome, case when p_outcome = 'failed' then p_error end)
  on conflict (text_ref) do update
    set outcome = excluded.outcome, error_code = coalesce(excluded.error_code, case when excluded.outcome = 'failed' then t.error_code end), updated_at = now()
    where excluded.outcome <> 'sending' and (t.outcome, t.error_code) is distinct from (excluded.outcome, excluded.error_code);
  if p_outcome <> 'failed' then return 'saved'; end if;
  select * into v_c from horsegpt.text_counts();
  if not coalesce(v_c.over_limit, false) then return 'saved'; end if;
  v_msg := v_c.failed || ' of the last ' || (v_c.delivered + v_c.failed) || ' texts did not arrive. People may be waiting for a sign-in code.';
  insert into horsegpt.admin_alerts (kind, period_key, message)
  values ('text_failed', to_char(now() at time zone 'UTC', 'YYYY-MM-DD'), v_msg)
  on conflict (kind, period_key) do nothing returning id into v_alert;
  if v_alert is null then return 'saved'; end if;  -- one notice a day
  perform horsegpt.notify(a.user_id, 'account', 'text_failed', 'Texts are not arriving', v_msg, '/admin') from horsegpt.admins a;
  return 'alerted';
end $$;

-- For the Overview screen: the counts, and the reasons with how many texts each stopped.
create or replace function horsegpt.admin_text_health()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_c record;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see this' using errcode = '42501'; end if;
  select * into v_c from horsegpt.text_counts();
  return jsonb_build_object('delivered', v_c.delivered, 'failed', v_c.failed, 'sending', v_c.sending, 'over_limit', coalesce(v_c.over_limit, false),
    'hours', horsegpt.setting_int('text_fail_window_hours'), 'limit_percent', horsegpt.setting_int('text_fail_alert_percent'),
    'ever', exists (select 1 from horsegpt_lockbox.text_outcomes),
    'reasons', coalesce((select jsonb_agg(jsonb_build_object('code', r.error_code, 'texts', r.n) order by r.n desc, r.error_code)
      from (select t.error_code, count(*) n from horsegpt_lockbox.text_outcomes t
             where t.outcome = 'failed' and t.updated_at > now() - make_interval(hours => horsegpt.setting_int('text_fail_window_hours'))
             group by t.error_code) r), '[]'::jsonb));
end $$;

revoke all on function horsegpt.text_counts(), horsegpt.svc_text_outcome(text, text, integer), horsegpt.admin_text_health() from public, anon, authenticated;
grant execute on function horsegpt.svc_text_outcome(text, text, integer) to service_role;
grant execute on function horsegpt.admin_text_health() to authenticated;
