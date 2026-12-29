-- Race picks: every number and switch the app goes by becomes an Admin setting. Points start at the numbers that were fixed in the code. Changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261226156000_horsegpt_race_rules.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('race_points_win', '5'::jsonb, false, false, 'Points for a win pick that finishes first. Races already on the list keep the points they started with.', 'integer', 0, 1000, null, false, 'Points for a winner', 'Race picks', 'points'),
  ('race_points_place', '3'::jsonb, false, false, 'Points for a place pick that finishes first or second.', 'integer', 0, 1000, null, false, 'Points for a place pick', 'Race picks', 'points'),
  ('race_points_show', '2'::jsonb, false, false, 'Points for a show pick that finishes in the top three.', 'integer', 0, 1000, null, false, 'Points for a show pick', 'Race picks', 'points'),
  ('race_points_exacta', '10'::jsonb, false, false, 'Points for naming first and second in order.', 'integer', 0, 1000, null, false, 'Points for first and second in order', 'Race picks', 'points'),
  ('race_points_longshot', '5'::jsonb, false, false, 'Extra points for a winner few members picked. It goes by picks, never by betting odds.', 'integer', 0, 1000, null, false, 'Extra points for a surprise winner', 'Race picks', 'points'),
  ('race_longshot_share', '10'::jsonb, false, false, 'A winner counts as a surprise when at most this percent of members picked it.', 'integer', 1, 50, null, false, 'Surprise winner, percent of picks', 'Race picks', 'percent'),
  ('race_longshot_least', '5'::jsonb, false, false, 'How many win picks a race needs before anyone can get the surprise points.', 'integer', 2, 1000, null, false, 'Surprise winner, picks needed', 'Race picks', 'picks'),
  ('race_best_times', '2'::jsonb, false, false, 'What a member''s best pick of the day is multiplied by.', 'integer', 1, 5, null, false, 'Best pick of the day, times', 'Race picks', 'times'),
  ('race_lock_minutes', '0'::jsonb, false, false, 'How many minutes before post time picks close.', 'integer', 0, 60, null, false, 'Picks close before post time', 'Race picks', 'minutes'),
  ('race_picks_hidden', 'true'::jsonb, false, false, 'On: nobody sees other members'' picks until the race closes, so nobody copies. Off: picks show right away.', 'boolean', null, null, null, false, 'Hide picks until the race closes', 'Race picks', null),
  ('race_confirms_needed', '1'::jsonb, false, false, 'When a member types a race''s results, their own points on it wait until this many other members say the results are right.', 'integer', 0, 20, null, false, 'Members to confirm typed results', 'Race picks', 'members'),
  ('race_cards_per_day', '100'::jsonb, false, false, 'How many races one member can add in 24 hours.', 'integer', 1, 1000, null, false, 'Races added a day', 'Race picks', 'races'),
  ('race_board_shown', '100'::jsonb, false, false, 'How many members a leaderboard shows.', 'integer', 10, 500, null, false, 'Members on a leaderboard', 'Race picks', 'members'),
  ('race_legend_days', '90'::jsonb, false, false, 'The track''s local legend is whoever picked the most winners there in this many days.', 'integer', 7, 365, null, false, 'Local legend, days', 'Race picks', 'days'),
  ('race_experts_days', '365'::jsonb, false, false, 'How far back the best pickers list looks.', 'integer', 7, 3650, null, false, 'Best pickers, days', 'Race picks', 'days'),
  ('race_experts_least', '5'::jsonb, false, false, 'How many scored win picks a member needs to be on the best pickers list.', 'integer', 1, 1000, null, false, 'Best pickers, picks needed', 'Race picks', 'picks'),
  ('race_saver_days', '7'::jsonb, false, false, 'Every this many days in a row earns one saved day, which keeps a streak through a day without a pick.', 'integer', 2, 365, null, false, 'Days in a row for a saved day', 'Race picks', 'days'),
  ('race_savers_max', '2'::jsonb, false, false, 'How many saved days a member can hold at once.', 'integer', 0, 10, null, false, 'Saved days held', 'Race picks', 'days'),
  ('race_levels', '"Rookie: 0; Regular: 25; Railbird: 100; Clocker: 300; Handicapper: 750; Horseman: 1500; Legend: 5000"'::jsonb, false, false, 'Level names and the points each one starts at, like Rookie: 0; Regular: 25.', 'text', null, null, 1000, false, 'Levels', 'Race picks', null),
  ('race_badges', '"First pick: picks 1; First winner: winners 1; Ten winners: winners 10; Fifty winners: winners 50; First and second in order: exactas 1; Surprise winner: surprises 1; Three winners in a row: streak 3; Five winners in a row: streak 5; Ten winners in a row: streak 10; A week of picks: days 7; A month of picks: days 30"'::jsonb, false, false, 'Badges and what earns each one: picks, winners, exactas, surprises, streak (winners in a row) or days (days in a row).', 'text', null, null, 2000, false, 'Badges', 'Race picks', null),
  ('race_soon_minutes', '15'::jsonb, false, false, 'How long before post time members are told that their race is close.', 'integer', 1, 120, null, false, 'Tell members before post time', 'Race picks', 'minutes'),
  ('race_tell_batch', '200'::jsonb, false, false, 'How many races one run of the timed job tells members about.', 'integer', 1, 5000, null, false, 'Races told about in one run', 'Race picks', 'races'),
  ('race_blocked_sites', '""'::jsonb, false, false, 'More betting sites no link or note may name, with a comma between them. The built-in list always stays.', 'text', null, null, 2000, false, 'More blocked betting sites', 'Race picks', null),
  ('race_show_lock_hour', '6'::jsonb, false, false, 'When a show gives no start time for a class, picks close at this hour on the first day of the show, in the show''s own time.', 'integer', 0, 23, null, false, 'Class with no start time, picks close at', 'Race picks', 'hour'),
  ('race_show_days', '45'::jsonb, false, false, 'How many days ahead members can open picks on a class at a show.', 'integer', 1, 365, null, false, 'Classes to pick, days ahead', 'Race picks', 'days'),
  ('race_survive_place', '3'::jsonb, false, false, 'Last one standing: a member''s best pick of the day must finish this high or better to stay safe.', 'integer', 1, 10, null, false, 'Last one standing, safe finish', 'Race picks', 'place'),
  ('race_leagues_max', '10'::jsonb, false, false, 'How many leagues, fan clubs and watch parties one member can run at once.', 'integer', 1, 200, null, false, 'Leagues one member can run', 'Race picks', 'leagues'),
  ('fantasy_first_points', '10'::jsonb, false, false, 'Fan stable points for a first place. Second gets one less, and so on. Any lower official place gets one.', 'integer', 1, 100, null, false, 'Fan stable points for first', 'Race picks', 'points'),
  ('judge_points_max', '5'::jsonb, false, false, 'Points for scoring a run exactly as the judges did.', 'integer', 0, 100, null, false, 'Judge along, points for an exact score', 'Race picks', 'points'),
  ('judge_points_step', '0.5'::jsonb, false, false, 'Each this much away from the judges'' score takes one point off.', 'number', 0.1, 100, null, false, 'Judge along, points lost per', 'Race picks', 'score')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'racing-fan', s.category, s.value_kind,
       case when s.value_kind in ('integer', 'number') then jsonb_build_object('min', s.min_value, 'max', s.max_value)
            when s.value_kind = 'text' then jsonb_build_object('maxLength', s.max_length) else '{}'::jsonb end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.category = 'Race picks'
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('race_best_pick', true, false, 'Lets a member mark one pick as their best of the day for more points.'),
  ('race_shows', true, false, 'Lets members open picks on a class at a show on HorseGPT: barrels, cutting, reining, rodeo, jumping. The show''s own results score them.'),
  ('race_leagues', true, false, 'Leagues with friends: season points, last one standing and head to head. Points only: no money and no prize.'),
  ('race_clubs', true, false, 'Fan clubs for a horse or rider, and watch parties for a race day.'),
  ('race_votes', true, false, 'Members vote for the race of the day.'),
  ('race_notices', true, false, 'In-app notices about a member''s own picks: scored, scratched, and a followed horse entered. No text and no email.'),
  ('race_soon_notices', false, false, 'Tells members shortly before post time. Off until the timed job runs on the live site.'),
  ('race_morning_line', false, false, 'Shows the program''s morning line beside a horse. Off: members see what share of members picked it instead. Never a price and never a bet.')
on conflict (key) do nothing;

-- Is Race picks on? Admin's app_racing_fan switch. Only a row that says off turns it off, the same rule the screens go by.
-- Every function here that reads past the row rules asks this itself; 20261226156060 puts it on the tables and on the older fan games.
create or replace function horsegpt.race_on()
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from horsegpt.feature_flags f where f.key = 'app_racing_fan' and not f.enabled);
$$;
revoke all on function horsegpt.race_on() from public, anon, authenticated;
grant execute on function horsegpt.race_on() to authenticated, service_role;

-- What a first place is worth. fantasy_points runs with the member's own rights, as it always has, and asks here for the setting.
create or replace function horsegpt.fantasy_first()
returns integer language sql stable security definer set search_path = '' as $$
  select horsegpt.setting_int('fantasy_first_points', 10);
$$;
revoke all on function horsegpt.fantasy_first() from public, anon, authenticated;
grant execute on function horsegpt.fantasy_first() to authenticated, service_role;
create or replace function horsegpt.fantasy_points(p_place integer, p_no_time text)
returns integer language sql stable set search_path = '' as $$
  select case when p_no_time is not null or p_place is null or p_place < 1 then 0
              else greatest(horsegpt.fantasy_first() + 1 - p_place, 1) end;
$$;

-- No link and no note may send anybody to a betting site. This list stays in the code of the rule; Admin can add to it and never empty it.
create or replace function horsegpt.no_bet_links(p_text text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_text is null or not (
    lower(p_text) ~ '(twinspires|fanduel|draftkings|dkhorse|nyrabets|xpressbet|1stbet|amwager|tvg\.com|betmgm|caesars|bovada|bet365|betonline|betus|betrivers|espnbet|thescore\.bet|hardrock\.bet|pointsbet|prizepicks|underdogfantasy|stablestakes|mybookie|sportsbook|unibet|betfair|paddypower|williamhill|ladbrokes|betway|stake\.com|kalshi|polymarket)'
    or exists (select 1 from regexp_split_to_table(coalesce((select s.value #>> '{}' from horsegpt.system_settings s where s.key = 'race_blocked_sites'), ''), '\s*,\s*') w(site)
                where btrim(w.site) <> '' and strpos(lower(p_text), lower(btrim(w.site))) > 0));
$$;
revoke all on function horsegpt.no_bet_links(text) from public, anon, authenticated;
grant execute on function horsegpt.no_bet_links(text) to authenticated, service_role;
