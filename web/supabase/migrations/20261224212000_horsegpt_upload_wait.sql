-- A big upload that lost its signal keeps trying by itself for this long before it stops and says so.
-- Adds one setting and one read-only function. Changes no saved row.
-- Undo: supabase/undo/UNDO_20261224212000_horsegpt_upload_wait.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('upload_wait_minutes', '10'::jsonb, false, false, 'How long a big video or file keeps trying by itself when the signal is gone. After that the member taps once and it carries on from where it stopped.', 'integer', 1, 120, null, false, 'Uploads wait for a lost signal', 'Uploads', 'minutes')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'uploads-documents', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'upload_wait_minutes'
on conflict (key) do nothing;

-- The upload screens of a signed-in member ask this once per big file.
create or replace function horsegpt.upload_wait_minutes() returns integer language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  return coalesce(horsegpt.setting_int('upload_wait_minutes'), 10);
end $$;
revoke all on function horsegpt.upload_wait_minutes() from public, anon;
grant execute on function horsegpt.upload_wait_minutes() to authenticated;
