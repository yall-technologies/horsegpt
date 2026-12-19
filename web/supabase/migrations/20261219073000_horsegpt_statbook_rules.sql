-- StatBook (Results and Standings) rules as data: Phase 3 Track C, change files RS-C6, RS-C8, RS-C9, RS-C10, RS-C22, RS-C23.
-- Database is the rules (ADMIN-1): every number, list, switch and visibility default the app reads is a row here,
-- edited on the admin panel and written to audit_log. Only security and format rules stay in code.
-- Additive only: new rows, two new tables, one new nullable column on data_sources, new functions. Nothing is dropped
-- or replaced. Keys use underscores (the key checks on system_settings and feature_flags allow no dots), so the spec's
-- "results.history_rows" is results_history_rows here.
-- Applied by the db-apply pipeline under Kinnon's FULL-AUTO standing yes (additive). Undo:
-- undo/UNDO_20261219073000_horsegpt_statbook_rules.sql (deletes only these rows and objects).
-- Touches only horsegpt. Nothing in mail, fleet_ops or yalls_id.

-- 1. Settings (Section 9.3). The database refuses a value outside its range (setting_problem trigger).
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('results_history_rows', '500'::jsonb, false, false, 'Results read for one horse or rider history.', 'integer', 50, 5000, false, 'History rows read', 'Results', 'rows'),
  ('results_history_shown', '100'::jsonb, false, false, 'Results shown before Show all on a history page.', 'integer', 10, 1000, false, 'History rows shown', 'Results', 'rows'),
  ('results_ai_top_rows', '15'::jsonb, false, false, 'Rows one AI results tool hands the chat.', 'integer', 5, 100, false, 'AI results rows', 'Results', 'rows'),
  ('results_event_search_rows', '40'::jsonb, false, false, 'Events returned by one event search.', 'integer', 10, 200, false, 'Event search rows', 'Results', 'rows'),
  ('results_rows_per_person', '300'::jsonb, false, false, 'Results read for one person or horse in one lookup.', 'integer', 50, 5000, false, 'Rows per person', 'Results', 'rows'),
  ('results_match_names_max', '60'::jsonb, false, false, 'Horse names matched at once when linking uploads.', 'integer', 10, 500, false, 'Names matched at once', 'Results', 'names'),
  ('results_match_riders_max', '20'::jsonb, false, false, 'Rider names matched at once when linking uploads.', 'integer', 5, 200, false, 'Riders matched at once', 'Results', 'names'),
  ('results_sport_list_rows', '300'::jsonb, false, false, 'Rows shown in a member-added sport list.', 'integer', 50, 2000, false, 'Sport list rows', 'Results', 'rows'),
  ('results_closes_soon_days', '14'::jsonb, false, false, 'Days before entries close that an event shows Closes soon.', 'integer', 1, 60, false, 'Closes soon window', 'Results', 'days'),
  ('results_leaderboard_size', '100'::jsonb, false, false, 'Rows kept per standings board.', 'integer', 10, 1000, false, 'Leaderboard size', 'Results', 'rows'),
  ('results_timer_file_rows', '1000'::jsonb, false, false, 'Most rows read from one timer file.', 'integer', 100, 20000, false, 'Timer file rows', 'Results', 'rows'),
  ('results_csv_rows', '2000'::jsonb, false, false, 'Most rows read from one results CSV.', 'integer', 100, 50000, false, 'CSV rows', 'Results', 'rows'),
  ('results_confirmations_to_approve', '2'::jsonb, false, false, 'Confirmations from riders in the same drag that approve a rider-added run (starting pick; Kinnon sets it).', 'integer', 1, 20, false, 'Confirmations to approve', 'Results', 'riders'),
  ('results_appeal_days', '30'::jsonb, false, false, 'Days after a decision that an appeal is taken.', 'integer', 1, 365, false, 'Appeal window', 'Results', 'days'),
  ('results_undo_seconds', '10'::jsonb, false, false, 'Seconds a member can undo a link or a vote.', 'integer', 3, 60, false, 'Undo time', 'Results', 'seconds'),
  ('results_chances_min_runs', '20'::jsonb, false, false, 'Runs needed before chances of placing show (starting pick).', 'integer', 5, 500, false, 'Runs before chances show', 'Results', 'runs'),
  ('results_cold_years', '10'::jsonb, false, false, 'Results older than this are cold data (kept, never deleted).', 'integer', 1, 50, false, 'Cold after', 'Results', 'years'),
  ('results_registry_wait_seconds', '8'::jsonb, false, false, 'Longest wait for the published results database.', 'integer', 2, 25, false, 'Results wait', 'Results', 'seconds'),
  ('results_alert_lead_minutes', '[10, 15, 30]'::jsonb, false, false, 'Choices for the class-approaching alert, minutes before (each 1 to 240).', 'json', null, null, false, 'Class-approaching choices', 'Results', 'minutes'),
  ('results_follows_max', 'null'::jsonb, false, false, 'Most follows per member. Empty means no limit.', 'integer', 1, 100000, true, 'Follows per member', 'Results', 'follows'),
  ('results_digest_day', '"Monday"'::jsonb, false, false, 'Day the weekly digest goes out.', 'text', null, null, false, 'Weekly digest day', 'Results', null),
  ('results_run_pace_sample', '10'::jsonb, false, false, 'Runs used to estimate the time to my run.', 'integer', 3, 100, false, 'Runs for pace', 'Results', 'runs'),
  ('results_near_me_miles', '3'::jsonb, false, false, 'Distance that counts as at the event for Near me.', 'integer', 1, 50, false, 'Near me distance', 'Results', 'miles'),
  ('results_snapshot_hours', '24'::jsonb, false, false, 'Hours between standings snapshots (movement arrows).', 'integer', 1, 168, false, 'Snapshot every', 'Results', 'hours'),
  ('results_leaders_top_n', '100'::jsonb, false, false, 'Rows on a leaders list.', 'integer', 10, 1000, false, 'Leaders shown', 'Results', 'rows'),
  ('results_leaders_windows_years', '[1, 5]'::jsonb, false, false, 'Year windows offered on leaders lists (each 1 to 50); all our data is always offered.', 'json', null, null, false, 'Leaders windows', 'Results', 'years'),
  ('results_form_runs', '5'::jsonb, false, false, 'Runs in the form line.', 'integer', 3, 20, false, 'Form runs', 'Results', 'runs'),
  ('results_regular_window_days', '90'::jsonb, false, false, 'Window for Arena regular.', 'integer', 7, 365, false, 'Arena regular window', 'Results', 'days'),
  ('results_record_min_runs', '5'::jsonb, false, false, 'Timed runs at an arena before its record shows.', 'integer', 1, 100, false, 'Runs before a record', 'Results', 'runs'),
  ('results_challenge_members_max', 'null'::jsonb, false, false, 'Most members in one challenge. Empty means no limit.', 'integer', 2, 10000, true, 'Challenge size', 'Results', 'members'),
  ('results_picks_lock_minutes', '0'::jsonb, false, false, 'Minutes before the start that picks lock (0 = at the start).', 'integer', 0, 1440, false, 'Picks lock', 'Results', 'minutes'),
  ('results_pick_points_win', '10'::jsonb, false, false, 'Points for picking the winner.', 'integer', 0, 1000, false, 'Points for the winner', 'Results', 'points'),
  ('results_pick_points_top5', '3'::jsonb, false, false, 'Points for each top 5 pick that places top 5.', 'integer', 0, 1000, false, 'Points for a top 5 pick', 'Results', 'points'),
  ('results_trivia_per_day', '1'::jsonb, false, false, 'Trivia questions a day.', 'integer', 0, 20, false, 'Trivia per day', 'Results', 'questions'),
  ('results_stale_hours', '24'::jsonb, false, false, 'Hours without a refresh before a source shows as stale.', 'integer', 1, 720, false, 'Stale after', 'Results', 'hours'),
  ('results_brief_local_hour', '6'::jsonb, false, false, 'Local hour the daily brief is ready.', 'integer', 0, 23, false, 'Brief hour', 'Results', 'hour'),
  ('results_rider_initials_default', 'false'::jsonb, false, false, 'Riders start shown by initials (off = full name; each rider chooses).', 'boolean', null, null, false, 'Initials by default', 'Results', null);

-- 2. Switches (Sections 9.2 and 13.8). All start on. Off hides that part at once; nothing is deleted.
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('app_results_standings', true, false, 'StatBook (Results and standings). Off: the app is hidden everywhere.'),
  ('results_rider_add_run', true, false, 'Add a run. Off: hidden.'),
  ('results_review_votes', true, false, 'Confirm, flag and vote on rider-added runs. Off: admin review only.'),
  ('results_confirm_my_horse', true, false, 'Confirm my horse. Off: the AI stops asking.'),
  ('results_rider_claims', true, false, 'This is me rider claims. Off: hidden.'),
  ('results_public_event_pages', true, false, 'Public event results pages. Off: pages show paused.'),
  ('results_alerts', true, false, 'Results-up alerts. Off: none sent.'),
  ('results_live', true, false, 'Live leaderboard. Off: hidden.'),
  ('results_chances', true, false, 'Chances of placing (stats only). Off: screen and AI tool hidden.'),
  ('results_where_to_enter', true, false, 'Where to enter planner. Off: hidden.'),
  ('results_analytics', true, false, 'Results analytics. Off: hidden.'),
  ('visitors_results', true, false, 'Visitors (not signed in) see public results. Off: visitors see nothing; members unchanged.'),
  ('results_follows', true, false, 'Follow stars. Off: hidden and alerts stop.'),
  ('results_digest', true, false, 'Weekly results digest. Off: none sent.'),
  ('results_live_activities', true, false, 'Lock screen live results (App Store shell). Off: hidden.'),
  ('results_widgets', true, false, 'Home screen results widgets (App Store shell). Off: hidden.'),
  ('results_watch', true, false, 'Watch results (App Store shell). Off: hidden.'),
  ('results_carplay', true, false, 'CarPlay results (App Store shell). Off: hidden.'),
  ('results_siri', true, false, 'Siri results (App Store shell). Off: hidden.'),
  ('results_event_day', true, false, 'Event day board. Off: hidden.'),
  ('results_arena_status', true, false, 'Arena status. Off: hidden.'),
  ('results_projected_pay', true, false, 'Projected pay. Off: hidden; official pay stays.'),
  ('results_time_needed', true, false, 'Time needed to place. Off: hidden.'),
  ('results_near_me', true, false, 'Near me pinning. Off: no pinning by location.'),
  ('results_brief', true, false, 'Daily AI brief. Off: hidden.'),
  ('results_catch_up', true, false, 'Catch-up after an event. Off: hidden.'),
  ('results_recap', true, false, 'Season recap. Off: hidden.'),
  ('results_leaders', true, false, 'Leaders lists. Off: hidden.'),
  ('results_scorecards', true, false, 'Scorecards and judges. Off: hidden.'),
  ('results_compare', true, false, 'Compare. Off: hidden.'),
  ('results_form', true, false, 'Form line. Off: hidden.'),
  ('results_statlines', true, false, 'AI statlines. Off: hidden.'),
  ('results_goals', true, false, 'Season goals. Off: hidden.'),
  ('results_run_media', true, false, 'Run video and splits. Off: hidden.'),
  ('results_board_movement', true, false, 'Standings movement arrows. Off: hidden.'),
  ('results_qualification_line', true, false, 'Standings qualification line. Off: hidden.'),
  ('results_archive', true, false, 'Past seasons archive. Off: hidden.'),
  ('results_corrections', true, false, 'Correction requests. Off: hidden.'),
  ('results_auto_checks', true, false, 'Automatic checks on rider-added runs. Off: people review only.'),
  ('results_coverage', true, false, 'Coverage page. Off: hidden.'),
  ('results_arena_records', true, false, 'Arena records. Off: hidden.'),
  ('results_arena_regular', true, false, 'Arena regular. Off: hidden.'),
  ('results_badges', true, false, 'Badges. Off: hidden.'),
  ('results_challenges', true, false, 'Challenges (points only). Off: hidden.'),
  ('results_share_cards', true, false, 'Share cards. Off: link share only.'),
  ('results_kudos', true, false, 'Kudos on result cards. Off: none.'),
  ('results_fan_picks', true, false, 'Fan picks (points only, never money). Off: hidden.'),
  ('results_fan_votes', true, false, 'Fan votes. Off: hidden.'),
  ('results_trivia', true, false, 'Daily trivia. Off: hidden.'),
  ('results_trending', true, false, 'Trending row. Off: hidden.'),
  ('results_pins', true, false, 'Pinned boards and associations. Off: hidden.'),
  ('ai_tool_search_published_results', true, false, 'AI tool: search published results. Off: not offered to chat.'),
  ('ai_tool_standings', true, false, 'AI tool: standings. Off: not offered to chat.'),
  ('ai_tool_find_past_events', true, false, 'AI tool: find past events. Off: not offered to chat.'),
  ('ai_tool_event_placings', true, false, 'AI tool: event placings. Off: not offered to chat.'),
  ('ai_tool_sire_progeny', true, false, 'AI tool: sire progeny. Off: not offered to chat.'),
  ('ai_tool_sales_and_payouts', true, false, 'AI tool: sales and payouts. Off: not offered to chat.'),
  ('ai_tool_chances_of_placing', true, false, 'AI tool: chances of placing (stats only). Off: not offered to chat.'),
  ('ai_tool_where_to_enter', true, false, 'AI tool: where to enter. Off: not offered to chat.'),
  ('ai_tool_confirm_my_horse', true, false, 'AI tool: confirm my horse (proposed action). Off: not offered to chat.');

-- Members and visitors may read StatBook's own switches (so screens can hide parts). Admins flip them with
-- admin_set_flag (logged). Visitors read only through this function, never the table.
create function horsegpt.results_switches() returns table (key text, enabled boolean)
  language sql stable security definer set search_path = '' as $$
  select f.key, f.enabled from horsegpt.feature_flags f
   where f.key like 'results\_%' or f.key like 'ai\_tool\_%' or f.key in ('app_results_standings', 'visitors_results')
   order by f.key;
$$;
alter function horsegpt.results_switches() owner to postgres;
revoke all on function horsegpt.results_switches() from public;
grant execute on function horsegpt.results_switches() to anon, authenticated, service_role;

-- One switch, by key (false when the row is missing, so a missing switch never shows a part by accident).
create function horsegpt.results_switch_on(p_key text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select coalesce((select f.enabled from horsegpt.feature_flags f where f.key = p_key), false);
$$;
alter function horsegpt.results_switch_on(text) owner to postgres;
revoke all on function horsegpt.results_switch_on(text) from public;
grant execute on function horsegpt.results_switch_on(text) to anon, authenticated, service_role;

-- Number settings StatBook reads (members and visitors can read these values; they are not secret).
create function horsegpt.results_settings() returns table (key text, value jsonb)
  language sql stable security definer set search_path = '' as $$
  select s.key, s.value from horsegpt.system_settings s where s.key like 'results\_%' order by s.key;
$$;
alter function horsegpt.results_settings() owner to postgres;
revoke all on function horsegpt.results_settings() from public;
grant execute on function horsegpt.results_settings() to anon, authenticated, service_role;

-- 3. Lists (RS-C6, Section 9.4): one table, one row per item. Members and visitors read; admins write, logged.
create table horsegpt.results_lists (
  list_key text not null check (list_key ~ '^[a-z_]{2,40}$'),
  item_key text not null check (item_key ~ '^[a-z0-9_]{1,60}$'),
  label text not null check (char_length(btrim(label)) between 1 and 120),
  extra jsonb not null default '{}'::jsonb check (jsonb_typeof(extra) = 'object'),
  sort int not null default 0 check (sort between 0 and 10000),
  enabled boolean not null default true,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  primary key (list_key, item_key)
);
alter table horsegpt.results_lists owner to postgres;
alter table horsegpt.results_lists enable row level security;
alter table horsegpt.results_lists force row level security;
revoke all on horsegpt.results_lists from public, anon, authenticated;
grant select on horsegpt.results_lists to anon, authenticated;
grant all on horsegpt.results_lists to service_role;
create policy results_lists_read on horsegpt.results_lists for select to anon, authenticated using (true);

insert into horsegpt.results_lists (list_key, item_key, label, extra, sort) values
  ('upload_sports', 'vaulting', 'Vaulting', '{"extra": "Lunger", "score": "Score"}', 10),
  ('upload_sports', 'racing_arabian', 'Arabian racing', '{"extra": "Trainer", "score": "Time"}', 20),
  ('upload_sports', 'racing_other', 'Mule and other racing', '{"extra": "Trainer", "score": "Time"}', 30),
  ('upload_sports', 'mounted_shooting', 'Mounted shooting', '{"extra": "Club or team", "score": "Time with penalties"}', 40),
  ('upload_sports', 'working_equitation', 'Working equitation', '{"extra": "Trainer", "score": "Score or time"}', 50),
  ('board_groups', 'rodeo', 'Rodeo', '{}', 10),
  ('board_groups', 'barrel_racing', 'Barrel racing', '{}', 20),
  ('board_groups', 'by_discipline', 'By discipline', '{}', 30),
  ('board_groups', 'other', 'Other', '{}', 40),
  ('run_sources', 'typed', 'Typed by the rider', '{}', 10),
  ('run_sources', 'photo', 'Photo of a results sheet', '{}', 20),
  ('run_sources', 'report_equistat', 'Equi-Stat report', '{}', 30),
  ('run_sources', 'report_nrha', 'NRHA report', '{}', 40),
  ('run_sources', 'report_aqha', 'AQHA report', '{}', 50),
  ('run_sources', 'report_other', 'Other report', '{}', 60),
  ('no_time_codes', 'nt', 'NT (no time)', '{"code": "NT"}', 10),
  ('no_time_codes', 'dq', 'DQ (disqualified)', '{"code": "DQ"}', 20),
  ('no_time_codes', 'scr', 'SCR (scratched)', '{"code": "SCR"}', 30),
  ('no_time_codes', 'ns', 'NS (no show)', '{"code": "NS"}', 40),
  ('no_time_codes', 'rt', 'RT (re-run)', '{"code": "RT"}', 50),
  ('no_time_codes', 'ot', 'OT (overtime)', '{"code": "OT"}', 60),
  ('board_kinds', 'world', 'World', '{}', 10),
  ('board_kinds', 'circuit', 'Circuit', '{}', 20),
  ('board_kinds', 'rookie', 'Rookie', '{}', 30),
  ('board_kinds', 'junior', 'Junior', '{}', 40),
  ('board_kinds', 'youth', 'Youth', '{}', 50),
  ('board_kinds', 'senior', 'Senior', '{}', 60),
  ('board_kinds', 'amateur', 'Amateur', '{}', 70),
  ('board_kinds', 'non_pro', 'Non-pro', '{}', 80),
  ('board_kinds', 'open', 'Open', '{}', 90),
  ('board_kinds', 'futurity', 'Futurity', '{}', 100),
  ('board_kinds', 'derby', 'Derby', '{}', 110),
  ('board_kinds', 'playoff', 'Playoff', '{}', 120),
  ('board_kinds', 'tour', 'Tour', '{}', 130),
  ('board_kinds', 'divisional', 'Divisional', '{}', 140),
  ('board_kinds', 'of_the_year', 'Of the year', '{}', 150),
  ('alert_kinds', 'results_up', 'Results posted', '{}', 10),
  ('alert_kinds', 'placed', 'Placed or won a check', '{}', 20),
  ('alert_kinds', 'class_approaching', 'Class coming up', '{}', 30),
  ('alert_kinds', 'standings_moved', 'Standings moved', '{}', 40),
  ('alert_kinds', 'crossed_line', 'Crossed the qualifying line', '{}', 50),
  ('alert_kinds', 'record_set', 'Arena record set', '{}', 60),
  ('alert_kinds', 'offspring_placed', 'Offspring placed', '{}', 70),
  ('alert_kinds', 'live_now', 'Running now', '{}', 80),
  ('badge_kinds', 'first_check', 'First check', '{}', 10),
  ('badge_kinds', 'arena_regular', 'Arena regular', '{}', 20),
  ('badge_kinds', 'season_streak', 'Season streak', '{}', 30),
  ('badge_kinds', 'arena_record', 'Arena record', '{}', 40),
  ('badge_kinds', 'personal_best', 'Personal best', '{}', 50),
  ('challenge_kinds', 'most_runs', 'Most runs', '{}', 10),
  ('challenge_kinds', 'most_checks', 'Most checks', '{}', 20),
  ('challenge_kinds', 'best_time', 'Best time', '{}', 30),
  ('challenge_kinds', 'most_points', 'Most fan points', '{}', 40),
  ('auto_check_rules', 'impossible_time', 'Time faster than any run on record for the pattern',
    '{"floors": [{"match": "barrel", "seconds": 12.5}, {"match": "pole", "seconds": 17.5}], "record_margin_seconds": 0.5, "record_min_runs": 20}', 10),
  ('auto_check_rules', 'duplicate', 'Same run added twice', '{}', 20),
  ('auto_check_rules', 'wrong_division', 'Time does not fit the division cut-offs', '{"split_seconds": 0.5}', 30),
  ('auto_check_rules', 'pay_mismatch', 'Money does not fit the pay table', '{}', 40),
  ('trivia_templates', 'who_won', 'Who won the {class} at {event}?', '{}', 10),
  ('trivia_templates', 'fastest_time', 'What was the fastest time at {event}?', '{}', 20),
  ('trivia_templates', 'most_checks', 'Which horse won the most checks in {season}?', '{}', 30);

create function horsegpt.admin_set_results_list_item(p_list text, p_item text, p_label text, p_extra jsonb, p_sort int,
                                                     p_enabled boolean, p_reason text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_before jsonb;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change this' using errcode = '42501'; end if;
  if char_length(coalesce(btrim(p_reason), '')) < 5 then
    raise exception 'HG_REASON: write a reason of at least 5 letters' using errcode = '22023';
  end if;
  select to_jsonb(l) into v_before from horsegpt.results_lists l where l.list_key = p_list and l.item_key = p_item for update;
  insert into horsegpt.results_lists as l (list_key, item_key, label, extra, sort, enabled, updated_by, updated_at)
  values (p_list, p_item, p_label, coalesce(p_extra, '{}'::jsonb), coalesce(p_sort, 0), coalesce(p_enabled, true), (select auth.uid()), now())
  on conflict (list_key, item_key) do update
    set label = excluded.label, extra = case when p_extra is null then l.extra else excluded.extra end, sort = excluded.sort, enabled = excluded.enabled,
        updated_by = excluded.updated_by, updated_at = now();
  perform horsegpt.audit_write('results.list_item', 'results_list', p_list || ':' || p_item, v_before,
    (select to_jsonb(l) from horsegpt.results_lists l where l.list_key = p_list and l.item_key = p_item), p_reason);
end $$;
alter function horsegpt.admin_set_results_list_item(text, text, text, jsonb, int, boolean, text) owner to postgres;
revoke all on function horsegpt.admin_set_results_list_item(text, text, text, jsonb, int, boolean, text) from public, anon;
grant execute on function horsegpt.admin_set_results_list_item(text, text, text, jsonb, int, boolean, text) to authenticated, service_role;

-- 4. Visibility defaults for StatBook's own rows (RS-C9, RS-C23). All start Public except money goals (Only me, like
--    entry fees: lockbox-type money data). Kept in their own table because visibility_defaults' key and applies_to
--    checks allow no results keys, and widening a check would need a destructive change. An admin changes a default
--    on Admin > Visibility (logged); each member's own setting wins over the default.
create table horsegpt.result_audience_defaults (
  key text primary key check (key ~ '^[a-z_]{2,40}$'),
  label text not null check (char_length(label) between 2 and 80),
  default_audience text not null check (default_audience in ('public', 'members', 'team', 'owner')),
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table horsegpt.result_audience_defaults owner to postgres;
alter table horsegpt.result_audience_defaults enable row level security;
alter table horsegpt.result_audience_defaults force row level security;
revoke all on horsegpt.result_audience_defaults from public, anon, authenticated;
grant select on horsegpt.result_audience_defaults to anon, authenticated;
grant all on horsegpt.result_audience_defaults to service_role;
create policy result_audience_defaults_read on horsegpt.result_audience_defaults for select to anon, authenticated using (true);
insert into horsegpt.result_audience_defaults (key, label, default_audience) values
  ('run', 'A run a rider adds', 'public'),
  ('event_page', 'An event results page', 'public'),
  ('follows', 'What a member follows', 'public'),
  ('badges', 'Badges a member earns', 'public'),
  ('challenges', 'A challenge', 'public'),
  ('goals_money', 'Money goals', 'owner'),
  ('goals_other', 'Other season goals', 'public'),
  ('picks', 'Fan picks', 'public'),
  ('run_media', 'Run video and splits', 'public'),
  ('entry_fees', 'Entry fees and net', 'owner');

create function horsegpt.result_audience_default(p_key text) returns text
  language sql stable security definer set search_path = '' as $$
  select coalesce((select d.default_audience from horsegpt.result_audience_defaults d where d.key = p_key), 'public');
$$;
alter function horsegpt.result_audience_default(text) owner to postgres;
revoke all on function horsegpt.result_audience_default(text) from public;
grant execute on function horsegpt.result_audience_default(text) to anon, authenticated, service_role;

create function horsegpt.admin_set_result_audience_default(p_key text, p_audience text, p_reason text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_before text;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change this' using errcode = '42501'; end if;
  if char_length(coalesce(btrim(p_reason), '')) < 5 then
    raise exception 'HG_REASON: write a reason of at least 5 letters' using errcode = '22023';
  end if;
  select default_audience into v_before from horsegpt.result_audience_defaults where key = p_key for update;
  if not found then raise exception 'HG_NOT_FOUND: no such default' using errcode = '22023'; end if;
  update horsegpt.result_audience_defaults set default_audience = p_audience, updated_by = (select auth.uid()), updated_at = now()
   where key = p_key;
  perform horsegpt.audit_write('results.visibility_default', 'result_audience_default', p_key,
                               jsonb_build_object('audience', v_before), jsonb_build_object('audience', p_audience), p_reason);
end $$;
alter function horsegpt.admin_set_result_audience_default(text, text, text) owner to postgres;
revoke all on function horsegpt.admin_set_result_audience_default(text, text, text) from public, anon;
grant execute on function horsegpt.admin_set_result_audience_default(text, text, text) to authenticated, service_role;

-- 5. Results sources (RS-C10): one row per source we read, each with its own switch (released, killed). A new
--    nullable column ties a row to the source key the read functions use; nothing else on the table changes.
alter table horsegpt.data_sources add column results_key text
  constraint data_sources_results_key_check check (results_key is null or results_key ~ '^[a-z0-9_]{2,40}$');
create unique index data_sources_results_key_uq on horsegpt.data_sources (results_key) where results_key is not null;
-- Freshness (RS-45, W44): the latest event date and row count the timed job last saw for each source, and when either
-- last changed. "Updated 2 hours ago" and the stale badge read results_changed_at against the results_stale_hours setting.
alter table horsegpt.data_sources add column results_latest_on date, add column results_rows bigint,
  add column results_changed_at timestamptz;
insert into horsegpt.data_sources (name, kind, released, ai_allowed, killed, note, results_key) values
  ('Barrel results (jackpots, associations and platforms we hold)', 'platform', true, true, false, 'Published barrel results. A run listed by two sources counts once.', 'barrel'),
  ('WPRA world standings and results', 'wpra', true, true, false, 'WPRA rodeo results and official standings where WPRA publishes them.', 'wpra'),
  ('PRCA world standings and rodeo results', 'prca', true, true, false, 'Official PRCA totals with the rodeo results we hold beside them.', 'prca'),
  ('Published results across disciplines', 'association', true, true, false, 'Reining, cutting, cow horse, roping, racing, English sport and more.', 'equine'),
  ('Rider-added runs', 'other', true, true, false, 'Runs riders add. Shown as Added by rider, never Official.', 'rider_added'),
  ('Producer uploads', 'producer', true, true, false, 'Results producers and staff upload for their own events.', 'producer_upload');

-- Source switch state StatBook reads (members and visitors; names and switches are not secret).
create function horsegpt.results_sources() returns table (results_key text, name text, released boolean, killed boolean, ai_allowed boolean,
                                                    updated_at timestamptz, changed_at timestamptz, latest_on date, stale boolean,
                                                    age_minutes int)
  language sql stable security definer set search_path = '' as $$
  select d.results_key, d.name, d.released, d.killed, d.ai_allowed, d.updated_at, d.results_changed_at, d.results_latest_on,
         coalesce(d.results_changed_at, d.updated_at) < now() - make_interval(hours => (select (x.value #>> '{}')::int from horsegpt.system_settings x where x.key = 'results_stale_hours')),
         (extract(epoch from now() - d.results_changed_at) / 60)::int
    from horsegpt.data_sources d where d.results_key is not null order by d.name;
$$;
alter function horsegpt.results_sources() owner to postgres;
revoke all on function horsegpt.results_sources() from public;
grant execute on function horsegpt.results_sources() to anon, authenticated, service_role;

create function horsegpt.admin_set_results_source(p_key text, p_released boolean, p_killed boolean, p_reason text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_before jsonb;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change this' using errcode = '42501'; end if;
  if char_length(coalesce(btrim(p_reason), '')) < 5 then
    raise exception 'HG_REASON: write a reason of at least 5 letters' using errcode = '22023';
  end if;
  select jsonb_build_object('released', released, 'killed', killed) into v_before
    from horsegpt.data_sources where results_key = p_key for update;
  if not found then raise exception 'HG_NOT_FOUND: no such source' using errcode = '22023'; end if;
  update horsegpt.data_sources set released = p_released, killed = p_killed, updated_at = now() where results_key = p_key;
  perform horsegpt.audit_write('results.source', 'data_source', p_key, v_before,
                               jsonb_build_object('released', p_released, 'killed', p_killed), p_reason);
end $$;
alter function horsegpt.admin_set_results_source(text, boolean, boolean, text) owner to postgres;
revoke all on function horsegpt.admin_set_results_source(text, boolean, boolean, text) from public, anon;
grant execute on function horsegpt.admin_set_results_source(text, boolean, boolean, text) to authenticated, service_role;

-- Built-in checks.
do $$
begin
  if (select count(*) from horsegpt.system_settings where key like 'results\_%') <> 37 then
    raise exception 'StatBook settings: expected 37 rows';
  end if;
  if (select count(*) from horsegpt.feature_flags where key like 'results\_%' or key like 'ai\_tool\_%'
        or key in ('app_results_standings', 'visitors_results')) <> 60 then
    raise exception 'StatBook switches: expected 60 rows';
  end if;
  if (select count(*) from horsegpt.data_sources where results_key is not null) <> 6 then
    raise exception 'StatBook sources: expected 6 rows';
  end if;
end $$;

-- Visitor row rules need to know a poster's account is active; account_active() is not open to visitors, so StatBook's
-- visitor policies use this yes/no wrapper (it says nothing else about the account).
create function horsegpt.results_owner_active(p_user uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select horsegpt.account_active(p_user);
$$;
alter function horsegpt.results_owner_active(uuid) owner to postgres;
revoke all on function horsegpt.results_owner_active(uuid) from public;
grant execute on function horsegpt.results_owner_active(uuid) to anon, authenticated, service_role;
