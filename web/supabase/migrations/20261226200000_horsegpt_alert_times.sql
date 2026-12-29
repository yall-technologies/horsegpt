-- When a member can be reached: quiet hours and the morning summary, one row per member who chose for themselves, and the Admin settings
-- behind them. Also the usual gap until the next dental, Coggins, deworming and vaccine date, which was fixed in code. Additive.
-- Undo: supabase/undo/UNDO_20261226200000_horsegpt_alert_times.sql
-- Is Today on? Admin's app_today_reminders switch. Only a row that says off turns it off, the same rule the screens go by.
create or replace function horsegpt.today_on()
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from horsegpt.feature_flags f where f.key = 'app_today_reminders' and not f.enabled);
$$;
revoke all on function horsegpt.today_on() from public, anon, authenticated;
grant execute on function horsegpt.today_on() to authenticated, service_role;

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('daysheet_all_day_alert_hour', '8'::jsonb, false, true, 'An alert for something with no time rings at this hour of the member''s day. 8 is 8 in the morning.', 'integer', 0, 23, null, false, 'Hour for all-day alerts', 'DaySheet', 'hour'),
  ('daysheet_default_alert_min', '60'::jsonb, false, true, 'A new date with a time gets one alert this long before, unless the member picks another. The AI and quick log use it too. 0 is at the time.', 'integer', 0, 10080, null, false, 'Usual alert, with a time', 'DaySheet', 'minutes'),
  ('daysheet_default_alert_day_min', '0'::jsonb, false, true, 'A new date with no time gets one alert this long before the all-day hour, unless the member picks another. 0 is that morning.', 'integer', 0, 43200, null, false, 'Usual alert, all day', 'DaySheet', 'minutes'),
  ('daysheet_alerts_max', '5'::jsonb, false, true, 'The most alerts one member can set on one date.', 'integer', 1, 20, null, false, 'Alerts per date', 'DaySheet', 'alerts'),
  ('daysheet_repeat_alert_min', '120'::jsonb, false, true, 'Keep reminding me until it is done: how long to wait before the next alert.', 'integer', 15, 1440, null, false, 'Wait before reminding again', 'DaySheet', 'minutes'),
  ('daysheet_repeat_alert_times', '3'::jsonb, false, true, 'Keep reminding me until it is done: stop after this many alerts for one date.', 'integer', 1, 20, null, false, 'Most alerts for one date', 'DaySheet', 'alerts'),
  ('daysheet_snooze_minutes', '"15, 60, 180"'::jsonb, false, true, 'Snooze choices on an alert, in minutes, with commas. Tomorrow and next week are always offered.', 'text', null, null, 60, false, 'Snooze choices, minutes', 'DaySheet', null),
  ('daysheet_snooze_days', '"1, 3, 7, 14, 30"'::jsonb, false, true, 'Move a due date later: the choices, in days, with commas.', 'text', null, null, 60, false, 'Move later choices, days', 'DaySheet', null),
  ('daysheet_quiet_start_on', '"off"'::jsonb, false, true, 'on: members who haven''t chosen get quiet hours. off: alerts ring at any hour until a member turns quiet hours on.', 'text', null, null, 3, false, 'Quiet hours start on', 'DaySheet', null),
  ('daysheet_quiet_from_hour', '21'::jsonb, false, true, 'Quiet hours begin at this hour unless the member picks another. 21 is 9 at night.', 'integer', 0, 23, null, false, 'Quiet hours begin', 'DaySheet', 'hour'),
  ('daysheet_quiet_to_hour', '6'::jsonb, false, true, 'Quiet hours end at this hour unless the member picks another.', 'integer', 0, 23, null, false, 'Quiet hours end', 'DaySheet', 'hour'),
  ('daysheet_morning_start_on', '"on"'::jsonb, false, true, 'on: members who haven''t chosen get the morning summary in the app, only on days with something due. off: only members who turn it on.', 'text', null, null, 3, false, 'Morning summary starts on', 'DaySheet', null),
  ('daysheet_morning_hour', '6'::jsonb, false, true, 'The morning summary comes at this hour unless the member picks another.', 'integer', 0, 23, null, false, 'Morning summary hour', 'DaySheet', 'hour'),
  ('daysheet_dental_months', '12'::jsonb, false, true, 'Months after a dental visit when the next is due.', 'integer', 1, 36, null, false, 'Dental due months', 'DaySheet', 'months'),
  ('daysheet_coggins_months', '12'::jsonb, false, true, 'Months after a Coggins test when the next is due.', 'integer', 1, 24, null, false, 'Coggins due months', 'DaySheet', 'months'),
  ('daysheet_deworm_months', '6'::jsonb, false, true, 'Months after deworming or a fecal egg count when the next is due.', 'integer', 1, 24, null, false, 'Deworming due months', 'DaySheet', 'months'),
  ('daysheet_vaccine_months', '12'::jsonb, false, true, 'Months after a vaccine when the next is due.', 'integer', 1, 36, null, false, 'Vaccine due months', 'DaySheet', 'months')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'today-reminders', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else jsonb_build_object('max_length', s.max_length) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('daysheet_all_day_alert_hour', 'daysheet_default_alert_min', 'daysheet_default_alert_day_min', 'daysheet_alerts_max',
    'daysheet_repeat_alert_min', 'daysheet_repeat_alert_times', 'daysheet_snooze_minutes', 'daysheet_snooze_days', 'daysheet_quiet_start_on', 'daysheet_quiet_from_hour',
    'daysheet_quiet_to_hour', 'daysheet_morning_start_on', 'daysheet_morning_hour', 'daysheet_dental_months', 'daysheet_coggins_months', 'daysheet_deworm_months', 'daysheet_vaccine_months')
on conflict (key) do nothing;

create table horsegpt.member_alert_times (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  quiet_on boolean not null,
  quiet_from time not null,
  quiet_to time not null,
  morning_on boolean not null,
  morning_at time not null,
  morning_email boolean not null default false,
  tz text not null check (char_length(tz) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (quiet_from <> quiet_to)
);
comment on table horsegpt.member_alert_times is 'Quiet hours and the morning summary a member chose. No row: the Admin settings apply.';
alter table horsegpt.member_alert_times enable row level security;
alter table horsegpt.member_alert_times force row level security;
create policy member_alert_times_select on horsegpt.member_alert_times for select to authenticated using (user_id = (select auth.uid()));
create policy member_alert_times_insert on horsegpt.member_alert_times for insert to authenticated with check (user_id = (select auth.uid()) and horsegpt.is_member());
create policy member_alert_times_update on horsegpt.member_alert_times for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on horsegpt.member_alert_times from public, anon, authenticated;
grant select, insert, update on horsegpt.member_alert_times to authenticated;
grant all on horsegpt.member_alert_times to service_role;
create trigger member_alert_times_touch before update on horsegpt.member_alert_times for each row execute function horsegpt.touch_updated_at();
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('member_alert_times', 'id', '{id}', 'document_artifact', 'alert_times', null, null, 'user_id', 'belongs_to', true, true, 'A member''s quiet hours and morning summary, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger member_alert_times_node after delete on horsegpt.member_alert_times for each row execute function core.sync_node_trigger();

create or replace function horsegpt._setting_on(p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select value #>> '{}' from horsegpt.system_settings where key = p_key), 'off') = 'on';
$$;

-- A time zone this database knows, or null.
create or replace function horsegpt._known_tz(p_tz text)
returns text language plpgsql stable set search_path = '' as $$
begin
  if p_tz is null then return null; end if;
  perform now() at time zone p_tz;
  return p_tz;
exception when others then return null;
end $$;

-- What applies to this member now: their own choice, or the Admin settings. The time zone falls back to the one on their newest date.
create or replace function horsegpt._alert_times(p_user uuid)
returns table (quiet_on boolean, quiet_from time, quiet_to time, morning_on boolean, morning_at time, morning_email boolean, tz text)
language sql stable security definer set search_path = '' as $$
  select coalesce(m.quiet_on, horsegpt._setting_on('daysheet_quiet_start_on')),
         coalesce(m.quiet_from, make_time(horsegpt.setting_int('daysheet_quiet_from_hour', 21), 0, 0)),
         coalesce(m.quiet_to, make_time(horsegpt.setting_int('daysheet_quiet_to_hour', 6), 0, 0)),
         coalesce(m.morning_on, horsegpt._setting_on('daysheet_morning_start_on')),
         coalesce(m.morning_at, make_time(horsegpt.setting_int('daysheet_morning_hour', 6), 0, 0)),
         coalesce(m.morning_email, false),
         coalesce(horsegpt._known_tz(m.tz),
                  horsegpt._known_tz((select e.tz from horsegpt.calendar_events e where e.created_by = p_user order by e.created_at desc limit 1)), 'America/Chicago')
  from (select 1) one left join horsegpt.member_alert_times m on m.user_id = p_user;
$$;

-- The member's own settings screen reads the same answer.
create or replace function horsegpt.my_alert_times()
returns table (quiet_on boolean, quiet_from time, quiet_to time, morning_on boolean, morning_at time, morning_email boolean, tz text)
language sql stable security definer set search_path = '' as $$
  select t.* from horsegpt._alert_times((select auth.uid())) t where horsegpt.is_member() and horsegpt.today_on();
$$;

-- When this member's quiet hours end, if p_at falls inside them. Null: not quiet. Works across midnight.
create or replace function horsegpt._quiet_until(p_user uuid, p_at timestamptz)
returns timestamptz language plpgsql stable security definer set search_path = '' as $$
declare t record; v_loc timestamp; v_time time; v_day date;
begin
  select * into t from horsegpt._alert_times(p_user);
  if not t.quiet_on or t.quiet_from = t.quiet_to then return null; end if;
  v_loc := p_at at time zone t.tz; v_time := v_loc::time; v_day := v_loc::date;
  if t.quiet_from < t.quiet_to then
    if v_time < t.quiet_from or v_time >= t.quiet_to then return null; end if;
  elsif v_time >= t.quiet_from then v_day := v_day + 1;
  elsif v_time >= t.quiet_to then return null;
  end if;
  return (v_day + t.quiet_to) at time zone t.tz;
end $$;

revoke all on function horsegpt._setting_on(text), horsegpt._known_tz(text), horsegpt._alert_times(uuid), horsegpt._quiet_until(uuid, timestamptz), horsegpt.my_alert_times() from public, anon, authenticated;
grant execute on function horsegpt.my_alert_times() to authenticated;
