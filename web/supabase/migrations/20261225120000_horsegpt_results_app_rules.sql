-- Every number the Results and Standings app goes by, as Admin settings at their starting values. Adds rows only.
-- Undo: supabase/undo/UNDO_20261225120000_horsegpt_results_app_rules.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('results_rows_shown', '100'::jsonb, false, false, 'How many results a horse''s or rider''s page shows before "Show all". The rest are one tap away.', 'integer', 20, 1000, null, false, 'Results shown at first', 'Results', 'results'),
  ('results_form_runs', '5'::jsonb, false, false, 'How many of the latest runs stand under Recent form on a horse''s or rider''s page.', 'integer', 1, 30, null, false, 'Runs in recent form', 'Results', 'runs')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'results-standings', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('results_rows_shown', 'results_form_runs')
on conflict (key) do nothing;
