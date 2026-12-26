-- How long the chat waits for an AI's first word becomes an Admin setting. It was 12 seconds, fixed in the code. An AI on our
-- own machine reads long instructions slower than a data center, so the first question after a restart needs more.
-- One new setting, no saved row changes. Runs before the app code that reads it.
-- Undo: supabase/undo/UNDO_20261225139950_horsegpt_chat_first_word_seconds.sql
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('chat_first_word_seconds', '30'::jsonb, false, false, 'How long the chat waits for an AI to start answering before it tries the next one.', 'integer', 5, 60, null, false, 'Wait for the first word', 'AI chat', 'seconds')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'chat-ai', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'chat_first_word_seconds'
on conflict (key) do nothing;
