-- HorsePages settings already exist from 20261226155000. That file keeps the address rules: accents come off,
-- nobody under 18 picks an address, the day's limit counts the person picking, a private horse stays hidden,
-- and a short address opens by its kind and words. This file only repeats the two limits, and leaves those rules alone.
-- Undo: web/supabase/undo/UNDO_20261226180600_horsegpt_page_addresses.sql

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('page_addresses_per_day', '10'::jsonb, false, false, 'How many new short addresses one member can pick for their pages in a day.', 'integer', 1, 200, false, 'New page addresses a day', 'Directory', 'addresses'),
  ('page_addresses_kept', '10'::jsonb, false, false, 'How many short addresses, old ones that still work included, one page can hold.', 'integer', 1, 100, false, 'Addresses one page can hold', 'Directory', 'addresses')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'horsepages', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('page_addresses_per_day', 'page_addresses_kept')
on conflict (key) do nothing;
