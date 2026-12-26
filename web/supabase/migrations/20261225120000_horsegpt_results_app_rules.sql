-- Every number and list the Results and Standings app goes by, as Admin settings at their starting values, and its switches. Adds rows only.
-- Undo: supabase/undo/UNDO_20261225120000_horsegpt_results_app_rules.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('results_rows_shown', '100'::jsonb, false, false, 'How many results a horse''s or rider''s page shows before "Show all". The rest are one tap away.', 'integer', 20, 1000, null, false, 'Results shown at first', 'Results', 'results'),
  ('results_form_runs', '5'::jsonb, false, false, 'How many of the latest runs stand under Recent form on a horse''s or rider''s page.', 'integer', 1, 30, null, false, 'Runs in recent form', 'Results', 'runs'),
  ('results_season_month', '10'::jsonb, false, false, 'The month a rodeo season starts in the season recap. 10 is October, as WPRA and PRCA count it. Members can also pick the calendar year.', 'integer', 1, 12, null, false, 'Month the rodeo season starts', 'Results', 'month'),
  ('results_confirms_needed', '2'::jsonb, false, false, 'How many members have to say a result is right before it shows as confirmed by members.', 'integer', 1, 100, null, false, 'Members needed to confirm a result', 'Results', 'members'),
  ('result_votes_per_day', '50'::jsonb, false, false, 'How many results one member can mark right or wrong a day.', 'integer', 1, 1000, null, false, 'Right or wrong marks a day', 'Results', 'marks'),
  ('result_marks_per_day', '300'::jsonb, false, false, 'How many runs one member can add a horse, fee or note to a day.', 'integer', 1, 5000, null, false, 'Own notes on runs a day', 'Results', 'runs'),
  ('result_follows_max', '100'::jsonb, false, false, 'How many horses, riders, shows, arenas, producers, sires and boards one member can follow in the results.', 'integer', 1, 1000, null, false, 'Follows in results per member', 'Results', 'follows'),
  ('results_follow_batch', '50'::jsonb, false, false, 'How many followed horses, riders, shows, places, sires and boards the timed job looks at each time it runs. The ones looked at longest ago go first.', 'integer', 1, 1000, null, false, 'Follows checked each time', 'Results', 'follows'),
  ('results_stale_days', '14'::jsonb, false, false, 'A source with no new result for more than this many days shows as quiet, so members know we may be missing something.', 'integer', 1, 365, null, false, 'Days until a source shows as quiet', 'Results', 'days'),
  ('standings_finals_rank', '15'::jsonb, false, false, 'The last place that makes the finals on the PRCA and WPRA boards. Boards show how far each rider is from it. 15 is what both associations take to the NFR.', 'integer', 1, 100, null, false, 'Last place that makes the finals', 'Results', 'place'),
  ('standings_move_days', '7'::jsonb, false, false, 'How many days back the up and down arrows on a standings board look.', 'integer', 1, 90, null, false, 'Days for up and down arrows', 'Results', 'days'),
  ('results_past_shows', '5'::jsonb, false, false, 'How many past shows at the same arena, or by the same producer, a chance of a check looks at.', 'integer', 1, 20, null, false, 'Past shows in a chance', 'Results', 'shows'),
  ('results_chance_runs', '20'::jsonb, false, false, 'How many of a horse''s or rider''s latest timed runs a chance of a check is worked out from.', 'integer', 3, 200, null, false, 'Runs in a chance', 'Results', 'runs'),
  ('results_chance_least', '5'::jsonb, false, false, 'The fewest timed runs needed before a chance of a check shows. Under this the page says it doesn''t know enough.', 'integer', 1, 100, null, false, 'Fewest runs for a chance', 'Results', 'runs'),
  ('results_badges', to_jsonb('First win: wins 1; Ten wins: wins 10; Fifty wins: wins 50; First check: checks 1; Hundred runs: runs 100; Five hundred runs: runs 500; $1,000 won: money 1000; $10,000 won: money 10000; $100,000 won: money 100000'::text), false, false,
   'Badges on a horse''s or rider''s results page. Separate them with semicolons: the name, a colon, what is counted (wins, checks, runs or money) and how many. They count only results we hold.', 'text', null, null, 2000, true, 'Badges for results', 'Results', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'results-standings', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('results_rows_shown', 'results_form_runs', 'results_season_month', 'results_confirms_needed', 'result_votes_per_day', 'result_marks_per_day', 'result_follows_max', 'results_follow_batch', 'results_stale_days', 'standings_finals_rank', 'standings_move_days', 'results_past_shows', 'results_chance_runs', 'results_chance_least', 'results_badges')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('results_follow_alerts', false, false, 'Tells members about new results of what they follow. Off until the timed job runs on the live site. Following and "new since you looked" work without it.'),
  ('results_public_pages', false, false, 'Opens the published results pages of shows, horses and riders to people without an account, so a shared link works for anyone. Members'' own notes never show there.'),
  ('results_member_checks', true, false, 'Lets members mark a published result right or wrong. Off hides the buttons; the results stay.'),
  ('results_daily_question', true, false, 'The question of the day from real results, for fun and a streak. No prize.'),
  ('results_chances', true, false, 'Shows how often a horse''s or rider''s own times would have won a check at past shows. A look back, never a promise and never odds.')
on conflict (key) do nothing;
