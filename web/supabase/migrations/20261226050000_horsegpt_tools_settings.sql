-- Tools: the numbers behind the calculators and the arena checks become Admin settings, each from a named published source.
-- Also one small reader, so a member who never saved their units gets the Admin default. Additive: changes no saved row.
-- Undo: supabase/undo/UNDO_20261226050000_horsegpt_tools_settings.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('tools_hay_min_pct', '1.5'::jsonb, false, true, 'The hay calculator warns not to feed less forage than this. University of Minnesota Extension and NRC 2007.', 'number', 0.5, 4, null, false, 'Hay: least a day', 'Tools', '% body weight'),
  ('tools_hay_usual_pct', '2'::jsonb, false, true, 'The hay calculator starts here.', 'number', 0.5, 4, null, false, 'Hay: usual a day', 'Tools', '% body weight'),
  ('tools_hay_max_pct', '2.5'::jsonb, false, true, 'The top of the usual range on the hay calculator.', 'number', 0.5, 4, null, false, 'Hay: most a day', 'Tools', '% body weight'),
  ('tools_foal_early_days', '320'::jsonb, false, true, 'The first day of the normal foaling window, counted from the first breeding. The usual length is the Breeding setting gestation_days.', 'integer', 280, 340, null, false, 'Foaling: early', 'Tools', 'days'),
  ('tools_foal_late_days', '370'::jsonb, false, true, 'The last day of the normal foaling window, counted from the last breeding.', 'integer', 340, 420, null, false, 'Foaling: late', 'Tools', 'days'),
  ('tools_tow_tight_pct', '90'::jsonb, false, true, 'The trailer check says the load is close to the limit from this share of the truck''s rating.', 'number', 50, 100, null, false, 'Towing: warn from', 'Tools', '% of rating'),
  ('tools_tape_error_lb', '100'::jsonb, false, true, 'The weight calculator says a tape can be off by this much either way. eXtension HorseQuest.', 'number', 1, 500, null, false, 'Weight tape: how far off', 'Tools', 'pounds'),
  ('tools_sand_lb_ft3', '97'::jsonb, false, true, 'The arena footing calculator starts here. Engineering ToolBox: dry 97, wet 119.', 'number', 40, 200, null, false, 'Footing: weight of dry sand', 'Tools', 'lb per cu ft'),
  ('tools_stride_horse_ft', '12'::jsonb, false, true, 'Canter stride used for course distances. USHJA.', 'number', 6, 20, null, false, 'Stride: horse', 'Tools', 'feet'),
  ('tools_stride_large_pony_ft', '11'::jsonb, false, true, 'Canter stride used for course distances. Ohio 4-H.', 'number', 5, 20, null, false, 'Stride: large pony', 'Tools', 'feet'),
  ('tools_stride_medium_pony_ft', '10'::jsonb, false, true, 'Canter stride used for course distances. Ohio 4-H.', 'number', 5, 20, null, false, 'Stride: medium pony', 'Tools', 'feet'),
  ('tools_stride_small_pony_ft', '9'::jsonb, false, true, 'Canter stride used for course distances. Ohio 4-H.', 'number', 4, 20, null, false, 'Stride: small pony', 'Tools', 'feet'),
  ('tools_stride_land_takeoff_ft', '12'::jsonb, false, true, 'Room taken off a line for landing and take-off together. USHJA.', 'number', 0, 30, null, false, 'Stride: landing and take-off', 'Tools', 'feet'),
  ('tools_stride_close_ft', '1.5'::jsonb, false, true, 'A line this close to the standard distance rides as normal.', 'number', 0.1, 5, null, false, 'Stride: close enough', 'Tools', 'feet'),
  ('tools_layouts_max', '200'::jsonb, false, true, 'The most arena and course layouts one member can keep.', 'integer', 1, 1000, null, false, 'Arena layouts per member', 'Tools', 'layouts'),
  ('tools_runs_max', '500'::jsonb, false, true, 'The most saved runs the run log reads at once, newest first.', 'integer', 10, 5000, null, false, 'Runs shown', 'Tools', 'runs'),
  ('tools_water_rest', '"0.6, 0.8"'::jsonb, false, true, 'US gallons a day for each 100 lb of horse, low and high, with a comma. NRC 2007.', 'text', null, null, 60, false, 'Water: cool, resting', 'Tools', null),
  ('tools_water_warm', '"1, 1.4"'::jsonb, false, true, 'US gallons a day for each 100 lb of horse, low and high, with a comma. NRC 2007.', 'text', null, null, 60, false, 'Water: hot day or moderate work', 'Tools', null),
  ('tools_water_hard', '"1.9, 2.4"'::jsonb, false, true, 'US gallons a day for each 100 lb of horse, low and high, with a comma. NRC 2007.', 'text', null, null, 60, false, 'Water: work in the heat', 'Tools', null),
  ('tools_water_cold', '"1, 1.3"'::jsonb, false, true, 'US gallons a day for each 100 lb of horse, low and high, with a comma. NRC 2007.', 'text', null, null, 60, false, 'Water: below 0 °F', 'Tools', null),
  ('tools_water_pregnant', '"0.7, 0.9"'::jsonb, false, true, 'US gallons a day for each 100 lb of horse, low and high, with a comma. NRC 2007.', 'text', null, null, 60, false, 'Water: pregnant mare', 'Tools', null),
  ('tools_water_nursing', '"1.4, 2.1"'::jsonb, false, true, 'US gallons a day for each 100 lb of horse, low and high, with a comma. NRC 2007.', 'text', null, null, 60, false, 'Water: nursing mare', 'Tools', null),
  ('tools_tongue_bumper_pct', '"10, 15"'::jsonb, false, true, 'Percent of the loaded trailer that sits on the truck, low and high, with a comma. AQHA.', 'text', null, null, 60, false, 'Tongue weight: bumper pull', 'Tools', null),
  ('tools_tongue_gooseneck_pct', '"20, 25"'::jsonb, false, true, 'Percent of the loaded trailer that sits on the truck, low and high, with a comma. AQHA says about 25.', 'text', null, null, 60, false, 'Pin weight: gooseneck', 'Tools', null),
  ('tools_poles_walk_ft', '"2.5, 3.25"'::jsonb, false, true, 'Feet between poles for a horse, low and high, with a comma. USHJA.', 'text', null, null, 60, false, 'Ground poles: walk', 'Tools', null),
  ('tools_poles_trot_ft', '"4, 4.75"'::jsonb, false, true, 'Feet between poles for a horse, low and high, with a comma. USHJA.', 'text', null, null, 60, false, 'Ground poles: trot', 'Tools', null),
  ('tools_poles_canter_ft', '"9, 11"'::jsonb, false, true, 'Feet between poles for a horse, low and high, with a comma. Horse Illustrated.', 'text', null, null, 60, false, 'Ground poles: canter', 'Tools', null),
  ('tools_split_3d', '"1, 1"'::jsonb, false, true, 'Seconds from each division to the next, 2 numbers with commas. NBHA.', 'text', null, null, 60, false, '3D split', 'Tools', null),
  ('tools_split_4d', '"0.5, 0.5, 0.5"'::jsonb, false, true, 'Seconds from each division to the next, 3 numbers with commas. NBHA; some races use a full second for the last.', 'text', null, null, 60, false, '4D split', 'Tools', null),
  ('tools_split_5d', '"0.5, 0.5, 0.5, 0.5"'::jsonb, false, true, 'Seconds from each division to the next, 4 numbers with commas. NBHA.', 'text', null, null, 60, false, '5D split', 'Tools', null),
  ('tools_barrels_wpra_ft', '"18, 25, 70, 0"'::jsonb, false, true, 'Least feet, with commas: side fence, back fence, room to stop, start line to first barrel. 0 is no rule. WPRA rulebook 12.11.1.', 'text', null, null, 60, false, 'Barrel pattern: WPRA room', 'Tools', null),
  ('tools_barrels_nbha_ft', '"15, 30, 0, 30"'::jsonb, false, true, 'Least feet, with commas: side fence, back fence, room to stop, start line to first barrel. 0 is no rule. NBHA rules.', 'text', null, null, 60, false, 'Barrel pattern: NBHA room', 'Tools', null),
  ('tools_nbha_share_3d', '"50, 30, 20"'::jsonb, false, true, 'Percent of the jackpot for each division, with commas, adding up to 100.', 'text', null, null, 60, false, 'NBHA 3D shares', 'Tools', null),
  ('tools_nbha_share_4d', '"35, 30, 20, 15"'::jsonb, false, true, 'Percent of the jackpot for each division, with commas, adding up to 100.', 'text', null, null, 60, false, 'NBHA 4D shares', 'Tools', null),
  ('tools_nbha_share_5d', '"30, 25, 20, 15, 10"'::jsonb, false, true, 'Percent of the jackpot for each division, with commas, adding up to 100.', 'text', null, null, 60, false, 'NBHA 5D shares', 'Tools', null),
  ('tools_nbha_places_3d', '"10 = 100; 15 = 60, 40; 30 = 50, 30, 20; 60 = 40, 30, 20, 10; 90 = 30, 25, 20, 15, 10; 120 = 28, 22, 18, 14, 10, 8; 150 = 26, 20, 15, 12, 10, 9, 8; 180 = 24, 18, 15, 12, 10, 8, 7, 6; 210 = 22, 16, 14, 12, 10, 8, 7, 6, 5; more = 20, 15, 13, 11, 10, 8, 6.5, 6, 5.5, 5"'::jsonb, false, true, 'Up to this many entries = the percent for each place. Bands split by ; and the last one starts with more. Each adds up to 100.', 'text', null, null, 1000, false, 'NBHA 3D places paid', 'Tools', null),
  ('tools_nbha_places_4d', '"12 = 100; 20 = 60, 40; 40 = 50, 30, 20; 80 = 40, 30, 20, 10; 120 = 30, 25, 20, 15, 10; 160 = 28, 22, 18, 14, 10, 8; 200 = 26, 20, 15, 12, 10, 9, 8; more = 24, 18, 15, 12, 10, 8, 7, 6"'::jsonb, false, true, 'Up to this many entries = the percent for each place. Bands split by ; and the last one starts with more. Each adds up to 100.', 'text', null, null, 1000, false, 'NBHA 4D places paid', 'Tools', null),
  ('tools_default_units', '"us"'::jsonb, false, true, 'us or metric: what a member sees until they save a choice of their own.', 'text', null, null, 10, false, 'Units to start with', 'Tools', null),
  ('tools_stall_qr', '"on"'::jsonb, false, true, 'on or off. Off takes the QR code off every stall card.', 'text', null, null, 10, false, 'QR code on stall cards', 'Tools', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'tools', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.category = 'Tools' and left(s.key, 6) = 'tools_'
on conflict (key) do nothing;

-- The caller's saved units, or null when they never saved any settings. settings_get() answers 'us' for both.
create function horsegpt.units_saved() returns text
language sql stable security definer set search_path to '' as $$
  select s.units from horsegpt_lockbox.user_settings s where s.link_id = horsegpt_lockbox.my_link();
$$;
comment on function horsegpt.units_saved() is 'The signed-in member''s own saved units (us or metric), or null.';
revoke all on function horsegpt.units_saved() from public, anon;
grant execute on function horsegpt.units_saved() to authenticated;
