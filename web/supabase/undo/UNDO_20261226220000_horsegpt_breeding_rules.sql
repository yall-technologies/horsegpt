-- Undo of 20261226220000_horsegpt_breeding_rules.sql. Take the screens back first: they read this. The Admin values go back to the fixed ones in the code.
CREATE OR REPLACE FUNCTION horsegpt.breeding_board(p_season_year integer DEFAULT NULL::integer) RETURNS TABLE(id uuid, side text, season_year integer, mare_animal_id uuid, mare_name text, stallion_animal_id uuid, stallion_name text, method text, status text, last_bred_on date, due_on date, days_to_due integer, last_check_on date, last_check_kind text, next_check_due date, recipient_name text, fee_cents bigint, fee_paid_cents bigint, contract_id uuid, foaled_on date, foal_animal_id uuid, foal_sex text, foal_color text)
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select b.id,
         case when b.mare_animal_id is not null and horsegpt.can_edit_animal(b.mare_animal_id) then 'mare'
              when b.stallion_animal_id is not null and (horsegpt.can_edit_animal(b.stallion_animal_id)
                   or horsegpt.has_animal_tie(b.stallion_animal_id, array['stallion_manager', 'standing_location'])) then 'stallion'
              else 'mare' end,
         b.season_year, b.mare_animal_id, coalesce(m.name, b.mare_name), b.stallion_animal_id, coalesce(s.name, b.stallion_name),
         b.method, b.status, lb.d,
         coalesce(b.due_on, lb.d + 340),
         (coalesce(b.due_on, lb.d + 340) - current_date)::int,
         chk.occurred_on, chk.kind, chk.next_due_on,
         b.recipient_name, b.fee_cents, b.fee_paid_cents, b.contract_id, b.foaled_on, b.foal_animal_id, b.foal_sex, b.foal_color
  from horsegpt.breedings b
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
  order by coalesce(b.due_on, lb.d + 340) nulls last, b.created_at
  limit 500;
$$;
drop function if exists horsegpt.breeding_due_days();
delete from horsegpt.setting_definitions where key in ('gestation_early_days', 'gestation_late_days', 'breeding_check_days', 'breeding_shot_days', 'breeding_pre_foal_shot_days', 'heat_cycle_days', 'heat_length_days', 'foal_watch_days', 'foal_stand_minutes', 'foal_nurse_minutes', 'foal_placenta_minutes', 'foal_sensor_quiet_minutes', 'foal_alarms_on', 'foal_sensors_on', 'foal_sensor_calls_per_hour', 'foal_alarm_rest_minutes', 'foal_team_max', 'booking_reply_hours', 'booking_instant_on', 'breeding_contracts_on', 'breeding_contract_days', 'semen_cutoff_hour', 'semen_orders_open_max', 'semen_low_doses', 'container_back_days', 'stallions_featured_on', 'stallions_featured', 'offspring_wall_first', 'offspring_event_miles', 'offspring_event_days', 'incentive_days_ahead', 'incentive_soon_days', 'nick_least_foals', 'breeding_match_shown', 'breeding_match_coi', 'breeding_import_rows', 'breeding_contract_starter');
delete from horsegpt.system_settings where key in ('gestation_early_days', 'gestation_late_days', 'breeding_check_days', 'breeding_shot_days', 'breeding_pre_foal_shot_days', 'heat_cycle_days', 'heat_length_days', 'foal_watch_days', 'foal_stand_minutes', 'foal_nurse_minutes', 'foal_placenta_minutes', 'foal_sensor_quiet_minutes', 'foal_alarms_on', 'foal_sensors_on', 'foal_sensor_calls_per_hour', 'foal_alarm_rest_minutes', 'foal_team_max', 'booking_reply_hours', 'booking_instant_on', 'breeding_contracts_on', 'breeding_contract_days', 'semen_cutoff_hour', 'semen_orders_open_max', 'semen_low_doses', 'container_back_days', 'stallions_featured_on', 'stallions_featured', 'offspring_wall_first', 'offspring_event_miles', 'offspring_event_days', 'incentive_days_ahead', 'incentive_soon_days', 'nick_least_foals', 'breeding_match_shown', 'breeding_match_coi', 'breeding_import_rows', 'breeding_contract_starter');
