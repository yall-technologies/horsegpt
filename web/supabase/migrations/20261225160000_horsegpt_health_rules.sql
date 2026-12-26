-- Every number, choice and switch Horse Health goes by, as Admin settings at their starting values. Three new kinds of record. Adds rows only.
-- Undo: supabase/undo/UNDO_20261225160000_horsegpt_health_rules.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('health_due_vaccine_days', '30'::jsonb, false, false, 'How many days ahead a vaccine shows as due soon.', 'integer', 1, 365, null, false, 'Days before a vaccine shows as due', 'Health', 'days'),
  ('health_due_coggins_days', '30'::jsonb, false, false, 'How many days ahead a Coggins test shows as due soon.', 'integer', 1, 365, null, false, 'Days before a Coggins shows as due', 'Health', 'days'),
  ('health_due_farrier_days', '7'::jsonb, false, false, 'How many days ahead a farrier visit shows as due soon.', 'integer', 1, 365, null, false, 'Days before the farrier shows as due', 'Health', 'days'),
  ('health_due_deworm_days', '14'::jsonb, false, false, 'How many days ahead deworming or an egg count shows as due soon.', 'integer', 1, 365, null, false, 'Days before deworming shows as due', 'Health', 'days'),
  ('health_due_dental_days', '30'::jsonb, false, false, 'How many days ahead dental work shows as due soon.', 'integer', 1, 365, null, false, 'Days before the dentist shows as due', 'Health', 'days'),
  ('health_due_other_days', '14'::jsonb, false, false, 'How many days ahead anything else on a horse''s record shows as due soon.', 'integer', 1, 365, null, false, 'Days before other care shows as due', 'Health', 'days'),
  ('horse_paper_soon_days', '30'::jsonb, false, false, 'How many days ahead a Coggins test, a health certificate or another paper with an end date shows as running out.', 'integer', 1, 365, null, false, 'Days before a paper shows as running out', 'Health', 'days'),
  ('health_paper_last_days', '14'::jsonb, false, false, 'How many days before a paper runs out the warning turns red.', 'integer', 1, 365, null, false, 'Days for the last paper warning', 'Health', 'days'),
  ('health_coggins_months', '12'::jsonb, false, false, 'Used when a state has no rule of its own on the health lists.', 'integer', 1, 24, null, false, 'Months a Coggins test is good for', 'Health', 'months'),
  ('health_certificate_days', '30'::jsonb, false, false, 'Used when a state has no rule of its own on the health lists.', 'integer', 1, 365, null, false, 'Days a health certificate is good for', 'Health', 'days'),
  ('health_passport_months', '6'::jsonb, false, false, 'Used to suggest the end date of an equine passport.', 'integer', 1, 24, null, false, 'Months an equine passport is good for', 'Health', 'months'),
  ('health_rule_stale_days', '180'::jsonb, false, false, 'A state''s travel rule that nobody checked for this long says so on the screen.', 'integer', 1, 1000, null, false, 'Days before a state rule needs a new look', 'Health', 'days'),
  ('health_egg_low', '200'::jsonb, false, false, 'Below this many eggs per gram a horse is a low shedder.', 'integer', 0, 5000, null, false, 'Egg count of a low shedder', 'Health', 'eggs per gram'),
  ('health_egg_high', '500'::jsonb, false, false, 'Above this many eggs per gram a horse is a high shedder.', 'integer', 0, 10000, null, false, 'Egg count of a high shedder', 'Health', 'eggs per gram'),
  ('health_egg_recheck_days', '14'::jsonb, false, false, 'When to test again after deworming, to see that the dewormer worked.', 'integer', 1, 90, null, false, 'Days until the egg count after deworming', 'Health', 'days'),
  ('health_egg_less_percent', '95'::jsonb, false, false, 'A smaller change than this between the count before and after deworming is flagged.', 'integer', 1, 100, null, false, 'Fewer eggs that show a dewormer worked', 'Health', 'percent'),
  ('health_refill_doses', '5'::jsonb, false, false, 'A medicine plan with this many doses or fewer left in the bottle says to get a refill.', 'integer', 0, 100, null, false, 'Doses left before a refill warning', 'Health', 'doses'),
  ('health_stages_max', '4'::jsonb, false, false, 'How many stages one medicine can have, such as daily at first and then weekly.', 'integer', 1, 10, null, false, 'Stages in one medicine plan', 'Health', 'stages'),
  ('health_share_hours', '72'::jsonb, false, false, 'The choice that is picked when somebody makes a link to a horse''s records.', 'integer', 1, 8760, null, false, 'Hours a share link lasts to start with', 'Health', 'hours'),
  ('health_shares_max', '20'::jsonb, false, false, 'How many links to horse records one member can have on at the same time.', 'integer', 1, 500, null, false, 'Links to records on at once', 'Health', 'links'),
  ('health_share_notes_max', '5'::jsonb, false, false, 'How many notes can be left through one link.', 'integer', 0, 100, null, false, 'Notes a vet can leave on one link', 'Health', 'notes'),
  ('health_asks_per_day', '10'::jsonb, false, false, 'How many times a day one member can ask owners to see a horse''s records.', 'integer', 1, 500, null, false, 'Asks to see records a day', 'Health', 'asks'),
  ('health_watch_days', '14'::jsonb, false, false, 'How long temperature checks run after a horse may have been near a sick one.', 'integer', 1, 90, null, false, 'Days to watch a horse after exposure', 'Health', 'days'),
  ('health_watch_checks', '2'::jsonb, false, false, 'How many temperature checks a day a watched horse gets.', 'integer', 1, 6, null, false, 'Temperature checks a day', 'Health', 'checks'),
  ('health_alert_miles', '150'::jsonb, false, false, 'An outbreak this close to the member''s barn shows as near. It needs a spot on the map for both.', 'integer', 1, 3000, null, false, 'Miles an outbreak counts as near', 'Health', 'miles'),
  ('health_alert_days', '60'::jsonb, false, false, 'How far back the health page looks for outbreaks.', 'integer', 1, 730, null, false, 'Days an outbreak shows on the health page', 'Health', 'days'),
  ('health_import_rows', '500'::jsonb, false, false, 'How many lines one file of old records can hold.', 'integer', 1, 5000, null, false, 'Lines in one record import', 'Health', 'lines'),
  ('health_records_shown', '50'::jsonb, false, false, 'How many records the health record list shows before the More button.', 'integer', 10, 500, null, false, 'Records shown at a time', 'Health', 'records'),
  ('health_share_choices', to_jsonb('1, 24, 72, 168, 720'::text), false, false, 'The choices for a link to a horse''s records, in hours, with commas between.', 'text', null, null, 200, false, 'How long a link can last', 'Health', 'hours'),
  ('health_access_choices', to_jsonb('30, 90, 365'::text), false, false, 'The choices an owner has when saying yes to somebody who asks to see records, in days, with commas between.', 'text', null, null, 200, false, 'How long access can last', 'Health', 'days')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'horse-health', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('health_due_vaccine_days', 'health_due_coggins_days', 'health_due_farrier_days', 'health_due_deworm_days', 'health_due_dental_days', 'health_due_other_days', 'horse_paper_soon_days', 'health_paper_last_days', 'health_coggins_months', 'health_certificate_days', 'health_passport_months', 'health_rule_stale_days', 'health_egg_low', 'health_egg_high', 'health_egg_recheck_days', 'health_egg_less_percent', 'health_refill_doses', 'health_stages_max', 'health_share_hours', 'health_shares_max', 'health_share_notes_max', 'health_asks_per_day', 'health_watch_days', 'health_watch_checks', 'health_alert_miles', 'health_alert_days', 'health_import_rows', 'health_records_shown', 'health_share_choices', 'health_access_choices')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('health_share_links', true, false, 'Links to a horse''s records for a vet, show office or buyer, with who opened them and notes back.'),
  ('health_ask_access', true, false, 'Lets a member ask to see a horse''s health records. The owner picks yes or no.'),
  ('health_open_groups', true, false, 'Lets an owner open medical records, medicine plans or papers to members or the public. Off keeps them with the owner''s own people.'),
  ('health_watch', true, false, 'Temperature checks after a horse may have been near a sick one.'),
  ('health_import', true, false, 'Brings in old health records from a spreadsheet file.')
on conflict (key) do nothing;
insert into horsegpt.care_record_kinds (kind, area_code, name) values
  ('surgery', 'health', 'Surgery'),
  ('lab_result', 'health', 'Lab result'),
  ('equine_passport', 'travel', 'Equine passport')
on conflict (kind) do nothing;
-- Who sees each group to start with. "Team" is how it already works: the owner, people the owner shares the horse with, and the barn that keeps it.
insert into horsegpt.visibility_defaults (key, label, applies_to, default_audience) values
  ('medical', 'Medical records', 'horse_field', 'team'),
  ('regimens', 'Medicine plans', 'horse_field', 'team'),
  ('feed', 'Feed plan', 'horse_field', 'team'),
  ('papers', 'Coggins and health papers', 'horse_field', 'team'),
  ('papers_badge', 'The "Papers current" badge', 'horse_field', 'public')
on conflict (key) do nothing;
