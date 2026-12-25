-- Undo 20261224151000: puts the old counter back, and takes out both limits and their settings. Undo the code with it.
CREATE OR REPLACE FUNCTION horsegpt_lockbox.rate_ok(p_bucket text, p_key text, p_max integer, p_window interval)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_hash text := encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex'); v_n int;
begin
  select count(*) into v_n from horsegpt_lockbox.rate_hits
   where bucket = p_bucket and key_hash = v_hash and hit_at > now() - p_window;
  insert into horsegpt_lockbox.rate_hits (bucket, key_hash) values (p_bucket, v_hash);
  return v_n < p_max;
end $function$;
drop function if exists horsegpt.ai_reader_use();
drop function if exists horsegpt.waitlist_try(text);
delete from horsegpt.setting_definitions where key in ('ai_reader_daily_limit', 'waitlist_daily_per_visitor');
delete from horsegpt.system_settings where key in ('ai_reader_daily_limit', 'waitlist_daily_per_visitor');
