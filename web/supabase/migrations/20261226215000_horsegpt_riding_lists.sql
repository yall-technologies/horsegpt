-- The riding app's settings, switches and lists, all edited by Admin, and each member's own choices. Additive.
-- Undo: supabase/undo/UNDO_20261226215000_horsegpt_riding_lists.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('ride_checkin_max_people', '10'::jsonb, false, true, 'How many people one safety check-in can tell.', 'integer', 1, 10, null, false, 'People on one check-in', 'RideLog', 'people'),
  ('ride_checkin_max_hours', '48'::jsonb, false, true, 'The furthest ahead a rider can say they will be back.', 'integer', 1, 168, null, false, 'Longest check-in', 'RideLog', 'hours'),
  ('ride_checkin_usual_min', '60'::jsonb, false, true, 'How long a check-in lasts unless the rider picks another time.', 'integer', 5, 1440, null, false, 'Usual check-in', 'RideLog', 'minutes'),
  ('ride_still_alert_seconds', '30'::jsonb, false, true, 'After a hard hit, how long the phone lies still before it asks if the rider is OK.', 'integer', 10, 600, null, false, 'Lying still before asking', 'RideLog', 'seconds'),
  ('ride_help_countdown_seconds', '30'::jsonb, false, true, 'How long the rider has to say they are OK before the people on the check-in are told.', 'integer', 5, 120, null, false, 'Countdown before help is told', 'RideLog', 'seconds'),
  ('ride_ping_seconds', '60'::jsonb, false, true, 'How often a phone sends its place while a check-in or live link is on.', 'integer', 10, 600, null, false, 'Send my place every', 'RideLog', 'seconds'),
  ('ride_live_link_hours', '12'::jsonb, false, true, 'How long a live location link works.', 'integer', 1, 72, null, false, 'Live link lasts', 'RideLog', 'hours'),
  ('ride_gps_good_m', '5'::jsonb, false, true, 'Accuracy at or under this shows as Good.', 'integer', 1, 50, null, false, 'GPS is good within', 'RideLog', 'meters'),
  ('ride_gps_poor_m', '20'::jsonb, false, true, 'Accuracy over this shows as Poor.', 'integer', 5, 200, null, false, 'GPS is poor past', 'RideLog', 'meters'),
  ('ride_gps_ignore_m', '50'::jsonb, false, true, 'Points less accurate than this are not used.', 'integer', 10, 500, null, false, 'Ignore GPS past', 'RideLog', 'meters'),
  ('ride_marker_samples', '10'::jsonb, false, true, 'How many GPS readings are averaged when a barrel or pole is marked.', 'integer', 1, 60, null, false, 'Readings per marker', 'RideLog', 'readings'),
  ('ride_stop_ask_seconds', '120'::jsonb, false, true, 'Standing still this long asks whether to stop the timer.', 'integer', 15, 1800, null, false, 'Ask if the ride is over after', 'RideLog', 'seconds'),
  ('ride_split_pause_minutes', '10'::jsonb, false, true, 'On an all-day track, standing still this long starts a new block.', 'integer', 1, 120, null, false, 'A pause splits the day after', 'RideLog', 'minutes'),
  ('ride_place_radius_m', '75'::jsonb, false, true, 'How close counts as being at a saved arena or barn.', 'integer', 10, 1000, null, false, 'Size of a saved place', 'RideLog', 'meters'),
  ('ride_saver_seconds', '15'::jsonb, false, true, 'How often a point is kept when battery saver is on. Points more than 30 seconds apart do not count as riding.', 'integer', 2, 25, null, false, 'Battery saver reading every', 'RideLog', 'seconds'),
  ('ride_rest_days_week', '2'::jsonb, false, true, 'How many days off a week a riding streak survives, unless the rider picks their own.', 'integer', 0, 7, null, false, 'Rest days that keep a streak', 'RideLog', 'days'),
  ('ride_legend_days', '90'::jsonb, false, true, 'Most rides on a route in this many days is its local legend.', 'integer', 7, 365, null, false, 'Local legend window', 'RideLog', 'days'),
  ('ride_outlier_mph', '45'::jsonb, false, true, 'A ride faster than this is marked for a check on boards.', 'integer', 10, 80, null, false, 'Top speed to question', 'RideLog', 'mph'),
  ('ride_trail_report_days', '30'::jsonb, false, true, 'Older reports stop showing.', 'integer', 1, 365, null, false, 'Trail reports fade after', 'RideLog', 'days'),
  ('ride_off_route_m', '40'::jsonb, false, true, 'Following a route: how far off before the rider is told.', 'integer', 5, 500, null, false, 'Off the route past', 'RideLog', 'meters'),
  ('ride_points_each', '10'::jsonb, false, true, 'Points a ride adds toward a level. 0 hides points and levels.', 'integer', 0, 1000, null, false, 'Points per ride', 'RideLog', 'points'),
  ('ride_shoe_miles', '0'::jsonb, false, true, 'Miles on one set of shoes before the horse page says so. 0 is off.', 'integer', 0, 5000, null, false, 'Miles before a shoeing nudge', 'RideLog', 'miles'),
  ('ride_lists_per_member', '200'::jsonb, false, true, 'How many goal kinds, exercises, drills and sessions a member can add.', 'integer', 10, 5000, null, false, 'Own list entries per member', 'RideLog', 'entries'),
  ('ride_challenge_people_max', '200'::jsonb, false, true, 'How many riders one challenge holds.', 'integer', 2, 5000, null, false, 'People in one challenge', 'RideLog', 'people'),
  ('ride_default_visibility', '"public"'::jsonb, false, true, 'Who sees a new ride unless the rider picks: public, members, team or private.', 'text', null, null, 7, false, 'New rides start as', 'RideLog', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'riding-training', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else jsonb_build_object('max_length', s.max_length) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('ride_checkin_max_people', 'ride_checkin_max_hours', 'ride_checkin_usual_min', 'ride_still_alert_seconds', 'ride_help_countdown_seconds', 'ride_ping_seconds', 'ride_live_link_hours', 'ride_gps_good_m', 'ride_gps_poor_m', 'ride_gps_ignore_m', 'ride_marker_samples', 'ride_stop_ask_seconds', 'ride_split_pause_minutes', 'ride_place_radius_m', 'ride_saver_seconds', 'ride_rest_days_week', 'ride_legend_days', 'ride_outlier_mph', 'ride_trail_report_days', 'ride_off_route_m', 'ride_points_each', 'ride_shoe_miles', 'ride_lists_per_member', 'ride_challenge_people_max', 'ride_default_visibility')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('ride_tracking', true, false, 'Track rides with the phone''s GPS. Off: the Track button is hidden and rides are logged by hand.'),
  ('ride_voice', true, false, 'Start, pause and stop a ride by voice, and spoken updates. Off: buttons only.'),
  ('ride_auto_ask', true, false, 'Ask whether the ride is over when the horse has stood still. Off: no question.'),
  ('ride_all_day', true, false, 'One track for the whole day, split into rides later. Off: one ride at a time.'),
  ('ride_markers', true, false, 'Mark barrels and poles and see the path of each run. Off: those screens are hidden.'),
  ('ride_sensors', true, false, 'Heart-rate straps and horse tags. Off: the Devices screen is hidden.'),
  ('ride_live_link', true, false, 'A live location link for the people a rider picks. Off: no new links and open ones stop.'),
  ('ride_trail_reports', true, false, 'Riders report trail conditions. Off: reports are hidden.'),
  ('ride_badges', true, false, 'Badges, points and levels. Off: hidden, and none are awarded.'),
  ('ride_social', true, false, 'Kudos and comments on rides. Off: hidden.'),
  ('ride_challenges', true, false, 'Riding challenges and route boards. Off: hidden.'),
  ('ride_files', true, false, 'Bring in and take out ride files (GPX). Off: hidden.'),
  ('ride_sessions', true, false, 'Timed sessions by gait with spoken steps. Off: hidden.'),
  ('ride_summaries', true, false, 'The weekly summary and the year in review. Off: hidden.')
on conflict (key) do nothing;

create table horsegpt.ride_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  list text not null check (list ~ '^[a-z_]{3,30}$'),
  key text not null check (key ~ '^[a-z0-9_]{2,60}$'),
  label text not null check (char_length(btrim(label)) between 1 and 80),
  detail jsonb not null default '{}'::jsonb check (jsonb_typeof(detail) = 'object' and pg_column_size(detail) <= 20000),
  position integer not null default 0,
  active boolean not null default true,
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (user_id, list, key)
);
comment on table horsegpt.ride_lists is 'Every list the riding app offers: goal kinds, day types, exercises, patterns, badges, sessions. Rows with no member are the built-in ones, edited by Admin; members add their own.';
alter table horsegpt.ride_lists enable row level security;
alter table horsegpt.ride_lists force row level security;
create policy ride_lists_select on horsegpt.ride_lists for select to authenticated using (horsegpt.is_member() and (user_id = (select auth.uid()) or (user_id is null and (active or horsegpt.is_admin())) or (is_public and active and horsegpt.account_active(user_id) and not horsegpt.blocked_either(user_id))));
create policy ride_lists_insert on horsegpt.ride_lists for insert to authenticated with check (user_id = (select auth.uid()) and horsegpt.is_member() and list in ('goal_type', 'day_type', 'exercise', 'drill', 'session'));
create policy ride_lists_update on horsegpt.ride_lists for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and list in ('goal_type', 'day_type', 'exercise', 'drill', 'session'));
create policy ride_lists_delete on horsegpt.ride_lists for delete to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.ride_lists from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.ride_lists to authenticated;
grant all on horsegpt.ride_lists to service_role;
create trigger ride_lists_touch before update on horsegpt.ride_lists for each row execute function horsegpt.touch_updated_at();
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('ride_lists', 'id', '{id}', 'document_artifact', 'ride_list_entry', null, 'label', 'user_id', 'created_by', true, true, 'Riding list entries: goal kinds, exercises, drills and the like')
on conflict (home_table) do nothing;
create trigger ride_lists_node after delete on horsegpt.ride_lists for each row execute function core.sync_node_trigger();
create index ride_lists_list_idx on horsegpt.ride_lists (list, position);
insert into horsegpt.ride_lists (list, key, label, detail, position) values
  ('goal_type', 'ride', 'Riding', '{"app": "riding", "words": ["ride", "riding", "saddle", "lope", "trot"]}'::jsonb, 0),
  ('goal_type', 'groundwork', 'Groundwork', '{"app": "riding", "words": ["groundwork", "lunge", "ground manners"]}'::jsonb, 1),
  ('goal_type', 'flatwork', 'Flat work', '{"app": "riding", "words": ["flat work", "flatwork", "circles", "leads"]}'::jsonb, 2),
  ('goal_type', 'speed', 'Barrels and speed', '{"app": "riding", "words": ["barrel", "pole", "pattern", "run", "1d", "2d"]}'::jsonb, 3),
  ('goal_type', 'reining', 'Reining', '{"app": "riding", "words": ["rein", "spin", "slide", "stop"]}'::jsonb, 4),
  ('goal_type', 'ranch', 'Ranch', '{"app": "riding", "words": ["ranch riding", "ranch horse"]}'::jsonb, 5),
  ('goal_type', 'jumping', 'Jumping', '{"app": "riding", "words": ["jump", "hunter", "cross-rail"]}'::jsonb, 6),
  ('goal_type', 'conditioning', 'Conditioning', '{"app": "riding", "words": ["fit", "condition", "miles", "long trot"]}'::jsonb, 7),
  ('goal_type', 'trail', 'Trail', '{"app": "riding", "words": ["trail"]}'::jsonb, 8),
  ('goal_type', 'cutting', 'Cutting', '{"app": "riding", "words": ["cutting", "cow work"]}'::jsonb, 9),
  ('goal_type', 'roping', 'Roping', '{"app": "riding", "words": ["rope", "roping", "heel", "breakaway"]}'::jsonb, 10),
  ('goal_type', 'dressage', 'Dressage', '{"app": "riding", "words": ["dressage"]}'::jsonb, 11),
  ('goal_type', 'learn', 'Learn a skill', '{"app": "riding", "subject": "rider", "words": ["learn", "lesson", "practice my", "balance"]}'::jsonb, 12),
  ('goal_type', 'rider_fitness', 'Rider fitness', '{"app": "riding", "subject": "rider", "words": ["workout", "core", "stretch", "gym"]}'::jsonb, 13),
  ('goal_type', 'show', 'Shows and rodeos', '{"app": "events", "words": ["rodeo", "show", "haul to", "qualify", "finals"]}'::jsonb, 14),
  ('goal_type', 'barn', 'Barn and chores', '{"app": "barn", "subject": "barn", "words": ["barn", "stall", "fence", "hay", "clean", "pasture", "shed"]}'::jsonb, 15),
  ('goal_type', 'care', 'Horse care', '{"app": "care", "words": ["vaccine", "farrier", "weight", "deworm", "vet"]}'::jsonb, 16),
  ('goal_type', 'money', 'Money', '{"app": "money", "subject": "business", "words": ["save $", "budget", "earn", "sell"]}'::jsonb, 17),
  ('goal_type', 'other', 'Other', '{"app": "today", "words": []}'::jsonb, 18),
  ('day_type', 'ride', 'Ride', '{"kind": "ride"}'::jsonb, 0),
  ('day_type', 'workout', 'Workout', '{"kind": "workout"}'::jsonb, 1),
  ('day_type', 'lesson', 'Lesson', '{"kind": "lesson"}'::jsonb, 2),
  ('day_type', 'trail', 'Trail ride', '{"kind": "trail"}'::jsonb, 3),
  ('day_type', 'pattern', 'Pattern work', '{"kind": "pattern"}'::jsonb, 4),
  ('day_type', 'lunge', 'Lunge', '{"kind": "workout"}'::jsonb, 5),
  ('day_type', 'groundwork', 'Groundwork', '{"kind": "workout"}'::jsonb, 6),
  ('day_type', 'hand_walk', 'Hand walk', '{"kind": "workout"}'::jsonb, 7),
  ('day_type', 'walker', 'Horse walker', '{"kind": "workout"}'::jsonb, 8),
  ('day_type', 'run_day', 'Run day', '{"kind": "run"}'::jsonb, 9),
  ('day_type', 'show', 'Show', '{"kind": "run"}'::jsonb, 10),
  ('day_type', 'turnout', 'Turnout', '{"kind": "rest"}'::jsonb, 11),
  ('day_type', 'rest', 'Rest day', '{"kind": "rest"}'::jsonb, 12),
  ('day_type', 'fitness', 'Rider fitness', '{"kind": "fitness"}'::jsonb, 13),
  ('pattern', 'cloverleaf', 'Cloverleaf barrels', '{"marks": ["Barrel 1", "Barrel 2", "Barrel 3"], "shape": [[45, 60], [-45, 60], [0, 155]], "note": "Standard full-size pattern: 90 ft between 1 and 2, 105 ft from each to 3, 60 ft from the line."}'::jsonb, 0),
  ('pattern', 'poles', 'Pole bending', '{"marks": ["Pole 1", "Pole 2", "Pole 3", "Pole 4", "Pole 5", "Pole 6"], "note": "Six poles, 21 ft apart, the first 21 ft from the line."}'::jsonb, 1),
  ('pattern', 'keyhole', 'Keyhole', '{"marks": ["Keyhole center"], "note": "Mark the center of the circle."}'::jsonb, 2),
  ('pattern', 'reining', 'Reining pattern', '{"marks": ["Center", "Left circle", "Right circle"], "note": "Mark the center of the arena and each circle."}'::jsonb, 3),
  ('pattern', 'dressage', 'Dressage arena', '{"marks": ["A", "C", "E", "B"], "note": "Mark the letters at the ends and the middle of the long sides."}'::jsonb, 4),
  ('pattern', 'custom', 'Your own', '{"marks": ["Marker 1"], "note": "Add as many markers as you like."}'::jsonb, 5),
  ('gait_band', 'horse', 'Horse', '{"stand": 0.9, "walk": 4.9, "trot": 10.1, "canter": 15.7}'::jsonb, 0),
  ('gait_band', 'pony', 'Pony', '{"words": ["pony", "shetland", "welsh", "hackney"], "stand": 0.9, "walk": 4.0, "trot": 8.0, "canter": 13.0}'::jsonb, 1),
  ('gait_band', 'draft', 'Draft', '{"words": ["draft", "clydesdale", "percheron", "belgian", "shire"], "stand": 0.9, "walk": 5.0, "trot": 9.0, "canter": 14.0}'::jsonb, 2),
  ('gait_band', 'gaited', 'Gaited', '{"words": ["gaited", "walking horse", "fox trotter", "paso", "saddlebred", "rocky mountain", "racking"], "stand": 0.9, "walk": 5.0, "trot": 14.0, "canter": 18.0}'::jsonb, 3),
  ('trail_word', 'dry', 'Dry and clear', '{"warn": false}'::jsonb, 0),
  ('trail_word', 'muddy', 'Muddy', '{"warn": false}'::jsonb, 1),
  ('trail_word', 'deep_sand', 'Deep sand', '{"warn": false}'::jsonb, 2),
  ('trail_word', 'ice', 'Ice', '{"warn": true}'::jsonb, 3),
  ('trail_word', 'flies', 'Bad flies', '{"warn": false}'::jsonb, 4),
  ('trail_word', 'water_high', 'Water crossing high', '{"warn": true}'::jsonb, 5),
  ('trail_word', 'downed_tree', 'Downed tree', '{"warn": true}'::jsonb, 6),
  ('trail_word', 'closed', 'Closed', '{"warn": true}'::jsonb, 7),
  ('trail_word', 'parking_full', 'Trailer parking full', '{"warn": false}'::jsonb, 8),
  ('badge', 'first', 'First ride', '{"measure": "rides", "at": 1, "how": "Log your first ride."}'::jsonb, 0),
  ('badge', 'gps', 'On the map', '{"measure": "tracked", "at": 1, "how": "Track a ride with GPS."}'::jsonb, 1),
  ('badge', 'ten', '10 rides', '{"measure": "rides", "at": 10, "how": "Log 10 rides."}'::jsonb, 2),
  ('badge', 'fifty', '50 rides', '{"measure": "rides", "at": 50, "how": "Log 50 rides."}'::jsonb, 3),
  ('badge', 'hundred', '100 rides', '{"measure": "rides", "at": 100, "how": "Log 100 rides."}'::jsonb, 4),
  ('badge', 'miles10', 'First 10 miles', '{"measure": "miles", "at": 10, "how": "Cover 10 miles on tracked rides."}'::jsonb, 5),
  ('badge', 'miles100', '100 miles', '{"measure": "miles", "at": 100, "how": "Cover 100 miles on tracked rides."}'::jsonb, 6),
  ('badge', 'streak3', '3 days in a row', '{"measure": "days_in_row", "at": 3, "how": "Ride or train 3 days in a row."}'::jsonb, 7),
  ('badge', 'streak7', '7-day streak', '{"measure": "days_in_row", "at": 7, "how": "Ride or train 7 days in a row."}'::jsonb, 8),
  ('badge', 'hours10', '10 hours', '{"measure": "hours", "at": 10, "how": "Spend 10 hours riding or training."}'::jsonb, 9),
  ('badge', 'fit', 'Rider fit', '{"measure": "fitness", "at": 1, "how": "Log a rider fitness session."}'::jsonb, 10),
  ('badge', 'goal', 'Goal met', '{"measure": "goals_done", "at": 1, "how": "Mark a goal done."}'::jsonb, 11),
  ('badge', 'plan', 'Plan finished', '{"measure": "plans_done", "at": 1, "how": "Check in every session of a plan."}'::jsonb, 12),
  ('badge', 'challenge', 'Challenger', '{"measure": "challenges", "at": 1, "how": "Join a challenge."}'::jsonb, 13),
  ('level', 'green', 'Green', '{"at": 0}'::jsonb, 0),
  ('level', 'started', 'Started', '{"at": 100}'::jsonb, 1),
  ('level', 'steady', 'Steady', '{"at": 500}'::jsonb, 2),
  ('level', 'solid', 'Solid', '{"at": 1500}'::jsonb, 3),
  ('level', 'seasoned', 'Seasoned', '{"at": 4000}'::jsonb, 4),
  ('level', 'finished', 'Finished', '{"at": 10000}'::jsonb, 5),
  ('drill', 'circle', 'Circles', '{"match": "circle"}'::jsonb, 0),
  ('drill', 'figure8', 'Figure eight', '{"match": "figure8"}'::jsonb, 1),
  ('drill', 'serpentine', 'Serpentine', '{"match": "serpentine"}'::jsonb, 2),
  ('drill', 'straight', 'Straight line', '{"match": "straight"}'::jsonb, 3),
  ('drill', 'cloverleaf', 'Cloverleaf pattern', '{"match": "cloverleaf"}'::jsonb, 4),
  ('drill', 'poles', 'Pole pattern', '{"match": "poles"}'::jsonb, 5),
  ('drill', 'spiral', 'Spiral in and out', '{"match": "spiral"}'::jsonb, 6),
  ('session', 'walk_trot', 'Walk and trot intervals', '{"steps": [{"gait": "walk", "minutes": 5}, {"gait": "trot", "minutes": 3}, {"gait": "walk", "minutes": 2}, {"gait": "trot", "minutes": 3}, {"gait": "walk", "minutes": 5}], "about": "An easy start back for a horse that is walking and trotting sound."}'::jsonb, 0),
  ('session', 'long_trot', 'Long trot build', '{"steps": [{"gait": "walk", "minutes": 10}, {"gait": "trot", "minutes": 8}, {"gait": "walk", "minutes": 3}, {"gait": "trot", "minutes": 8}, {"gait": "walk", "minutes": 10}], "about": "Steady trot sets for wind and legs."}'::jsonb, 1),
  ('session', 'lope_sets', 'Lope sets', '{"steps": [{"gait": "walk", "minutes": 8}, {"gait": "trot", "minutes": 5}, {"gait": "canter", "minutes": 3}, {"gait": "walk", "minutes": 3}, {"gait": "canter", "minutes": 3}, {"gait": "walk", "minutes": 10}], "about": "Short lopes with full walk breaks."}'::jsonb, 2),
  ('plan_template', 'back_to_work', 'Back to work, 4 weeks', '{"subject": "horse", "weeks": 4, "about": "Three light days a week. Ask your vet first after time off.", "items": [{"day": 0, "exercise": "walk-warmup", "minutes": 20}, {"day": 2, "exercise": "lunge-walk-trot", "minutes": 15}, {"day": 4, "exercise": "transitions", "minutes": 15}]}'::jsonb, 0),
  ('plan_template', 'barrel_month', 'Barrel tune-up, 4 weeks', '{"subject": "horse", "weeks": 4, "about": "Slow pattern work with easy days between.", "items": [{"day": 0, "exercise": "barrel-walk", "minutes": 15}, {"day": 1, "exercise": "circles-serpentines", "minutes": 15}, {"day": 3, "exercise": "barrel-trot", "minutes": 15}, {"day": 5, "exercise": "rate-stop", "minutes": 10}]}'::jsonb, 1),
  ('plan_template', 'rider_seat', 'Stronger seat, 6 weeks', '{"subject": "rider", "weeks": 6, "about": "Rider work: legs, balance and core.", "items": [{"day": 0, "exercise": "two-point", "minutes": 10}, {"day": 2, "exercise": "rider-core", "minutes": 15}, {"day": 4, "exercise": "two-point", "minutes": 10}]}'::jsonb, 2),
  ('workout_group', 'core', 'Core', '{}'::jsonb, 0),
  ('workout_group', 'balance', 'Balance', '{}'::jsonb, 1),
  ('workout_group', 'cardio', 'Cardio', '{}'::jsonb, 2),
  ('workout_group', 'flexibility', 'Flexibility', '{}'::jsonb, 3),
  ('workout_group', 'strength', 'Strength', '{}'::jsonb, 4),
  ('workout_group', 'groundwork', 'Groundwork', '{}'::jsonb, 5),
  ('workout_group', 'flatwork', 'Flatwork', '{}'::jsonb, 6),
  ('workout_group', 'speed', 'Barrels and speed', '{}'::jsonb, 7),
  ('workout_group', 'reining', 'Reining and ranch', '{}'::jsonb, 8),
  ('workout_group', 'jumping', 'Jumping', '{}'::jsonb, 9),
  ('workout_group', 'conditioning', 'Conditioning', '{}'::jsonb, 10),
  ('workout_group', 'rider', 'Rider', '{}'::jsonb, 11),
  ('exercise', 'lunge_walk_trot', 'Lunging at walk and trot', '{"code": "lunge-walk-trot", "group": "groundwork", "minutes": 15, "how": "Big circle (about 20 m) both ways. Ask for steady rhythm and clean changes between walk and trot. Keep it short and even on each side."}'::jsonb, 0),
  ('exercise', 'yield_hind', 'Yield the hindquarters', '{"code": "yield-hind", "group": "groundwork", "minutes": 10, "how": "From the ground, ask the horse to step its hind legs across and around while the front stays quiet. A few good steps each way, then rest."}'::jsonb, 1),
  ('exercise', 'yield_fore', 'Yield the forehand', '{"code": "yield-fore", "group": "groundwork", "minutes": 10, "how": "Ask the front end to step across and around while the hind end stays in place. Reward the first try."}'::jsonb, 2),
  ('exercise', 'back_up_ground', 'Back up from the ground', '{"code": "back-up-ground", "group": "groundwork", "minutes": 5, "how": "Light pressure on the lead or chest until the horse steps back. Ask for straight steps, then release."}'::jsonb, 3),
  ('exercise', 'desensitize', 'Sacking out and new objects', '{"code": "desensitize", "group": "groundwork", "minutes": 10, "how": "Introduce a flag, tarp or rope calmly. Approach and retreat. Stop while the horse is relaxed."}'::jsonb, 4),
  ('exercise', 'walk_warmup', 'Long-and-low walk warm-up', '{"code": "walk-warmup", "group": "flatwork", "minutes": 10, "how": "Loose rein walk on straight lines and big turns to loosen the back before asking for more."}'::jsonb, 5),
  ('exercise', 'transitions', 'Transitions', '{"code": "transitions", "group": "flatwork", "minutes": 15, "how": "Walk-trot-walk and trot-canter-trot at markers. Aim for smooth, prompt changes with light aids."}'::jsonb, 6),
  ('exercise', 'circles_serpentines', 'Circles and serpentines', '{"code": "circles-serpentines", "group": "flatwork", "minutes": 15, "how": "20 m and 15 m circles, then 3- or 4-loop serpentines. Keep the bend and the rhythm the same."}'::jsonb, 7),
  ('exercise', 'leg_yield', 'Leg yield', '{"code": "leg-yield", "group": "flatwork", "minutes": 10, "how": "From the quarter line back to the rail, moving forward and sideways. A few steps, then straight."}'::jsonb, 8),
  ('exercise', 'trot_poles', 'Trot poles', '{"code": "trot-poles", "group": "flatwork", "minutes": 10, "how": "3 to 5 poles on the ground about 1.3 m (4 to 4.5 ft) apart. Trot through the middle, keep the rhythm."}'::jsonb, 9),
  ('exercise', 'two_point', 'Two-point position', '{"code": "two-point", "group": "flatwork", "minutes": 10, "how": "Rider stands slightly out of the saddle at the trot to build leg strength and balance."}'::jsonb, 10),
  ('exercise', 'cool_down', 'Cool-down walk', '{"code": "cool-down", "group": "flatwork", "minutes": 10, "how": "Walk on a loose rein until breathing is back to normal and the chest is cool."}'::jsonb, 11),
  ('exercise', 'barrel_walk', 'Pattern at the walk', '{"code": "barrel-walk", "group": "speed", "minutes": 15, "how": "Walk the barrel pattern with correct pockets and a rate before each barrel. Build the habit slow."}'::jsonb, 12),
  ('exercise', 'barrel_trot', 'Pattern at the trot', '{"code": "barrel-trot", "group": "speed", "minutes": 15, "how": "Trot the pattern, staying in your pocket and keeping the shoulder up around each barrel."}'::jsonb, 13),
  ('exercise', 'barrel_circles', 'Circles around one barrel', '{"code": "barrel-circles", "group": "speed", "minutes": 10, "how": "Even-sized circles around a single barrel to work on bend and staying off the barrel."}'::jsonb, 14),
  ('exercise', 'rate_stop', 'Rate and stop on a line', '{"code": "rate-stop", "group": "speed", "minutes": 10, "how": "Lope a straight line and ask the horse to rate (shorten) at a marker, then go again."}'::jsonb, 15),
  ('exercise', 'pole_bending_walk', 'Pole bending pattern, slow', '{"code": "pole-bending-walk", "group": "speed", "minutes": 10, "how": "Weave the poles at the walk or trot to teach clean lead changes and staying soft."}'::jsonb, 16),
  ('exercise', 'stops', 'Stops', '{"code": "stops", "group": "reining", "minutes": 10, "how": "From a lope, sit, say whoa and wait. Only a few good stops per day, to protect the hocks."}'::jsonb, 17),
  ('exercise', 'rollbacks', 'Rollbacks', '{"code": "rollbacks", "group": "reining", "minutes": 10, "how": "Stop, then turn 180\u00b0 over the hocks and lope off the other way. Keep it slow at first."}'::jsonb, 18),
  ('exercise', 'spins', 'Turnarounds (spins)', '{"code": "spins", "group": "reining", "minutes": 10, "how": "Ask for a few correct steps with the inside hind as the pivot. Quality before speed."}'::jsonb, 19),
  ('exercise', 'lead_changes', 'Lead changes', '{"code": "lead-changes", "group": "reining", "minutes": 10, "how": "Change leads through the middle of a figure eight. Ask only when the horse is straight and ready."}'::jsonb, 20),
  ('exercise', 'sidepass', 'Sidepass over a pole', '{"code": "sidepass", "group": "reining", "minutes": 10, "how": "Move straight sideways with the pole between front and hind feet. Both directions."}'::jsonb, 21),
  ('exercise', 'gate', 'Opening a gate', '{"code": "gate", "group": "reining", "minutes": 10, "how": "Work through a rope or real gate: approach, sidepass, open, walk through and close."}'::jsonb, 22),
  ('exercise', 'crossrails', 'Cross-rails', '{"code": "crossrails", "group": "jumping", "minutes": 15, "how": "Low cross-rails at trot, then canter. Keep a steady rhythm to the jump and away from it."}'::jsonb, 23),
  ('exercise', 'gymnastic', 'Gymnastic line', '{"code": "gymnastic", "group": "jumping", "minutes": 15, "how": "A trot pole, then a small fence with a set stride after it. Teaches the horse to rock back and use itself."}'::jsonb, 24),
  ('exercise', 'courses', 'Short course', '{"code": "courses", "group": "jumping", "minutes": 20, "how": "Link 4 to 6 small fences with good turns and the right lead. Walk the horse between tries."}'::jsonb, 25),
  ('exercise', 'hill_walk', 'Hill walking', '{"code": "hill-walk", "group": "conditioning", "minutes": 20, "how": "Walk up and down gentle hills to build the hind end and topline with little strain on the legs."}'::jsonb, 26),
  ('exercise', 'long_trot', 'Long trot sets', '{"code": "long-trot", "group": "conditioning", "minutes": 20, "how": "Trot in sets (for example 3 sets of 5 minutes) with walk breaks. Add a minute a week."}'::jsonb, 27),
  ('exercise', 'lope_sets', 'Lope sets', '{"code": "lope-sets", "group": "conditioning", "minutes": 20, "how": "Lope in sets with walk breaks to build wind. Check breathing comes back down within 10 minutes."}'::jsonb, 28),
  ('exercise', 'trail_hack', 'Trail ride or hack out', '{"code": "trail-hack", "group": "conditioning", "minutes": 45, "how": "A relaxed ride out of the arena on varied ground. Good for the mind and the legs."}'::jsonb, 29),
  ('exercise', 'rest_turnout', 'Rest day with turnout', '{"code": "rest-turnout", "group": "conditioning", "minutes": 0, "how": "No riding. Turnout or a hand walk so the horse can move freely and recover."}'::jsonb, 30),
  ('exercise', 'rider_core', 'Rider core: plank and bridge', '{"code": "rider-core", "group": "rider", "minutes": 15, "how": "Three rounds: hold a plank for 30 seconds, then a bridge for 30 seconds, then rest a minute. Stop if anything hurts."}'::jsonb, 31),
  ('fitness_program', 'core', 'Core and balance', '{"why": "A steady core keeps you quiet in the saddle and helps you stay on when the horse moves suddenly.", "sessions": [{"day": 1, "title": "Core basics", "minutes": 15, "moves": ["Plank, 3 \u00d7 20\u201330 s", "Dead bug, 3 \u00d7 8 each side", "Bird dog, 3 \u00d7 8 each side", "Glute bridge, 3 \u00d7 12"]}, {"day": 2, "title": "Balance", "minutes": 15, "moves": ["Side plank, 3 \u00d7 20 s each side", "Single-leg stand, eyes closed, 3 \u00d7 30 s each leg", "Russian twist, 3 \u00d7 12", "Superman hold, 3 \u00d7 20 s"]}, {"day": 3, "title": "Core basics", "minutes": 15, "moves": ["Plank, 3 \u00d7 20\u201330 s", "Dead bug, 3 \u00d7 8 each side", "Bird dog, 3 \u00d7 8 each side", "Glute bridge, 3 \u00d7 12"]}, {"day": 4, "title": "Balance", "minutes": 18, "moves": ["Side plank, 3 \u00d7 20 s each side", "Single-leg stand, eyes closed, 3 \u00d7 30 s each leg", "Russian twist, 3 \u00d7 12", "Superman hold, 3 \u00d7 20 s"]}, {"day": 5, "title": "Core basics", "minutes": 18, "moves": ["Plank, 3 \u00d7 20\u201330 s", "Dead bug, 3 \u00d7 8 each side", "Bird dog, 3 \u00d7 8 each side", "Glute bridge, 3 \u00d7 12"]}, {"day": 6, "title": "Balance", "minutes": 18, "moves": ["Side plank, 3 \u00d7 20 s each side", "Single-leg stand, eyes closed, 3 \u00d7 30 s each leg", "Russian twist, 3 \u00d7 12", "Superman hold, 3 \u00d7 20 s"]}, {"day": 7, "title": "Core, longer holds", "minutes": 20, "moves": ["Plank, 3 \u00d7 40 s", "Dead bug, 3 \u00d7 8 each side", "Bird dog, 3 \u00d7 8 each side", "Glute bridge, 3 \u00d7 12"]}, {"day": 8, "title": "Balance", "minutes": 20, "moves": ["Side plank, 3 \u00d7 20 s each side", "Single-leg stand, eyes closed, 3 \u00d7 30 s each leg", "Russian twist, 3 \u00d7 12", "Superman hold, 3 \u00d7 20 s"]}, {"day": 9, "title": "Core, longer holds", "minutes": 20, "moves": ["Plank, 3 \u00d7 40 s", "Dead bug, 3 \u00d7 8 each side", "Bird dog, 3 \u00d7 8 each side", "Glute bridge, 3 \u00d7 12"]}, {"day": 10, "title": "Mixed core and balance", "minutes": 25, "moves": ["Plank, 3 \u00d7 20\u201330 s", "Dead bug, 3 \u00d7 8 each side", "Side plank, 3 \u00d7 20 s each side", "Single-leg stand, eyes closed, 3 \u00d7 30 s each leg"]}, {"day": 11, "title": "Balance", "minutes": 25, "moves": ["Side plank, 3 \u00d7 20 s each side", "Single-leg stand, eyes closed, 3 \u00d7 30 s each leg", "Russian twist, 3 \u00d7 12", "Superman hold, 3 \u00d7 20 s"]}, {"day": 12, "title": "Mixed core and balance", "minutes": 25, "moves": ["Bird dog, 3 \u00d7 8 each side", "Glute bridge, 3 \u00d7 12", "Russian twist, 3 \u00d7 12", "Superman hold, 3 \u00d7 20 s"]}]}'::jsonb, 0),
  ('fitness_program', 'legs', 'Leg strength', '{"why": "Strong legs and seat help you keep your position in two-point, through stops and over fences.", "sessions": [{"day": 1, "title": "Legs A", "minutes": 15, "moves": ["Bodyweight squat, 3 \u00d7 12", "Wall sit, 3 \u00d7 30 s", "Calf raise, 3 \u00d7 15", "Side-lying leg lift, 3 \u00d7 12 each side"]}, {"day": 2, "title": "Legs B", "minutes": 15, "moves": ["Reverse lunge, 3 \u00d7 8 each leg", "Sumo squat hold, 3 \u00d7 30 s", "Step-ups on a sturdy step, 3 \u00d7 10 each leg", "Clamshell, 3 \u00d7 15 each side"]}, {"day": 3, "title": "Legs A", "minutes": 15, "moves": ["Bodyweight squat, 3 \u00d7 12", "Wall sit, 3 \u00d7 30 s", "Calf raise, 3 \u00d7 15", "Side-lying leg lift, 3 \u00d7 12 each side"]}, {"day": 4, "title": "Legs B", "minutes": 18, "moves": ["Reverse lunge, 3 \u00d7 8 each leg", "Sumo squat hold, 3 \u00d7 30 s", "Step-ups on a sturdy step, 3 \u00d7 10 each leg", "Clamshell, 3 \u00d7 15 each side"]}, {"day": 5, "title": "Legs A", "minutes": 18, "moves": ["Bodyweight squat, 3 \u00d7 12", "Wall sit, 3 \u00d7 30 s", "Calf raise, 3 \u00d7 15", "Side-lying leg lift, 3 \u00d7 12 each side"]}, {"day": 6, "title": "Legs B", "minutes": 18, "moves": ["Reverse lunge, 3 \u00d7 8 each leg", "Sumo squat hold, 3 \u00d7 30 s", "Step-ups on a sturdy step, 3 \u00d7 10 each leg", "Clamshell, 3 \u00d7 15 each side"]}, {"day": 7, "title": "Legs A, longer", "minutes": 20, "moves": ["Bodyweight squat, 3 \u00d7 12", "Wall sit, 3 \u00d7 45 s", "Calf raise, 3 \u00d7 15", "Side-lying leg lift, 3 \u00d7 12 each side"]}, {"day": 8, "title": "Legs B", "minutes": 20, "moves": ["Reverse lunge, 3 \u00d7 8 each leg", "Sumo squat hold, 3 \u00d7 30 s", "Step-ups on a sturdy step, 3 \u00d7 10 each leg", "Clamshell, 3 \u00d7 15 each side"]}, {"day": 9, "title": "Legs A, longer", "minutes": 20, "moves": ["Bodyweight squat, 3 \u00d7 12", "Wall sit, 3 \u00d7 45 s", "Calf raise, 3 \u00d7 15", "Side-lying leg lift, 3 \u00d7 12 each side"]}, {"day": 10, "title": "Legs, full", "minutes": 25, "moves": ["Bodyweight squat, 3 \u00d7 12", "Wall sit, 3 \u00d7 30 s", "Calf raise, 3 \u00d7 15", "Side-lying leg lift, 3 \u00d7 12 each side", "Reverse lunge, 3 \u00d7 8 each leg", "Sumo squat hold, 3 \u00d7 30 s"]}, {"day": 11, "title": "Legs B", "minutes": 25, "moves": ["Reverse lunge, 3 \u00d7 8 each leg", "Sumo squat hold, 3 \u00d7 30 s", "Step-ups on a sturdy step, 3 \u00d7 10 each leg", "Clamshell, 3 \u00d7 15 each side"]}, {"day": 12, "title": "Legs, full", "minutes": 25, "moves": ["Reverse lunge, 3 \u00d7 8 each leg", "Sumo squat hold, 3 \u00d7 30 s", "Step-ups on a sturdy step, 3 \u00d7 10 each leg", "Clamshell, 3 \u00d7 15 each side", "Bodyweight squat, 3 \u00d7 12", "Wall sit, 3 \u00d7 30 s"]}]}'::jsonb, 1),
  ('fitness_program', 'cardio', 'Cardio for riders', '{"why": "Better wind means you ride the whole pattern, course or trail without tiring and losing position.", "sessions": [{"day": 1, "title": "Walk-jog intervals", "minutes": 20, "moves": ["5 min brisk walk warm-up", "Intervals: 1 min jog, 2 min walk \u00d7 5", "5 min easy walk", "Stretch hips and calves"]}, {"day": 2, "title": "Home cardio", "minutes": 15, "moves": ["5 min brisk walk warm-up", "Jumping jacks 30 s, march 30 s \u00d7 8", "Mountain climbers 20 s, rest 40 s \u00d7 5", "Stretch hips and back"]}, {"day": 3, "title": "Walk-jog intervals", "minutes": 20, "moves": ["5 min brisk walk warm-up", "Intervals: 1 min jog, 2 min walk \u00d7 5", "5 min easy walk", "Stretch hips and calves"]}, {"day": 4, "title": "Home cardio", "minutes": 18, "moves": ["5 min brisk walk warm-up", "Jumping jacks 30 s, march 30 s \u00d7 8", "Mountain climbers 20 s, rest 40 s \u00d7 5", "Stretch hips and back"]}, {"day": 5, "title": "Walk-jog intervals", "minutes": 22, "moves": ["5 min brisk walk warm-up", "Intervals: 1 min jog, 2 min walk \u00d7 6", "5 min easy walk", "Stretch hips and calves"]}, {"day": 6, "title": "Home cardio", "minutes": 18, "moves": ["5 min brisk walk warm-up", "Jumping jacks 30 s, march 30 s \u00d7 8", "Mountain climbers 20 s, rest 40 s \u00d7 5", "Stretch hips and back"]}, {"day": 7, "title": "Walk-jog intervals", "minutes": 25, "moves": ["5 min brisk walk warm-up", "Intervals: 2 min jog, 1 min walk \u00d7 6", "5 min easy walk", "Stretch hips and calves"]}, {"day": 8, "title": "Home cardio", "minutes": 20, "moves": ["5 min brisk walk warm-up", "Jumping jacks 30 s, march 30 s \u00d7 8", "Mountain climbers 20 s, rest 40 s \u00d7 5", "Stretch hips and back"]}, {"day": 9, "title": "Walk-jog intervals", "minutes": 25, "moves": ["5 min brisk walk warm-up", "Intervals: 2 min jog, 1 min walk \u00d7 6", "5 min easy walk", "Stretch hips and calves"]}, {"day": 10, "title": "Steady jog", "minutes": 25, "moves": ["5 min brisk walk warm-up", "15 min easy jog or bike", "5 min walk and stretch"]}, {"day": 11, "title": "Home cardio", "minutes": 22, "moves": ["5 min brisk walk warm-up", "Jumping jacks 30 s, march 30 s \u00d7 8", "Mountain climbers 20 s, rest 40 s \u00d7 5", "Stretch hips and back"]}, {"day": 12, "title": "Steady jog", "minutes": 30, "moves": ["5 min brisk walk warm-up", "20 min easy jog or bike", "5 min walk and stretch"]}]}'::jsonb, 2)
on conflict (user_id, list, key) do nothing;

-- A member can add only so many entries of their own.
create or replace function horsegpt.ride_lists_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is not null and (select count(*) from horsegpt.ride_lists l where l.user_id = new.user_id) >= horsegpt.setting_int('ride_lists_per_member', 200) then
    raise exception 'HG_LIST_LIMIT: % entries of your own at most', horsegpt.setting_int('ride_lists_per_member', 200) using errcode = '22023';
  end if;
  return new;
end $$;
create trigger ride_lists_limit before insert on horsegpt.ride_lists for each row execute function horsegpt.ride_lists_limit();

-- Admin changes a built-in entry, or adds one. Logged.
create or replace function horsegpt.ride_list_save(p_list text, p_key text, p_label text, p_detail jsonb, p_position integer, p_active boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_old jsonb; v_id uuid;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN: admins only' using errcode = '42501'; end if;
  select to_jsonb(l) into v_old from horsegpt.ride_lists l where l.user_id is null and l.list = p_list and l.key = p_key;
  insert into horsegpt.ride_lists (user_id, list, key, label, detail, position, active)
  values (null, p_list, p_key, p_label, coalesce(p_detail, '{}'::jsonb), coalesce(p_position, 0), coalesce(p_active, true))
  on conflict (user_id, list, key) do update set label = excluded.label, detail = excluded.detail, position = excluded.position, active = excluded.active
  returning id into v_id;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, before, after)
  values ((select auth.uid()), 'ride_list.save', 'ride_list', v_id::text, v_old, (select to_jsonb(l) from horsegpt.ride_lists l where l.id = v_id));
  return v_id;
end $$;

create table horsegpt.ride_prefs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  rest_days smallint check (rest_days between 0 and 7),
  visibility text check (visibility in ('public', 'members', 'team', 'private')),
  spoken boolean not null default true,
  spoken_every_m integer not null default 1609 check (spoken_every_m between 100 and 50000),
  battery_saver boolean not null default false,
  zone_lat double precision check (zone_lat between -90 and 90),
  zone_lng double precision check (zone_lng between -180 and 180),
  zone_m integer check (zone_m between 50 and 5000),
  pins text[] not null default '{}' check (cardinality(pins) <= 24),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((zone_lat is null) = (zone_lng is null) and (zone_lat is null) = (zone_m is null))
);
comment on table horsegpt.ride_prefs is 'How one member likes the riding app: rest days, who sees new rides, spoken updates, a hidden zone around home, pinned charts.';
alter table horsegpt.ride_prefs enable row level security;
alter table horsegpt.ride_prefs force row level security;
create policy ride_prefs_own on horsegpt.ride_prefs for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and horsegpt.is_member());
revoke all on horsegpt.ride_prefs from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.ride_prefs to authenticated;
grant all on horsegpt.ride_prefs to service_role;
create trigger ride_prefs_touch before update on horsegpt.ride_prefs for each row execute function horsegpt.touch_updated_at();
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('ride_prefs', 'id', '{id}', 'document_artifact', 'ride_prefs', null, null, 'user_id', 'created_by', true, true, 'How a member likes the riding app')
on conflict (home_table) do nothing;
create trigger ride_prefs_node after delete on horsegpt.ride_prefs for each row execute function core.sync_node_trigger();

revoke all on function horsegpt.ride_lists_limit(), horsegpt.ride_list_save(text, text, text, jsonb, integer, boolean) from public, anon, authenticated;
grant execute on function horsegpt.ride_list_save(text, text, text, jsonb, integer, boolean) to authenticated;
