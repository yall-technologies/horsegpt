-- What Barn Manager keeps about a member, for "Download my data". Left out: gate codes and who looked at them, PIN fingerprints, wrong PIN tries, and the marks that
-- keep late work from counting twice. The functions it shares with other apps are in 20261226209000. Additive.
-- Undo: web/supabase/undo/UNDO_20261226201900_horsegpt_barn_joined.sql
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
