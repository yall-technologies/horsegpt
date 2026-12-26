-- Every number, list and switch the producer's office goes by, as Admin settings at their starting values. Adds rows only.
-- Undo: supabase/undo/UNDO_20261226010000_horsegpt_producer_rules.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('producer_draw_gap', '5'::jsonb, false, false, 'How far apart a draw keeps one rider''s horses to start with. The office can change it for each class.', 'integer', 1, 50, null, false, 'Runs between one rider''s horses', 'Producer office', 'runs'),
  ('producer_run_seconds', '60'::jsonb, false, false, 'The pace a draw starts with to work out ride times.', 'integer', 5, 3600, null, false, 'Seconds for each run', 'Producer office', 'seconds'),
  ('producer_drag_every', '10'::jsonb, false, false, 'How many runs between arena drags a draw starts with.', 'integer', 1, 500, null, false, 'Runs between drags', 'Producer office', 'runs'),
  ('producer_drag_minutes', '10'::jsonb, false, false, 'How long a drag takes when ride times are worked out.', 'integer', 1, 120, null, false, 'Minutes for a drag', 'Producer office', 'minutes'),
  ('producer_buddy_max', '3'::jsonb, false, false, 'How many entries the office can draw next to each other.', 'integer', 2, 20, null, false, 'Friends drawn together', 'Producer office', 'entries'),
  ('producer_short_go_top', '15'::jsonb, false, false, 'How many come back for the short go unless the office types another number.', 'integer', 1, 200, null, false, 'Riders in a short go', 'Producer office', 'riders'),
  ('producer_on_deck', '3'::jsonb, false, false, 'A rider gets a notice when this many runs are left before theirs, their own included.', 'integer', 1, 50, null, false, 'Runs ahead for "get ready"', 'Producer office', 'runs'),
  ('producer_announcer_runs', '6'::jsonb, false, false, 'How many riders ahead the announcer screen shows.', 'integer', 1, 50, null, false, 'Riders on the announcer screen', 'Producer office', 'riders'),
  ('producer_board_seconds', '10'::jsonb, false, false, 'How often the big-screen board reads the runs again.', 'integer', 3, 300, null, false, 'Seconds between board updates', 'Producer office', 'seconds'),
  ('producer_board_places', '5'::jsonb, false, false, 'How many places of each division the big-screen board shows.', 'integer', 1, 30, null, false, 'Places on the board', 'Producer office', 'places'),
  ('producer_penalty_seconds', '5'::jsonb, false, false, 'What one tap on the penalty button adds to a time. Check your association: some call a knocked barrel no time.', 'integer', 1, 60, null, false, 'Seconds for a penalty', 'Producer office', 'seconds'),
  ('producer_tax_dollars', '2000'::jsonb, false, false, 'People paid this much in a year show on the tax paperwork list.', 'integer', 1, 1000000, null, false, 'Paid in a year for the tax list', 'Producer office', 'dollars'),
  ('producer_unclaimed_days', '120'::jsonb, false, false, 'How long a check waits before it shows as unclaimed.', 'integer', 1, 3650, null, false, 'Days until a check is unclaimed', 'Producer office', 'days'),
  ('producer_blasts_per_day', '10'::jsonb, false, false, 'How many notices one event can send its riders a day.', 'integer', 1, 200, null, false, 'Notices to riders a day', 'Producer office', 'notices'),
  ('producer_thanks_days', '7'::jsonb, false, false, 'How many days after an event people can write a thank-you note.', 'integer', 1, 90, null, false, 'Days to say thanks', 'Producer office', 'days'),
  ('producer_series_best', '10'::jsonb, false, false, 'How many best shows count toward a new series unless the producer picks another number.', 'integer', 1, 200, null, false, 'Shows that count in a series', 'Producer office', 'shows'),
  ('producer_scratch_reasons', to_jsonb('Vet; Horse sore; Rider hurt; Hauling trouble; Weather; Changed plans'::text), false, false, 'The reasons the office can tap when someone scratches. Separate them with semicolons.', 'text', null, null, 600, false, 'Scratch reasons', 'Producer office', null),
  ('producer_award_types', to_jsonb('Buckle; Saddle; High point; Year-end champion; Reserve champion; Fast time; Sportsmanship; Youth; Senior; Other'::text), false, false, 'The kinds of awards a producer can record. Separate them with semicolons.', 'text', null, null, 600, false, 'Kinds of awards', 'Producer office', null),
  ('producer_slot_kinds', to_jsonb('Class sponsor; Buckle; Arena banner; Arena drag; Added money; Entry fees; Stall barn; Announcer read; Other'::text), false, false, 'What a producer can offer sponsors. Separate them with semicolons.', 'text', null, null, 600, false, 'Kinds of sponsor spots', 'Producer office', null),
  ('producer_flyer_office_line', to_jsonb('More than {n}% of the entry fee goes to the office.'::text), false, false, 'The line a flyer must carry when the office keeps more than the association allows without saying so. {n} is the percent.', 'text', null, null, 200, false, 'Flyer line about the office charge', 'Producer office', null),
  ('producer_rights_statement', to_jsonb('I have the right to share these results, and the riders agreed to have them published when they entered.'::text), false, false, 'What a producer signs before a results sheet goes public.', 'text', null, null, 1000, false, 'Results rights statement', 'Producer office', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'producer-office', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.category = 'Producer office'
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('producer_draw_notices', true, false, 'The office can tell riders in the app that the draw is up.'),
  ('producer_on_deck_notices', true, false, 'Riders get a notice in the app when they are close to up.'),
  ('producer_blasts', true, false, 'The office can send a notice in the app to everyone entered. A linked parent gets a copy of what goes to a child.'),
  ('producer_sponsor_board', true, false, 'Shows events looking for sponsors, and lets members ask for a spot. No money moves in the app.'),
  ('producer_sponsor_offers', true, false, 'Sponsors can give people at an event an offer to claim.'),
  ('producer_thanks', true, false, 'People who were at an event can write a thank-you note afterwards.'),
  ('producer_ai_tools', false, false, 'The AI can read a class, its draw and its payout for the show office. Off until it passes a real AI answer test.')
on conflict (key) do nothing;
