-- Partner address burst limit (SAAS-184): each key gets a sliding one-minute limit beside its daily cap, and every
-- refusal says how many seconds to wait. One function checks and counts both under a lock on the key, so calls that
-- arrive together can't slip past either limit.
-- Undo: supabase/undo/UNDO_20261224200000_horsegpt_partner_burst_limit.sql

alter table horsegpt.public_api_keys
  add column if not exists recent_calls timestamptz[] not null default '{}';

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('partner_per_minute_limit', '10'::jsonb, false, true,
   'Calls one partner key can make in any 60 seconds. The next call is refused and told how long to wait.',
   'integer', 1, 1000, false, 'Partner calls a minute (each key)', 'AI chat', 'a minute')
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'open-ag', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'partner_per_minute_limit'
on conflict (key) do nothing;

-- Takes one call from a key. outcome: ok, invalid, unset (a limit is missing, so nothing is let through), minute or day.
-- retry_after is in seconds. A refused call is not counted.
create or replace function horsegpt.api_key_take(p_key_hash text, p_route text)
returns table (outcome text, retry_after integer, meter_id uuid, owner_user_id uuid)
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_key horsegpt.public_api_keys%rowtype;
  v_now timestamptz;
  v_day timestamptz;
  v_recent timestamptz[];
  v_used integer;
  v_meter uuid;
  v_per_min integer := horsegpt.setting_int('partner_per_minute_limit');
  v_per_day integer := (select s.value_int from horsegpt.ai_runtime_settings s where s.key = 'public_api_daily_cap');
begin
  select * into v_key from horsegpt.public_api_keys k where k.key_hash = p_key_hash and k.enabled for update;
  if v_key.id is null then return query select 'invalid', null::integer, null::uuid, null::uuid; return; end if;
  if coalesce(v_per_min, 0) < 1 or coalesce(v_per_day, 0) < 1 then
    return query select 'unset', null::integer, null::uuid, null::uuid; return;
  end if;

  v_now := clock_timestamp(); -- after the wait for the lock, not when the call began
  select coalesce(array_agg(t order by t), '{}') into v_recent
    from unnest(v_key.recent_calls) t where t > v_now - interval '1 minute';
  if cardinality(v_recent) >= v_per_min then
    return query select 'minute',
      greatest(1, ceil(extract(epoch from v_recent[cardinality(v_recent) - v_per_min + 1] + interval '1 minute' - v_now)))::integer,
      null::uuid, null::uuid;
    return;
  end if;

  v_day := date_trunc('day', v_now, 'UTC');
  select count(*) into v_used from horsegpt.public_api_meter m where m.key_id = v_key.id and m.created_at >= v_day;
  if v_used >= v_per_day then
    return query select 'day', greatest(1, ceil(extract(epoch from v_day + interval '1 day' - v_now)))::integer, null::uuid, null::uuid;
    return;
  end if;

  insert into horsegpt.public_api_meter (key_id, owner_user_id, route, created_at)
  values (v_key.id, v_key.owner_user_id, p_route, v_now) returning id into v_meter;
  update horsegpt.public_api_keys k set recent_calls = v_recent || v_now, daily_used = v_used + 1 where k.id = v_key.id;
  return query select 'ok', null::integer, v_meter, v_key.owner_user_id;
end $$;

-- A call that got no answer gives its place in the day back. It still counts toward the minute.
create or replace function horsegpt.api_key_give_back(p_meter uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_key uuid;
begin
  delete from horsegpt.public_api_meter m where m.id = p_meter returning m.key_id into v_key;
  update horsegpt.public_api_keys k set daily_used = greatest(0, k.daily_used - 1) where k.id = v_key;
end $$;

revoke all on function horsegpt.api_key_take(text, text), horsegpt.api_key_give_back(uuid) from public, anon, authenticated;
grant execute on function horsegpt.api_key_take(text, text), horsegpt.api_key_give_back(uuid) to service_role;
