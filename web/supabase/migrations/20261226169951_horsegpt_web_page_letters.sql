-- How much of each web page the chat's AI reads. Adds one Admin setting (starts at 2,500 letters; the app used 6,000). Changes no saved row.
-- The whole page text is still saved and learned from. Undo: supabase/undo/UNDO_20261226169951_horsegpt_web_page_letters.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('web_page_letters', '2500'::jsonb, false, false, 'How many letters of each web page the AI reads: the start, and the part that holds the most of the searched words. Lower answers faster, higher reads more.', 'integer', 500, 6000, null, false, 'Read from each web page', 'Web search', 'letters')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'chat-ai', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'web_page_letters'
on conflict (key) do nothing;
