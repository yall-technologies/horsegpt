-- Quiet hours for texts to a page's followers now stop the send. Before, the hours were worked out and the answer was thrown away.
-- A text can be written at any hour. It can't be queued or sent in quiet hours, or past the day's limit. Email and in-app messages have no
-- quiet hours. Whatever sends the texts one by one must also ask sms_quiet_now with each person's own time zone; nothing sends them today.
-- The hours and the time zone become Admin settings with the values already in use. Changes no member data.
-- Undo: web/supabase/undo/UNDO_20261224161000_horsegpt_text_quiet_hours.sql
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('sms_quiet_start_hour', '21'::jsonb, false, false, 'No texts to followers from this hour on, on a 24-hour clock.', 'integer', 0, 23, false, 'Text quiet hours start', 'Texts', 'hour'),
  ('sms_quiet_end_hour', '8'::jsonb, false, false, 'Texts to followers may go out again from this hour, on a 24-hour clock.', 'integer', 0, 23, false, 'Text quiet hours end', 'Texts', 'hour'),
  ('default_sms_timezone', '"America/Denver"'::jsonb, false, false, 'Time zone used for quiet hours when a person''s own isn''t known.', 'timezone', null, null, false, 'Time zone for quiet hours', 'Texts', null)
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'crm', s.category, case s.value_kind when 'timezone' then 'text' else s.value_kind end, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'high'
  from horsegpt.system_settings s where s.key in ('sms_quiet_start_hour', 'sms_quiet_end_hour', 'default_sms_timezone')
on conflict (key) do nothing;

create or replace function horsegpt.sms_quiet_now(p_recipient_tz text default null)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := coalesce(nullif(btrim(p_recipient_tz), ''), horsegpt.setting('default_sms_timezone') #>> '{}', 'America/Denver');
  v_start integer := horsegpt.setting_int('sms_quiet_start_hour', 21);
  v_end integer := horsegpt.setting_int('sms_quiet_end_hour', 8);
  v_hour integer;
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = v_tz) then v_tz := 'America/Denver'; end if;
  v_hour := extract(hour from (now() at time zone v_tz))::integer;
  if v_start > v_end then return v_hour >= v_start or v_hour < v_end; end if;
  return v_hour >= v_start and v_hour < v_end;
end $$;
revoke all on function horsegpt.sms_quiet_now(text) from public, anon;
grant execute on function horsegpt.sms_quiet_now(text) to authenticated, service_role;

create or replace function horsegpt.lane1_broadcast_open_in_tz(p_business uuid, p_recipient_tz text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_cap integer := horsegpt.setting_int('crm_broadcast_daily_cap', horsegpt.setting_int('follow_daily_limit', 200));
begin
  if horsegpt.sms_quiet_now(p_recipient_tz) then return false; end if;
  return (select count(*) from horsegpt.crm_broadcasts b
           where b.business_id = p_business and b.created_at >= now() - interval '1 day') < v_cap;
end $$;

create or replace function horsegpt.crm_broadcast_text_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if horsegpt.sms_quiet_now() then
    raise exception 'HG_QUIET_HOURS: texts to followers wait until quiet hours end' using errcode = '55000';
  end if;
  if tg_op = 'INSERT' and not horsegpt.lane1_broadcast_open(new.business_id) then
    raise exception 'HG_DAILY_LIMIT: this page has reached its messages for the day' using errcode = '54000';
  end if;
  return new;
end $$;
revoke all on function horsegpt.crm_broadcast_text_guard() from public, anon, authenticated;
create trigger crm_broadcast_text_guard_insert before insert on horsegpt.crm_broadcasts
  for each row when (new.channel = 'sms' and new.status in ('queued', 'sent')) execute function horsegpt.crm_broadcast_text_guard();
create trigger crm_broadcast_text_guard_update before update of status, channel on horsegpt.crm_broadcasts
  for each row when (new.channel = 'sms' and new.status in ('queued', 'sent') and (new.status, new.channel) is distinct from (old.status, old.channel))
  execute function horsegpt.crm_broadcast_text_guard();
