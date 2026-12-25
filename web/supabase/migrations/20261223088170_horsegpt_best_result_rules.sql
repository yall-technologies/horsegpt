-- What wins in each sport, for the best time or best score on a horse's or rider's page. Admin edits the three lists.
-- The page took the highest score as the best in every sport, though the lowest wins in eventing, and one best time across all sports.
-- Starting lists: sports whose own rules say what wins, and where the winners in the results we hold agree (checked Dec 25 2026).
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, max_length, nullable, label, category) values
  ('best_fastest_sports', to_jsonb('Barrel racing; Poles; Pole bending; Breakaway; Breakaway roping; Goat tying; Steer wrestling; Tie-down roping; Team roping; Steer roping; Flag race; Keyhole race; Figure 8; Texas barrels; Straight-away barrels'::text), false, false,
   'Sports where the fastest time is the best. Separate them with semicolons and write each one the way results show it. A sport on none of the three lists gets no best, and the page says so.',
   'text', 2000, true, 'Sports won by the fastest time', 'Results'),
  ('best_highest_sports', to_jsonb('Bareback riding (1 to 100); Saddle bronc riding (1 to 100); Bull riding (1 to 100); Steer riding (youth) (1 to 100); Cutting (60 to 80); Reined cow horse (60 to 80); Western dressage (1 to 100); Gaited breeds (TWH, Fox Trotter, Paso Fino) (0 to 10)'::text), false, false,
   'Sports where the highest score is the best. Separate them with semicolons. The numbers after a sport are the scores one ride under one judge can have, so a total of several rides or judges is never the best.',
   'text', 2000, true, 'Sports won by the highest score', 'Results'),
  ('best_lowest_sports', to_jsonb('Eventing (10 to 300)'::text), false, false,
   'Sports where the lowest score is the best, because the score counts penalties. Separate them with semicolons. The numbers after a sport are the scores that can be right.',
   'text', 2000, true, 'Sports won by the lowest score', 'Results')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, label, help_text, risk_level)
select s.key, 'results-standings', s.category, s.value_kind, jsonb_build_object('max_length', s.max_length), s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('best_fastest_sports', 'best_highest_sports', 'best_lowest_sports')
on conflict (key) do nothing;
