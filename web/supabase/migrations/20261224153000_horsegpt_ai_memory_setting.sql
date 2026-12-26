-- Starts at 0: member notes stay off until the answer test has passed with a real AI.
-- How much of what a member asked the AI to keep in mind goes along with each question. An Admin setting, so nothing is fixed in code.
-- The notes themselves and their functions are live since the first chat build. Additive. Undo: supabase/undo/UNDO_20261224153000_horsegpt_ai_memory_setting.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('ai_memory_max_chars', '0'::jsonb, false, false, 'How many letters of a member''s own notes the AI reads with each question, newest first. At 0 the AI reads none and members see no notes part. Raise it only after the 100-question answer test has passed with notes on.', 'integer', 0, 50000, null, false, 'Member notes the AI reads', 'AI', 'letters')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'chat-ai', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'ai_memory_max_chars'
on conflict (key) do nothing;
