-- The pedigree screen's numbers, set in Admin. Settings only: no table or rule changes.
-- Undo: web/supabase/undo/UNDO_20261225115000_horsegpt_horse_pedigree_settings.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('horse_pedigree_most', '5'::jsonb, false, true, 'The most generations a member can open on a horse''s pedigree screen.', 'integer', 3, 7, null, false, 'Most pedigree generations', 'Horses', 'generations'),
  ('horse_pedigree_first', '4'::jsonb, false, true, 'How many generations the pedigree screen shows before a member picks.', 'integer', 3, 7, null, false, 'Pedigree generations shown first', 'Horses', 'generations'),
  ('horse_siblings_shown', '24'::jsonb, false, true, 'How many brothers and sisters show on the pedigree screen before a link to the rest.', 'integer', 1, 200, null, false, 'Brothers and sisters shown', 'Horses', 'horses'),
  ('horse_compare_max', '3'::jsonb, false, true, 'How many horses can be put side by side.', 'integer', 2, 6, null, false, 'Horses compared at once', 'Horses', 'horses')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'my-horses', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s
 where s.key in ('horse_pedigree_most', 'horse_pedigree_first', 'horse_siblings_shown', 'horse_compare_max')
on conflict (key) do nothing;
