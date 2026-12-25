-- What wins in each sport, for the best time or best score on a horse's or rider's page. Admin edits the lists.
-- The page took the highest score as the best in every sport, though the lowest wins in eventing, and one best time across all sports.
-- Starting lists: sports whose own rules say what wins, and where the winners in the results we hold agree (checked Dec 25 2026).
-- Lowest possible times: at or just under the official records in the PRORODEO Media Guide 2025 (steer wrestling 2.2, tie-down roping 5.7, steer
-- roping 7.7) and the fastest runs in the news (team roping 2.9, breakaway 1.29). The 53 barrel
-- lines we hold under 11 seconds are other games or slips.
-- Skipped source: its eventing tables mix finals, single phases and team scores, and in some old Games the highest score won.
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, max_length, nullable, label, category) values
  ('best_fastest_sports', to_jsonb('Barrel racing (from 11); Poles (from 12); Pole bending (from 12); Breakaway (from 1.2); Breakaway roping (from 1.2); Goat tying; Steer wrestling (from 2.2); Tie-down roping (from 5.7); Team roping (from 2.5); Steer roping (from 7.3); Flag race; Keyhole race; Figure 8; Texas barrels; Straight-away barrels'::text), false, false,
   'Sports where the fastest time is the best. Separate them with semicolons and write each one the way results show it. The number after a sport is the fastest time that can be right; lower it when a record falls. A sport on none of the three lists gets no best, and the page says so.',
   'text', 2000, true, 'Sports won by the fastest time', 'Results'),
  ('best_highest_sports', to_jsonb('Bareback riding (1 to 100); Saddle bronc riding (1 to 100); Bull riding (1 to 100); Steer riding (youth) (1 to 100); Cutting (60 to 80); Reined cow horse (60 to 80); Western dressage (1 to 100); Gaited breeds (TWH, Fox Trotter, Paso Fino) (0 to 10)'::text), false, false,
   'Sports where the highest score is the best. Separate them with semicolons. The numbers after a sport are the scores one ride under one judge can have, so a total of several rides or judges is never the best.',
   'text', 2000, true, 'Sports won by the highest score', 'Results'),
  ('best_lowest_sports', to_jsonb('Eventing (10 to 300)'::text), false, false,
   'Sports where the lowest score is the best, because the score counts penalties. Separate them with semicolons. The numbers after a sport are the scores that can be right.',
   'text', 2000, true, 'Sports won by the lowest score', 'Results'),
  ('best_skip_sources', to_jsonb('Wikipedia race/championship tables (CC BY-SA 4.0)'::text), false, false,
   'Sources a best is never taken from, because their lists mix different rules or phases. Separate them with semicolons and write each one the way the source is named on a result. Their results still show.',
   'text', 2000, true, 'Sources without a best', 'Results')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, label, help_text, risk_level)
select s.key, 'results-standings', s.category, s.value_kind, jsonb_build_object('max_length', s.max_length), s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('best_fastest_sports', 'best_highest_sports', 'best_lowest_sports', 'best_skip_sources')
on conflict (key) do nothing;
