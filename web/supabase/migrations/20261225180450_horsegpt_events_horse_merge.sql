-- Events and Entries with My Horses: when an owner puts two copies of a horse together, entries they wrote down themselves for shows
-- outside HorseGPT go with the horse, and come back if it is taken apart. A copy still in line for a full class stops the merge, the
-- same as a copy that is entered in a show. One line added to each function, the rest is unchanged. Changes no saved row.
-- If another file with these functions goes live first (Horse Health has one), start again from its text and add the same three lines.
-- Undo: web/supabase/undo/UNDO_20261225180450_horsegpt_events_horse_merge.sql
create or replace function horsegpt.horse_merge_lines(p_animal uuid)
returns table (place int, home text, line uuid) language sql stable security definer set search_path = '' as $$
  select 0, 'animal_photos', x.id from horsegpt.animal_photos x where x.animal_id = p_animal
  union all select 1, 'animal_parentage', x.row_uuid from horsegpt.animal_parentage x where x.animal_id = p_animal
  union all select 2, 'animal_parentage.parent_animal_id', x.row_uuid from horsegpt.animal_parentage x where x.parent_animal_id = p_animal
  union all select 3, 'calendar_event_animals', x.row_uuid from horsegpt.calendar_event_animals x where x.animal_id = p_animal
  union all select 4, 'calendar_events', x.id from horsegpt.calendar_events x where x.animal_id = p_animal
  union all select 5, 'care_records', x.id from horsegpt.care_records x where x.animal_id = p_animal
  union all select 6, 'equipment', x.id from horsegpt.equipment x where x.animal_id = p_animal
  union all select 7, 'expense_splits', x.row_uuid from horsegpt.expense_splits x where x.animal_id = p_animal
  union all select 8, 'expenses', x.id from horsegpt.expenses x where x.animal_id = p_animal
  union all select 9, 'feed_plans', x.id from horsegpt.feed_plans x where x.animal_id = p_animal
  union all select 10, 'goals', x.id from horsegpt.goals x where x.animal_id = p_animal
  union all select 11, 'horse_dna_tests', x.id from horsegpt.horse_dna_tests x where x.animal_id = p_animal
  union all select 12, 'horse_heights', x.id from horsegpt.horse_heights x where x.animal_id = p_animal
  union all select 13, 'horse_id_photos', x.id from horsegpt.horse_id_photos x where x.animal_id = p_animal
  union all select 14, 'horse_life', x.id from horsegpt.horse_life x where x.animal_id = p_animal
  union all select 15, 'horse_list_items', x.id from horsegpt.horse_list_items x where x.animal_id = p_animal
  union all select 16, 'horse_milestones', x.id from horsegpt.horse_milestones x where x.animal_id = p_animal
  union all select 17, 'horse_quiet_events', x.id from horsegpt.horse_quiet_events x where x.animal_id = p_animal
  union all select 18, 'horse_result_videos', x.id from horsegpt.horse_result_videos x where x.animal_id = p_animal
  union all select 19, 'known_facts', x.id from horsegpt.known_facts x where x.animal_id = p_animal
  union all select 20, 'medication_plans', x.id from horsegpt.medication_plans x where x.animal_id = p_animal
  union all select 21, 'pedigree_notes', x.id from horsegpt.pedigree_notes x where x.animal_id = p_animal
  union all select 22, 'place_assignments', x.id from horsegpt.place_assignments x where x.animal_id = p_animal
  union all select 23, 'program_enrollments', x.id from horsegpt.program_enrollments x where x.animal_id = p_animal
  union all select 24, 'results', x.id from horsegpt.results x where x.animal_id = p_animal
  union all select 25, 'rider_goals', x.id from horsegpt.rider_goals x where x.animal_id = p_animal
  union all select 26, 'show_day_plans', x.id from horsegpt.show_day_plans x where x.animal_id = p_animal
  union all select 27, 'standings', x.id from horsegpt.standings x where x.animal_id = p_animal
  union all select 28, 'training_logs', x.id from horsegpt.training_logs x where x.animal_id = p_animal
  union all select 29, 'training_plans', x.id from horsegpt.training_plans x where x.animal_id = p_animal
  union all select 30, 'uploads', x.id from horsegpt.uploads x where x.animal_id = p_animal
  union all select 31, 'watches', x.id from horsegpt.watches x where x.animal_id = p_animal
  union all select 32, 'animal_identifiers', x.id from horsegpt_lockbox.animal_identifiers x where x.animal_id = p_animal
  union all select 33, 'chat_documents', x.id from horsegpt_lockbox.chat_documents x where x.animal_id = p_animal
  union all select 34, 'horse_video_links', x.id from horsegpt.horse_video_links x where x.animal_id = p_animal
  union all select 35, 'result_marks', x.id from horsegpt.result_marks x where x.animal_id = p_animal
  union all select 60, 'outside_entries', x.id from horsegpt.outside_entries x where x.animal_id = p_animal
  order by 1;
$$;

create or replace function horsegpt.horse_merge_move(p_home text, p_row uuid, p_from uuid, p_to uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_now uuid;
begin
  case p_home
    when 'outside_entries' then update horsegpt.outside_entries x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'animal_photos' then update horsegpt.animal_photos x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'animal_parentage' then update horsegpt.animal_parentage x set animal_id = p_to where x.row_uuid = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'animal_parentage.parent_animal_id' then update horsegpt.animal_parentage x set parent_animal_id = p_to where x.row_uuid = p_row and x.parent_animal_id = p_from returning x.parent_animal_id into v_now;
    when 'calendar_event_animals' then update horsegpt.calendar_event_animals x set animal_id = p_to where x.row_uuid = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'calendar_events' then update horsegpt.calendar_events x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'care_records' then update horsegpt.care_records x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'equipment' then update horsegpt.equipment x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'expense_splits' then update horsegpt.expense_splits x set animal_id = p_to where x.row_uuid = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'expenses' then update horsegpt.expenses x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'feed_plans' then update horsegpt.feed_plans x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'goals' then update horsegpt.goals x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_dna_tests' then update horsegpt.horse_dna_tests x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_heights' then update horsegpt.horse_heights x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_id_photos' then update horsegpt.horse_id_photos x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_life' then update horsegpt.horse_life x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_list_items' then update horsegpt.horse_list_items x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_milestones' then update horsegpt.horse_milestones x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_quiet_events' then update horsegpt.horse_quiet_events x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_result_videos' then update horsegpt.horse_result_videos x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_video_links' then update horsegpt.horse_video_links x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'known_facts' then update horsegpt.known_facts x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'medication_plans' then update horsegpt.medication_plans x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'pedigree_notes' then update horsegpt.pedigree_notes x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'place_assignments' then update horsegpt.place_assignments x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'program_enrollments' then update horsegpt.program_enrollments x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'results' then update horsegpt.results x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'rider_goals' then update horsegpt.rider_goals x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'show_day_plans' then update horsegpt.show_day_plans x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'standings' then update horsegpt.standings x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'training_logs' then update horsegpt.training_logs x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'training_plans' then update horsegpt.training_plans x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'uploads' then update horsegpt.uploads x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'watches' then update horsegpt.watches x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'animal_identifiers' then update horsegpt_lockbox.animal_identifiers x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'chat_documents' then update horsegpt_lockbox.chat_documents x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'result_marks' then update horsegpt.result_marks x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    else return false;
  end case;
  return coalesce(v_now = p_to, false);
exception when unique_violation or check_violation or invalid_parameter_value then return false;
end $$;

create or replace function horsegpt.horse_merge_busy(p_animal uuid)
returns text language sql stable security definer set search_path = '' as $$
  select b.home from (
  select 'animal_disputes' where exists (select 1 from horsegpt.animal_disputes x where x.animal_id = p_animal)
  union all select 'animal_leases' where exists (select 1 from horsegpt.animal_leases x where x.animal_id = p_animal)
  union all select 'animal_liens' where exists (select 1 from horsegpt.animal_liens x where x.animal_id = p_animal)
  union all select 'animal_transfers' where exists (select 1 from horsegpt.animal_transfers x where x.animal_id = p_animal)
  union all select 'barn_cameras' where exists (select 1 from horsegpt.barn_cameras x where x.animal_id = p_animal)
  union all select 'barn_horses' where exists (select 1 from horsegpt.barn_horses x where x.animal_id = p_animal)
  union all select 'board_plans' where exists (select 1 from horsegpt.board_plans x where x.animal_id = p_animal)
  union all select 'bookings' where exists (select 1 from horsegpt.bookings x where x.animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.foal_animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.mare_animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.recipient_animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.stallion_animal_id = p_animal)
  union all select 'care_helper_asks' where exists (select 1 from horsegpt.care_helper_asks x where x.animal_id = p_animal)
  union all select 'care_invites' where exists (select 1 from horsegpt.care_invites x where x.animal_id = p_animal)
  union all select 'client_contracts' where exists (select 1 from horsegpt.client_contracts x where x.animal_id = p_animal)
  union all select 'entries' where exists (select 1 from horsegpt.entries x where x.animal_id = p_animal)
  union all select 'groups' where exists (select 1 from horsegpt.groups x where x.animal_id = p_animal)
  union all select 'horse_links' where exists (select 1 from horsegpt.horse_links x where x.animal_id = p_animal)
  union all select 'horse_shares' where exists (select 1 from horsegpt.horse_shares x where x.animal_id = p_animal)
  union all select 'invoice_lines' where exists (select 1 from horsegpt.invoice_lines x where x.animal_id = p_animal)
  union all select 'listings' where exists (select 1 from horsegpt.listings x where x.animal_id = p_animal)
  union all select 'ownership_changes' where exists (select 1 from horsegpt.ownership_changes x where x.animal_id = p_animal)
  union all select 'planned_crosses' where exists (select 1 from horsegpt.planned_crosses x where x.mare_animal_id = p_animal)
  union all select 'planned_crosses' where exists (select 1 from horsegpt.planned_crosses x where x.stallion_animal_id = p_animal)
  union all select 'provider_horses' where exists (select 1 from horsegpt.provider_horses x where x.animal_id = p_animal)
  union all select 'race_entries' where exists (select 1 from horsegpt.race_entries x where x.animal_id = p_animal)
  union all select 'racing_partnerships' where exists (select 1 from horsegpt.racing_partnerships x where x.animal_id = p_animal)
  union all select 'sale_results' where exists (select 1 from horsegpt.sale_results x where x.animal_id = p_animal)
  union all select 'sales_leads' where exists (select 1 from horsegpt.sales_leads x where x.animal_id = p_animal)
  union all select 'stall_bookings' where exists (select 1 from horsegpt.stall_bookings x where x.animal_id = p_animal)
  union all select 'stallion_details' where exists (select 1 from horsegpt.stallion_details x where x.animal_id = p_animal)
  union all select 'stallion_semen_log' where exists (select 1 from horsegpt.stallion_semen_log x where x.animal_id = p_animal)
  union all select 'safety_checkins' where exists (select 1 from horsegpt_lockbox.safety_checkins x where x.animal_id = p_animal)
  union all select 'event_waitlist' where exists (select 1 from horsegpt.event_waitlist x where x.animal_id = p_animal and x.status in ('waiting', 'offered'))) b(home) limit 1;
$$;

revoke all on function horsegpt.horse_merge_lines(uuid), horsegpt.horse_merge_move(text, uuid, uuid, uuid), horsegpt.horse_merge_busy(uuid) from public, anon, authenticated;
