-- The AI readers outside chat (ad writer, Coggins reader, event flyer reader) and the public waitlist form get a daily limit.
-- They had none, so one person could run the AI or fill the waitlist without end. Both numbers are Admin settings.
-- The shared try counter also counts one caller at a time now, so tries sent at the same instant can't all get in.
-- Undo: web/supabase/undo/UNDO_20261224151000_horsegpt_ai_reader_limits.sql
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('ai_reader_daily_limit', '40'::jsonb, false, true, 'Times a day one member can use the ad writer, the Coggins reader and the flyer reader, all together.', 'integer', 1, 500, false, 'AI readers daily uses', 'AI', 'uses'),
  ('waitlist_daily_per_visitor', '5'::jsonb, false, true, 'Times a day one visitor can join the waitlist.', 'integer', 1, 100, false, 'Waitlist joins per visitor', 'Sign-in', 'joins')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'core', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('ai_reader_daily_limit', 'waitlist_daily_per_visitor')
on conflict (key) do nothing;

CREATE OR REPLACE FUNCTION horsegpt_lockbox.rate_ok(p_bucket text, p_key text, p_max integer, p_window interval)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_hash text := encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex'); v_n int;
begin
  -- One caller's tries are counted one at a time, so the limit holds when several arrive together.
  perform pg_advisory_xact_lock(hashtextextended(p_bucket || ':' || v_hash, 0));
  select count(*) into v_n from horsegpt_lockbox.rate_hits
   where bucket = p_bucket and key_hash = v_hash and hit_at > now() - p_window;
  insert into horsegpt_lockbox.rate_hits (bucket, key_hash) values (p_bucket, v_hash);
  return v_n < p_max;
end $function$;

create or replace function horsegpt.ai_reader_use()
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_max integer := horsegpt.setting_int('ai_reader_daily_limit');
begin
  if v_uid is null or not horsegpt.is_member() then return 'signed_out'; end if;
  if v_max is null then return 'busy'; end if;  -- a missing limit stops, never runs unlimited
  return case when horsegpt_lockbox.rate_ok('ai_reader', v_uid::text, v_max, interval '1 day') then 'ok' else 'day' end;
end $$;
revoke all on function horsegpt.ai_reader_use() from public, anon;
grant execute on function horsegpt.ai_reader_use() to authenticated;

create or replace function horsegpt.waitlist_try(p_visitor text)
returns boolean language sql volatile security definer set search_path = '' as $$
  select horsegpt_lockbox.rate_ok('waitlist', p_visitor, coalesce(horsegpt.setting_int('waitlist_daily_per_visitor'), 0), interval '1 day');
$$;
revoke all on function horsegpt.waitlist_try(text) from public, anon, authenticated;
grant execute on function horsegpt.waitlist_try(text) to service_role;
