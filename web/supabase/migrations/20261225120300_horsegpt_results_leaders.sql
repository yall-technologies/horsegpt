-- The leaders page of the results: its switch, which starts off until the lookup is on the results database, and two Admin settings. Adds rows only.
-- Undo: supabase/undo/UNDO_20261225120300_horsegpt_results_leaders.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('results_leaders_shown', '50'::jsonb, false, false, 'How many names the leaders page lists.', 'integer', 10, 200, null, false, 'Leaders listed', 'Results', 'names'),
  ('results_leaders_skip', to_jsonb('non member; nonmember; horse; h; rider; na; n/a; none; no name; unknown; not listed; tba; tbd; test; test zone; open; scratch; vacant; permit; buyback; buy back'::text), false, false,
   'Words that stand where a name should be in published results. The leaders page leaves them out, with or without a number behind them. Separate them with semicolons.', 'text', null, null, 2000, true, 'Not a name', 'Results', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'results-standings', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('results_leaders_shown', 'results_leaders_skip')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('results_leaders', false, false, 'The leaders page: riders, horses, owners, breeders, sires and dams with the most money, runs or class results in the barrel racing results we hold, and who runs most at an arena. Off until its lookup is on the results database.')
on conflict (key) do nothing;
