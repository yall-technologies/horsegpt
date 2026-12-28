-- Barn Manager together with the apps before it: the four functions they share, each as it stands in 20261226190000 with Barn Manager's lines added.
-- 1) When an owner puts two copies of a horse together, its care sheet, jobs, chores, requests, who it is kept apart from and its turnout groups go along
--    (places 40 to 46) and come back if it is taken apart. A copy with a barn charge on it isn't put together, the same as one with an invoice line.
-- 2) "Download my data" holds what Barn Manager keeps about a member (barn_my_data). Left out: gate codes and who looked at them, PIN fingerprints, wrong
--    PIN tries, and the marks that keep late work from counting twice.
-- The rest of each function is unchanged. The next app that rewrites one starts from this file, at place 47. Additive; changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261226201900_horsegpt_barn_joined.sql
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
  union all select 36, 'care_record_history', x.id from horsegpt.care_record_history x where x.animal_id = p_animal
  union all select 37, 'health_shares', x.id from horsegpt.health_shares x where x.animal_id = p_animal
  union all select 38, 'health_asks', x.id from horsegpt.health_asks x where x.animal_id = p_animal
  union all select 39, 'health_watches', x.id from horsegpt.health_watches x where x.animal_id = p_animal
  union all select 40, 'barn_horse_cards', x.id from horsegpt.barn_horse_cards x where x.animal_id = p_animal
  union all select 41, 'barn_horse_jobs', x.id from horsegpt.barn_horse_jobs x where x.animal_id = p_animal
  union all select 42, 'chore_details', x.id from horsegpt.chore_details x where x.animal_id = p_animal
  union all select 43, 'boarder_requests', x.id from horsegpt.boarder_requests x where x.animal_id = p_animal
  union all select 44, 'barn_keep_apart', x.id from horsegpt.barn_keep_apart x where x.animal_a = p_animal
  union all select 45, 'barn_keep_apart', x.id from horsegpt.barn_keep_apart x where x.animal_b = p_animal
  union all select 46, 'turnout_groups', x.id from horsegpt.turnout_groups x where p_animal = any (x.animal_ids)
  order by 1;
$$;
create or replace function horsegpt.horse_merge_move(p_home text, p_row uuid, p_from uuid, p_to uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_now uuid;
begin
  case p_home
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
    when 'care_record_history' then update horsegpt.care_record_history x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'health_shares' then update horsegpt.health_shares x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'health_asks' then update horsegpt.health_asks x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'health_watches' then update horsegpt.health_watches x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'barn_horse_cards' then update horsegpt.barn_horse_cards x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'barn_horse_jobs' then update horsegpt.barn_horse_jobs x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'chore_details' then update horsegpt.chore_details x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'boarder_requests' then update horsegpt.boarder_requests x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    -- A pair is kept in order, so the two are written again smallest first. A pair can't be a horse and itself.
    when 'barn_keep_apart' then update horsegpt.barn_keep_apart x set animal_a = least(p_to, case when x.animal_a = p_from then x.animal_b else x.animal_a end),
      animal_b = greatest(p_to, case when x.animal_a = p_from then x.animal_b else x.animal_a end) where x.id = p_row and p_from in (x.animal_a, x.animal_b) returning p_to into v_now;
    when 'turnout_groups' then update horsegpt.turnout_groups x set animal_ids = array_replace(x.animal_ids, p_from, p_to) where x.id = p_row and p_from = any (x.animal_ids) and not p_to = any (x.animal_ids) returning p_to into v_now;
    else return false;
  end case;
  return coalesce(v_now = p_to, false);
exception when unique_violation or check_violation or invalid_parameter_value then return false;
end $$;
create or replace function horsegpt.horse_merge_busy(p_animal uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select b.home from (
  select 'animal_disputes' where exists (select 1 from horsegpt.animal_disputes x where x.animal_id = p_animal)
  union all select 'animal_leases' where exists (select 1 from horsegpt.animal_leases x where x.animal_id = p_animal)
  union all select 'animal_liens' where exists (select 1 from horsegpt.animal_liens x where x.animal_id = p_animal)
  union all select 'animal_transfers' where exists (select 1 from horsegpt.animal_transfers x where x.animal_id = p_animal)
  union all select 'barn_cameras' where exists (select 1 from horsegpt.barn_cameras x where x.animal_id = p_animal)
  union all select 'barn_charges' where exists (select 1 from horsegpt.barn_charges x where x.animal_id = p_animal)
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
  union all select 'offer_bookings' where exists (select 1 from horsegpt.offer_bookings x where x.animal_id = p_animal)
  union all select 'biz_workbooks' where exists (select 1 from horsegpt.biz_workbooks x where x.animal_id = p_animal)
  union all select 'biz_asks' where exists (select 1 from horsegpt.biz_asks x where p_animal = any(x.horse_ids))) b(home) limit 1;
$function$;
revoke all on function horsegpt.horse_merge_lines(uuid), horsegpt.horse_merge_move(text, uuid, uuid, uuid), horsegpt.horse_merge_busy(uuid) from public, anon, authenticated;

-- What Barn Manager keeps about the signed-in member. "Own barn" is a page they own: managers and staff don't get the barn's whole records, only the rows named as theirs.
-- Another person shows by name, never by id. A horse or a chore the member can't open on the barn's screens stays out.
create or replace function horsegpt.barn_my_data() returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid()); v_own uuid[]; who constant text[] := array['created_by', 'user_id', 'done_by', 'out_by', 'in_by', 'client_user_id', 'from_user', 'to_user'];
begin
  if v_me is null then return '{}'; end if;
  v_own := array(select p.id from horsegpt.profiles p where p.owner_id = v_me);
  return jsonb_build_object(
    'barn_locations', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.barn_sites x where x.barn_id = any (v_own)), '[]'),
    'barn_rules', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.barn_rules x where x.barn_id = any (v_own)), '[]'),
    'barn_map_pins', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.barn_pins x where x.barn_id = any (v_own)), '[]'),
    'barn_files', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('added_by', horsegpt.display_name(x.created_by))) from horsegpt.barn_files x where x.barn_id = any (v_own)), '[]'),
    'barn_shift_templates', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.shift_templates x where x.barn_id = any (v_own)), '[]'),
    'barn_turnout', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('let_out_by', horsegpt.display_name(x.out_by), 'brought_in_by', horsegpt.display_name(x.in_by))) from horsegpt.turnout_ticks x where x.barn_id = any (v_own)), '[]'),
    'barn_stock_moves', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('done_by', horsegpt.display_name(x.created_by))) from horsegpt.stock_moves x where x.barn_id = any (v_own)), '[]'),
    'barn_stock_orders', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('ordered_by', horsegpt.display_name(x.created_by),
        'lines', (select jsonb_agg(to_jsonb(l) - who - 'order_id' - 'barn_id') from horsegpt.stock_order_lines l where l.order_id = x.id))) from horsegpt.stock_orders x where x.barn_id = any (v_own)), '[]'),
    'barn_repairs', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('given_to', horsegpt.display_name(x.user_id), 'done_by', horsegpt.display_name(x.done_by))) from horsegpt.barn_repairs x where x.barn_id = any (v_own)), '[]'),
    'barn_field_jobs', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('given_to', horsegpt.display_name(x.user_id), 'done_by', horsegpt.display_name(x.done_by))) from horsegpt.field_jobs x where x.barn_id = any (v_own)), '[]'),
    'barn_charges', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('client', horsegpt.display_name(x.client_user_id))) from horsegpt.barn_charges x where x.barn_id = any (v_own)), '[]'))
  || jsonb_build_object(
    'barn_horse_care_sheets', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.barn_horse_cards x
        where (x.barn_id = any (v_own) and horsegpt.can_see_horse(x.animal_id)) or horsegpt.barn_horse_mine(x.barn_id, x.animal_id)), '[]'),
    'barn_horse_jobs', coalesce((select jsonb_agg(to_jsonb(x) - who || case when x.barn_id = any (v_own) then jsonb_build_object('given_to', horsegpt.display_name(x.user_id),
        'ticks', (select jsonb_agg(jsonb_build_object('on', t.on_date, 'minutes', t.minutes, 'note', t.note, 'done_by', horsegpt.display_name(t.created_by))) from horsegpt.barn_job_ticks t where t.job_id = x.id)) else '{}' end)
        from horsegpt.barn_horse_jobs x where (x.barn_id = any (v_own) and horsegpt.can_see_horse(x.animal_id)) or horsegpt.barn_horse_mine(x.barn_id, x.animal_id)), '[]'),
    'barn_kept_apart', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.barn_keep_apart x where x.barn_id = any (v_own) and horsegpt.can_see_horse(x.animal_a) and horsegpt.can_see_horse(x.animal_b)), '[]'),
    'barn_chores', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('client', horsegpt.display_name(x.client_user_id))) from horsegpt.chore_details x where x.barn_id = any (v_own) and horsegpt.barn_event_open(x.event_id)), '[]'),
    'barn_chore_reports', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('reported_by', horsegpt.display_name(x.user_id))) from horsegpt.chore_reports x
        where x.user_id = v_me or (x.barn_id = any (v_own) and horsegpt.barn_event_open(x.event_id))), '[]'),
    'barn_team_notes', coalesce((select jsonb_agg(to_jsonb(x) - who - 'notes' || jsonb_build_object('person', horsegpt.display_name(x.user_id)) || case when horsegpt.barn_can(x.barn_id, 'team') then jsonb_build_object('notes', x.notes) else '{}' end)
        from horsegpt.barn_member_cards x where x.barn_id = any (v_own) or x.user_id = v_me), '[]'),
    'barn_shift_swaps', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('from', horsegpt.display_name(x.from_user), 'to', horsegpt.display_name(x.to_user))) from horsegpt.shift_swaps x
        where x.barn_id = any (v_own) or v_me in (x.from_user, x.to_user)), '[]'),
    'barn_requests', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('asked_by', horsegpt.display_name(x.client_user_id))) from horsegpt.boarder_requests x where x.barn_id = any (v_own) or x.client_user_id = v_me), '[]'),
    'barn_bookings', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('booked_for', horsegpt.display_name(x.user_id))) from horsegpt.area_bookings x where x.barn_id = any (v_own) or x.user_id = v_me), '[]'),
    'barn_linked_ranches', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.barn_links x where x.barn_id = any (v_own) or x.child_barn = any (v_own)), '[]'),
    'barn_screens', coalesce((select jsonb_agg(jsonb_build_object('barn', x.barn_id, 'name', x.name, 'paired_at', x.paired_at, 'ends_at', x.ends_at, 'seen_at', x.seen_at)) from horsegpt.barn_screens x where x.barn_id = any (v_own)), '[]'),
    'farms_pinned', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.pinned_farms x where x.user_id = v_me), '[]'),
    'barn_notices_read', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.barn_announcement_reads x where x.user_id = v_me), '[]'));
end $$;
revoke all on function horsegpt.barn_my_data() from public, anon, authenticated;

CREATE OR REPLACE FUNCTION horsegpt.my_data_export()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link();
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'account', (select to_jsonb(a) - 'invite_id' from horsegpt.accounts a where a.user_id = v_me),
    'login_email', (select u.email from auth.users u where u.id = v_me),
    'setup_answers', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.setup_answers s where s.user_id = v_me), '[]'),
    'add_later', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.add_later s where s.user_id = v_me), '[]'),
    'pages', coalesce((select jsonb_agg(to_jsonb(p)) from horsegpt.profiles p where p.owner_id = v_me), '[]'),
    'horses', coalesce((select jsonb_agg(to_jsonb(an)) from horsegpt.animals an where an.owner_id = v_me), '[]'),
    'follows', coalesce((select jsonb_agg(to_jsonb(f) - 'follower') from horsegpt.follows f where f.follower = v_me), '[]'),
    'posts', coalesce((select jsonb_agg(to_jsonb(p)) from horsegpt.posts p where p.author = v_me), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(c)) from horsegpt.post_comments c where c.author = v_me), '[]'),
    'saved_posts', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.post_saves s where s.user_id = v_me), '[]'),
    'lists', coalesce((select jsonb_agg(jsonb_build_object('name', l.name, 'people', (select jsonb_agg(horsegpt.display_name(lp.user_id)) from horsegpt.social_list_people lp where lp.list_id = l.id))) from horsegpt.social_lists l where l.owner_id = v_me), '[]'),
    'feed_choices', coalesce((select jsonb_agg(to_jsonb(c) - 'user_id') from horsegpt.feed_choices c where c.user_id = v_me), '[]'),
    'poll_votes', coalesce((select jsonb_agg(to_jsonb(v) - 'user_id') from horsegpt.post_votes v where v.user_id = v_me), '[]'),
    'posts_seen', coalesce((select jsonb_agg(to_jsonb(v) - 'user_id') from horsegpt.post_views v where v.user_id = v_me), '[]'),
    'invites_sent', coalesce((select jsonb_agg(to_jsonb(i)) from horsegpt.my_invites() i), '[]'),
    'private_notes', coalesce((select jsonb_agg(to_jsonb(n) - 'link_id') from horsegpt_lockbox.private_notes n where n.link_id = v_link), '[]'),
    'chats', coalesce((select jsonb_agg(jsonb_build_object('title', c.title, 'created_at', c.created_at,
                 'messages', (select jsonb_agg(jsonb_build_object('role', m.role, 'content', m.content, 'at', m.created_at) order by m.created_at)
                              from horsegpt_lockbox.messages m where m.conversation_id = c.id)))
               from horsegpt_lockbox.conversations c where c.link_id = v_link), '[]'),
    'messages_sent', coalesce((select jsonb_agg(jsonb_build_object('thread', d.thread_id, 'body', d.body, 'at', d.created_at))
               from horsegpt_lockbox.dm_messages d where d.sender_link = v_link
                and not exists (select 1 from horsegpt_lockbox.msg_extras e where e.message_id = d.id and e.deleted_at is not null)), '[]'),
    'children', coalesce((select jsonb_agg(to_jsonb(ch)) from horsegpt.my_children() ch), '[]'))
  -- What Cash, My Horses, Results and the feed keep. On a shared horse: what I wrote. On my own horse: everything on it, but not what an earlier owner wrote on its tag, cards and alerts or was sent about it.
  || jsonb_build_object(
    'money_requests', coalesce((select jsonb_agg(to_jsonb(q) - 'idempotency_key' || jsonb_build_object('asked_by', horsegpt.display_name(q.asker_id), 'asked', horsegpt.display_name(q.payer_id))) from horsegpt.cash_requests q where v_me in (q.asker_id, q.payer_id)), '[]'),
    'bills_split', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.cash_splits x where x.owner_id = v_me), '[]'),
    'money_sent_and_received', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'from', horsegpt.display_name(c.from_owner_id), 'to', horsegpt.display_name(c.to_owner_id), 'kind', c.kind, 'amount_cents', c.amount_cents, 'note', c.note, 'status', c.status, 'at', c.created_at)) from horsegpt.cash_transfers c where v_me in (c.from_owner_id, c.to_owner_id)), '[]'),
    'horse_milestones', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_milestones x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_life', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_life x where (x.updated_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_tags', coalesce((select jsonb_agg(case when horsegpt.horse_held_by(x.animal_id, x.saved_by, 3) then to_jsonb(x) else to_jsonb(x) - array['note', 'contact_ids', 'vet_ids', 'picks_hidden', 'saved_by'] end) from horsegpt.horse_tags x where exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'horse_tag_notes', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt_lockbox.horse_tag_notes x where x.for_owner = v_me and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'horse_alerts', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_alerts x where (x.created_by = v_me or (horsegpt.horse_alert_stands(x.id) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'horse_heights', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_heights x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_id_photos', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_id_photos x where (x.updated_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_lists', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' || jsonb_build_object('horses', (select jsonb_agg(i.animal_id) from horsegpt.horse_list_items i where i.list_id = x.id))) from horsegpt.horse_lists x where x.user_id = v_me), '[]'),
    'horse_cards', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_cards x where (x.created_by = v_me or (horsegpt.horse_card_stands(x.id) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'horse_page_visits', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_views x where (exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_people_contacts', coalesce((select jsonb_agg(to_jsonb(x) - 'saved_by') from horsegpt_lockbox.horse_person_contacts x where x.saved_by = v_me), '[]'),
    'horse_dna_tests', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_dna_tests x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_record_answers', coalesce((select jsonb_agg(to_jsonb(x) - 'answered_by') from horsegpt.horse_record_answers x where x.answered_by = v_me), '[]'),
    'horse_result_videos', coalesce((select jsonb_agg(to_jsonb(x) - 'tied_by') from horsegpt.horse_result_videos x where x.tied_by = v_me), '[]'),
    'horse_video_links', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_video_links x where (x.added_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_quiet_reminders', coalesce((select jsonb_agg(to_jsonb(x) - 'stopped_by') from horsegpt.horse_quiet_events x where x.stopped_by = v_me), '[]'),
    'horse_merges', coalesce((select jsonb_agg(to_jsonb(x) - 'merged_by') from horsegpt.horse_merges x where x.merged_by = v_me), '[]'),
    'result_marks', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_marks x where x.user_id = v_me), '[]'),
    'result_votes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_votes x where x.user_id = v_me), '[]'),
    'result_favorites', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_favorites x where x.user_id = v_me), '[]'),
    'result_follows', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' - 'seen_keys' - 'told_keys') from horsegpt.result_follows x where x.user_id = v_me), '[]'),
    'result_guesses', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_guesses x where x.user_id = v_me), '[]'),
    'result_challenges_started', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.result_challenges x where x.owner_id = v_me), '[]'),
    'result_challenges_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_challenge_entries x where x.user_id = v_me), '[]'),
    'result_videos', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_videos x where x.user_id = v_me), '[]'),
    'contact_shared_with', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.follow_contacts x where x.user_id = v_me), '[]'),
    'feed_settings', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.social_prefs x where x.user_id = v_me), '[]'),
    'comment_likes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.comment_likes x where x.user_id = v_me), '[]'),
    'post_edits', coalesce((select jsonb_agg(to_jsonb(e)) from horsegpt.post_edits e join horsegpt.posts p on p.id = e.post_id where p.author = v_me), '[]'),
    'groups_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.group_members x where x.user_id = v_me), '[]'))
  -- What Messages keeps: what I wrote, picked, saved and set, and what my pages answer by themselves. Other people's words are not mine to download.
  || jsonb_build_object(
    'group_messages_sent', coalesce((select jsonb_agg(jsonb_build_object('group', d.group_id, 'body', d.body, 'at', d.created_at)) from horsegpt_lockbox.group_messages d where d.sender_link = v_link and not exists (select 1 from horsegpt_lockbox.msg_extras e where e.message_id = d.id and e.deleted_at is not null)), '[]'),
    'barn_messages_sent', coalesce((select jsonb_agg(jsonb_build_object('barn', b.barn_id, 'body', b.body, 'at', b.created_at)) from horsegpt.barn_messages b where b.sender_id = v_me), '[]'),
    'message_files_and_replies', coalesce((select jsonb_agg(to_jsonb(e) - array['sender_link', 'client_id', 'pinned_by', 'deleted_at']) from horsegpt_lockbox.msg_extras e where e.sender_link = v_link and e.deleted_at is null and (exists (select 1 from horsegpt_lockbox.dm_messages d where d.id = e.message_id) or exists (select 1 from horsegpt_lockbox.group_messages d where d.id = e.message_id) or exists (select 1 from horsegpt.barn_messages d where d.id = e.message_id))), '[]'),
    'message_earlier_words', coalesce((select jsonb_agg(to_jsonb(w)) from horsegpt_lockbox.msg_edits w join horsegpt_lockbox.msg_extras e on e.message_id = w.message_id where e.sender_link = v_link and e.deleted_at is null and (exists (select 1 from horsegpt_lockbox.dm_messages d where d.id = e.message_id) or exists (select 1 from horsegpt_lockbox.group_messages d where d.id = e.message_id) or exists (select 1 from horsegpt.barn_messages d where d.id = e.message_id))), '[]'),
    'message_reactions', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_reactions x where x.link_id = v_link), '[]'),
    'message_poll_votes', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_votes x where x.link_id = v_link), '[]'),
    'messages_saved', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_saved x where x.link_id = v_link), '[]'),
    'messages_for_later', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_later x where x.link_id = v_link), '[]'),
    'chat_choices', coalesce((select jsonb_agg(to_jsonb(x) - array['link_id', 'typing_at']) from horsegpt_lockbox.msg_state x where x.link_id = v_link), '[]'),
    'message_settings', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_prefs x where x.link_id = v_link), '[]'),
    'message_rules_for_a_child', coalesce((select jsonb_agg(jsonb_build_object('child', horsegpt.display_name(horsegpt.user_of_link(x.minor_link)), 'private_off', x.private_off, 'groups_off', x.groups_off, 'set_at', x.set_at)) from horsegpt_lockbox.minor_message_rules x where v_link in (x.minor_link, x.set_by)), '[]'),
    'page_automatic_replies', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt_lockbox.page_reply_setup x where exists (select 1 from horsegpt.profiles p where p.id = x.page_id and p.owner_id = v_me)), '[]'),
    'page_saved_replies', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt_lockbox.page_replies x where exists (select 1 from horsegpt.profiles p where p.id = x.page_id and p.owner_id = v_me)), '[]'),
    'page_updates_sent', coalesce((select jsonb_agg(to_jsonb(x) - 'author_link') from horsegpt_lockbox.page_message_updates x where x.author_link = v_link or exists (select 1 from horsegpt.profiles p where p.id = x.page_id and p.owner_id = v_me)), '[]'))
  -- What Horse Health keeps: how a record I wrote or own changed, my links and who opened them, asks and fever watches. A record its owner keeps to themselves stays out.
  || jsonb_build_object(
    'health_record_changes', coalesce((select jsonb_agg(to_jsonb(x) - 'changed_by') from horsegpt.care_record_history x where x.written_by = v_me or (not coalesce((x.before ->> 'only_me')::boolean, false) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'health_links', coalesce((select jsonb_agg(to_jsonb(x) - 'maker_id' - 'path' || jsonb_build_object(
        'opened', (select jsonb_agg(jsonb_build_object('what', v.what, 'at', v.seen_at)) from horsegpt.health_share_views v where v.share_id = x.id),
        'notes', (select jsonb_agg(to_jsonb(n) - 'share_id') from horsegpt.health_share_notes n where n.share_id = x.id))) from horsegpt.health_shares x where x.maker_id = v_me), '[]'),
    'health_asks', coalesce((select jsonb_agg(to_jsonb(x) - 'asker_id' - 'decided_by' || jsonb_build_object('asked_by', horsegpt.display_name(x.asker_id))) from horsegpt.health_asks x where x.asker_id = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'health_watches', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.health_watches x where x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'))
  -- What Barn Manager keeps: the member's own barns, and at anybody's barn only the rows that are theirs.
  || horsegpt.barn_my_data();
end $function$;
