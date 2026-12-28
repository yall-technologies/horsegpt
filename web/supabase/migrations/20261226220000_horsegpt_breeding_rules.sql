-- Breeding: the day counts, windows, limits and switches of the Breeding app as Admin settings. Additive, changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261226220000_horsegpt_breeding_rules.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('gestation_early_days', '320'::jsonb, false, true, 'Days after breeding when a foal can normally come. The normal range starts here.', 'integer', 280, 340, null, false, 'Earliest normal foaling day', 'Breeding', 'days'),
  ('gestation_late_days', '370'::jsonb, false, true, 'Days after breeding when the screen says to call the vet.', 'integer', 340, 420, null, false, 'Latest normal foaling day', 'Breeding', 'days'),
  ('breeding_check_days', '"14, 30, 45, 60"'::jsonb, false, true, 'Days after breeding when a pregnancy check is planned, with commas between.', 'text', null, null, 80, false, 'Pregnancy check days', 'Breeding', null),
  ('breeding_shot_days', '"150, 210, 270"'::jsonb, false, true, 'Days after breeding when the pregnant mare''s shots are planned, with commas between.', 'text', null, null, 80, false, 'Pregnant mare shot days', 'Breeding', null),
  ('breeding_pre_foal_shot_days', '35'::jsonb, false, true, 'Days before the due date when the pre-foaling shots are planned.', 'integer', 7, 90, null, false, 'Pre-foaling shots before due', 'Breeding', 'days'),
  ('heat_cycle_days', '21'::jsonb, false, true, 'Days from one heat to the next, used until a mare has two heats logged.', 'integer', 14, 35, null, false, 'Heat cycle', 'Breeding', 'days'),
  ('heat_length_days', '5'::jsonb, false, true, 'Days a heat usually lasts.', 'integer', 2, 12, null, false, 'Heat length', 'Breeding', 'days'),
  ('foal_watch_days', '30'::jsonb, false, true, 'Days before the due date when a mare moves onto foal watch.', 'integer', 7, 90, null, false, 'Foal watch starts before due', 'Breeding', 'days'),
  ('foal_stand_minutes', '60'::jsonb, false, true, 'Minutes after birth by which a foal should stand.', 'integer', 15, 360, null, false, 'Foal standing', 'Breeding', 'minutes'),
  ('foal_nurse_minutes', '120'::jsonb, false, true, 'Minutes after birth by which a foal should nurse.', 'integer', 30, 720, null, false, 'Foal nursing', 'Breeding', 'minutes'),
  ('foal_placenta_minutes', '180'::jsonb, false, true, 'Minutes after birth by which the placenta should be out.', 'integer', 30, 720, null, false, 'Placenta out', 'Breeding', 'minutes'),
  ('foal_sensor_quiet_minutes', '10'::jsonb, false, true, 'Minutes without a word from a foaling alarm or camera before the screen says it has gone quiet.', 'integer', 1, 240, null, false, 'Foaling alarm gone quiet', 'Breeding', 'minutes'),
  ('foal_alarms_on', 'true'::jsonb, false, true, 'On: a foaling alarm tells everybody on a mare''s watch team at once, inside the app.', 'boolean', null, null, null, false, 'Foaling alarms', 'Breeding', null),
  ('foal_sensors_on', 'true'::jsonb, false, true, 'On: a mare''s foaling alarm or camera can raise the alarm through her private address.', 'boolean', null, null, null, false, 'Foaling alarm devices', 'Breeding', null),
  ('foal_sensor_calls_per_hour', '240'::jsonb, false, true, 'How many times one device can call in an hour.', 'integer', 10, 3600, null, false, 'Device calls an hour', 'Breeding', 'calls'),
  ('foal_alarm_rest_minutes', '5'::jsonb, false, true, 'Minutes after somebody ends an alarm before a foaling device can ring everyone again. A person can always ring at once.', 'integer', 0, 60, null, false, 'Quiet after an alarm ends', 'Breeding', 'minutes'),
  ('foal_team_max', '20'::jsonb, false, true, 'How many people can be on one mare''s foal watch team.', 'integer', 1, 200, null, false, 'People on a foal watch', 'Breeding', 'people'),
  ('booking_reply_hours', '24'::jsonb, false, true, 'Hours a stallion''s side has to answer a booking request before it shows as late.', 'integer', 1, 336, null, false, 'Booking reply time', 'Breeding', 'hours'),
  ('booking_instant_on', 'true'::jsonb, false, true, 'On: a stallion''s side can let requests be accepted by themselves while places are left.', 'boolean', null, null, null, false, 'Instant booking', 'Breeding', null),
  ('breeding_contracts_on', 'true'::jsonb, false, true, 'On: breeding contracts can be sent and signed in the app.', 'boolean', null, null, null, false, 'Breeding contracts', 'Breeding', null),
  ('breeding_contract_days', '2'::jsonb, false, true, 'Days a sent contract waits before both sides see it as late.', 'integer', 1, 60, null, false, 'Contract waiting', 'Breeding', 'days'),
  ('semen_cutoff_hour', '10'::jsonb, false, true, 'Hour of the day a semen order has to be in by, until the stallion''s side sets its own.', 'integer', 0, 23, null, false, 'Semen order cut-off', 'Breeding', 'o''clock'),
  ('semen_orders_open_max', '20'::jsonb, false, true, 'How many semen orders one member can have open.', 'integer', 1, 500, null, false, 'Open semen orders', 'Breeding', 'orders'),
  ('semen_low_doses', '10'::jsonb, false, true, 'Frozen doses left when a stallion''s stock shows as low.', 'integer', 0, 10000, null, false, 'Frozen stock is low', 'Breeding', 'doses'),
  ('container_back_days', '7'::jsonb, false, true, 'Days after a semen order arrives when its container should be back.', 'integer', 1, 90, null, false, 'Container due back', 'Breeding', 'days'),
  ('stallions_featured_on', 'true'::jsonb, false, true, 'On: the directory shows a few stallions first, a new set each day. Nobody pays for it.', 'boolean', null, null, null, false, 'Stallions of the day', 'Breeding', null),
  ('stallions_featured', '6'::jsonb, false, true, 'How many stallions are shown first each day.', 'integer', 1, 24, null, false, 'Stallions of the day, how many', 'Breeding', 'stallions'),
  ('offspring_wall_first', '6'::jsonb, false, true, 'Posts on one page of an offspring wall.', 'integer', 1, 24, null, false, 'Offspring wall posts', 'Breeding', 'posts'),
  ('offspring_event_miles', '100'::jsonb, false, true, 'Miles from an offspring''s home for an event to count as near.', 'integer', 10, 1000, null, false, 'Events near offspring', 'Breeding', 'miles'),
  ('offspring_event_days', '60'::jsonb, false, true, 'Days ahead for events near offspring.', 'integer', 7, 365, null, false, 'Events near offspring, ahead', 'Breeding', 'days'),
  ('incentive_days_ahead', '120'::jsonb, false, true, 'Days ahead for incentive deadlines on a stallion''s page and a horse''s page.', 'integer', 7, 730, null, false, 'Incentive deadlines, ahead', 'Breeding', 'days'),
  ('incentive_soon_days', '30'::jsonb, false, true, 'Days before an incentive deadline when it is marked as soon.', 'integer', 1, 180, null, false, 'Incentive deadline is soon', 'Breeding', 'days'),
  ('nick_least_foals', '3'::jsonb, false, true, 'Foals with results a cross needs before its record is shown.', 'integer', 1, 100, null, false, 'Foals needed for a cross record', 'Breeding', 'foals'),
  ('breeding_match_shown', '12'::jsonb, false, true, 'Stallions listed for a mare.', 'integer', 3, 50, null, false, 'Stallions suggested for a mare', 'Breeding', 'stallions'),
  ('breeding_match_coi', '6'::jsonb, false, true, 'Foal inbreeding percent above which a match is marked down.', 'integer', 0, 50, null, false, 'Inbreeding to watch in a match', 'Breeding', 'percent'),
  ('breeding_import_rows', '200'::jsonb, false, true, 'Lines one uploaded breeding report can hold.', 'integer', 1, 2000, null, false, 'Lines in an uploaded report', 'Breeding', 'lines'),
  ('breeding_contract_starter', to_jsonb('BREEDING CONTRACT

1. The booking. The mare named above is booked to the stallion named above for the season shown.
2. The fees. The stud fee, booking fee and any collection or shipping costs are listed above, with who pays them and when.
3. Live foal. If a live foal guarantee is shown above, a foal that stands and nurses counts as a live foal. If there is no live foal, the mare owner can breed the same mare again the next season with no new stud fee. Tell the stallion''s side in writing within 30 days, with a vet''s note.
4. The mare. She arrives or is bred in good health, with the tests the stallion''s side asks for.
5. Breeder''s certificate. It is given after the foal is born and all fees are paid.
6. Risk. Each side cares for its own horse and carries its own insurance.

This is a starting point, not legal advice. Change it to fit your business and have your attorney read it.'::text), false, true, 'The wording a new breeding contract starts from. Each stallion''s side changes it to its own.', 'text', null, null, 6000, false, 'Contract starting words', 'Breeding', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'breeding-stallions', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else '{}'::jsonb end,
       s.unit, s.label, s.description, 'medium'
  from horsegpt.system_settings s
 where s.category = 'Breeding' and s.key <> 'gestation_days' and s.key <> 'stallion_bookings_per_day'
on conflict (key) do nothing;

-- The one number the board needs. Members can't read settings by name (setting_int is server side only), so it gets its own door.
create or replace function horsegpt.breeding_due_days()
returns integer language sql stable security definer set search_path = '' as $$
  select horsegpt.setting_int('gestation_days', 340);
$$;
revoke all on function horsegpt.breeding_due_days() from public, anon, authenticated;
grant execute on function horsegpt.breeding_due_days() to authenticated;

-- The due date on the board follows the Admin setting instead of a fixed 340. Nothing else in it changes.
create or replace function horsegpt.breeding_board(p_season_year integer default null)
returns table (id uuid, side text, season_year integer, mare_animal_id uuid, mare_name text, stallion_animal_id uuid, stallion_name text, method text, status text, last_bred_on date, due_on date, days_to_due integer,
  last_check_on date, last_check_kind text, next_check_due date, recipient_name text, fee_cents bigint, fee_paid_cents bigint, contract_id uuid, foaled_on date, foal_animal_id uuid, foal_sex text, foal_color text)
language sql stable set search_path = '' as $$
  select b.id,
         case when b.mare_animal_id is not null and horsegpt.can_edit_animal(b.mare_animal_id) then 'mare'
              when b.stallion_animal_id is not null and (horsegpt.can_edit_animal(b.stallion_animal_id)
                   or horsegpt.has_animal_tie(b.stallion_animal_id, array['stallion_manager', 'standing_location'])) then 'stallion'
              else 'mare' end,
         b.season_year, b.mare_animal_id, coalesce(m.name, b.mare_name), b.stallion_animal_id, coalesce(s.name, b.stallion_name),
         b.method, b.status, lb.d,
         coalesce(b.due_on, lb.d + g.days),
         (coalesce(b.due_on, lb.d + g.days) - current_date)::int,
         chk.occurred_on, chk.kind, chk.next_due_on,
         b.recipient_name, b.fee_cents, b.fee_paid_cents, b.contract_id, b.foaled_on, b.foal_animal_id, b.foal_sex, b.foal_color
  from horsegpt.breedings b
  cross join (select horsegpt.breeding_due_days() as days) g
  left join horsegpt.animals m on m.id = b.mare_animal_id
  left join horsegpt.animals s on s.id = b.stallion_animal_id
  left join lateral (select max(x) d from unnest(b.bred_dates) x) lb on true
  left join lateral (
    select r.occurred_on, r.kind, r.next_due_on from horsegpt.care_records r
    where r.animal_id = coalesce(b.recipient_animal_id, b.mare_animal_id) and r.area_code = 'breeding'
      and r.kind in ('ultrasound', 'pregnancy_check', 'heat_cycle', 'breeding')
      and r.occurred_on >= make_date(b.season_year - 1, 1, 1)
    order by r.occurred_on desc limit 1) chk on true
  where horsegpt.is_member() and b.season_year = coalesce(p_season_year, extract(year from now())::int)
    and b.status <> 'cancelled'
  order by coalesce(b.due_on, lb.d + g.days) nulls last, b.created_at
  limit 500;
$$;
