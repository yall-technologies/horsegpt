-- Undo 20261224161000: takes the stop off, puts the old function back and removes the three settings (the old code then uses the same numbers).
drop trigger if exists crm_broadcast_text_guard_insert on horsegpt.crm_broadcasts;
drop trigger if exists crm_broadcast_text_guard_update on horsegpt.crm_broadcasts;
drop function if exists horsegpt.crm_broadcast_text_guard();
create or replace function horsegpt.lane1_broadcast_open_in_tz(p_business uuid, p_recipient_tz text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_tz text := coalesce(nullif(btrim(p_recipient_tz), ''), 'America/Denver');
  v_hour integer; v_start integer; v_end integer; v_cap integer; v_sent integer;
begin
  begin
    v_hour := extract(hour from (now() at time zone v_tz))::integer;
  exception when invalid_parameter_value then
    v_hour := extract(hour from (now() at time zone 'America/Denver'))::integer;
  end;
  v_start := horsegpt.setting_int('sms_quiet_start_hour', 21);
  v_end := horsegpt.setting_int('sms_quiet_end_hour', 8);
  v_cap := horsegpt.setting_int('crm_broadcast_daily_cap', horsegpt.setting_int('follow_daily_limit', 200));
  if v_start > v_end then
    if v_hour >= v_start or v_hour < v_end then return false; end if;
  elsif v_hour >= v_start and v_hour < v_end then
    return false;
  end if;
  select count(*) into v_sent from horsegpt.crm_broadcasts b
   where b.business_id = p_business and b.created_at >= now() - interval '1 day';
  return v_sent < v_cap;
end $$;
drop function if exists horsegpt.sms_quiet_now(text);
delete from horsegpt.setting_definitions where key in ('sms_quiet_start_hour', 'sms_quiet_end_hour', 'default_sms_timezone');
delete from horsegpt.system_settings where key in ('sms_quiet_start_hour', 'sms_quiet_end_hour', 'default_sms_timezone');
