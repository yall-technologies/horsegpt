-- The check that stops an old copy from wiping out newer work reads its three numbers from Admin settings. Adds settings only.
-- Undo: supabase/undo/UNDO_20261223084000_horsegpt_stale_guard_settings.sql
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('stale_guard_days', '14'::jsonb, false, true, 'Work added to main within this many days is protected from being overwritten by an old copy.', 'integer', 1, 90, false, 'Days new work is protected', 'Code checks', 'days'),
  ('stale_guard_min_lines', '8'::jsonb, false, true, 'Removing fewer new lines than this in one file counts as a normal edit.', 'integer', 1, 200, false, 'Lines that count as an overwrite', 'Code checks', 'lines'),
  ('stale_guard_share_percent', '60'::jsonb, false, true, 'How much of a recent change must vanish from a file before the check stops it.', 'integer', 1, 100, false, 'Share that counts as an overwrite', 'Code checks', 'percent')
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-studio', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('stale_guard_days', 'stale_guard_min_lines', 'stale_guard_share_percent')
on conflict (key) do nothing;
