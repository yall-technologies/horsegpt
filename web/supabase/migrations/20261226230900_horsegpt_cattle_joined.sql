-- "Download my data": what Cattle and Stock, HerdBook and BrandBook keep about a member (stock_my_data), and what they wrote on somebody else's stock at a barn they share. The lines it adds to the functions the apps share are in 20261226239000.
-- Additive; changes no saved row. Undo: web/supabase/undo/UNDO_20261226230900_horsegpt_cattle_joined.sql

-- What Cattle and Stock, HerdBook and BrandBook keep about the signed-in member. Another person shows by name, never by id.
-- Their own stock, herds, jobs and brands: everything on them, whoever at the barn wrote it down.
-- "stock_written_for_others": what they wrote on another owner's stock at a barn they share. Only their own lines, not the animals, herds or prices around them.
create or replace function horsegpt.stock_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
  who constant text[] := array['owner_id', 'batch_id', 'logged_by', 'checked_by', 'moved_by'];
  -- Filled in from the owner's side, not typed by the helper: the weight before, and what the line hangs on.
  ties constant text[] := array['was_lb', 'barn_id', 'event_id', 'job_id', 'expense_id', 'listing_id', 'calendar_event_id'];
begin
  if v_me is null then return '{}'; end if;
  return jsonb_build_object(
    'stock', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.stock_animals x where x.owner_id = v_me), '[]'),
    'stock_use', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('written_by', horsegpt.display_name(x.logged_by))) from horsegpt.stock_use_log x where x.owner_id = v_me), '[]'),
    'stock_health_notes', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('written_by', horsegpt.display_name(x.logged_by))) from horsegpt.stock_health_notes x where x.owner_id = v_me), '[]'),
    'stock_care', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('written_by', horsegpt.display_name(x.logged_by))) from horsegpt.stock_care x where x.owner_id = v_me), '[]'),
    'stock_care_lists', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.stock_care_lists x where x.owner_id = v_me), '[]'),
    'stock_weights', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('written_by', horsegpt.display_name(x.logged_by))) from horsegpt.stock_weights x where x.owner_id = v_me), '[]'),
    'stock_breeding', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('written_by', horsegpt.display_name(x.logged_by))) from horsegpt.stock_breeding x where x.owner_id = v_me), '[]'),
    'stock_costs', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('written_by', horsegpt.display_name(x.logged_by))) from horsegpt.stock_costs x where x.owner_id = v_me), '[]'),
    'stock_checks', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('written_by', horsegpt.display_name(x.checked_by))) from horsegpt.stock_checks x where x.owner_id = v_me), '[]'),
    'herd_moves', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('written_by', horsegpt.display_name(x.moved_by))) from horsegpt.herd_moves x where x.owner_id = v_me), '[]'),
    'stock_words', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.stock_words x where x.owner_id = v_me), '[]'),
    'stock_ads', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.stock_ads x where x.owner_id = v_me), '[]'),
    'stock_sheet_reads', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.stock_sheet_reads x where x.owner_id = v_me), '[]'),
    'brands', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.brandbook_marks x where x.owner_id = v_me), '[]'),
    'stock_herds', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('animals', (select jsonb_agg(a.stock_id) from horsegpt.stock_herd_animals a where a.herd_id = x.id))) from horsegpt.stock_herds x where x.owner_id = v_me), '[]'),
    'stock_jobs', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('bill', (select to_jsonb(b) - 'id' - 'job_id' from horsegpt.stock_job_bills b where b.job_id = x.id), 'animals', (select jsonb_agg(to_jsonb(a) - 'id' - 'job_id') from horsegpt.stock_job_animals a where a.job_id = x.id))) from horsegpt.stock_jobs x where x.owner_id = v_me), '[]'),
    'brand_inspections', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('written_by', horsegpt.display_name(x.logged_by), 'animals', (select jsonb_agg(to_jsonb(a) - 'id' - 'inspection_id') from horsegpt.brand_inspection_animals a where a.inspection_id = x.id))) from horsegpt.brand_inspections x where x.owner_id = v_me), '[]'),
    'stock_written_for_others', jsonb_build_object(
      'stock_use', coalesce((select jsonb_agg(to_jsonb(x) - who - ties) from horsegpt.stock_use_log x where x.logged_by = v_me and x.owner_id <> v_me), '[]'),
      'stock_health_notes', coalesce((select jsonb_agg(to_jsonb(x) - who - ties) from horsegpt.stock_health_notes x where x.logged_by = v_me and x.owner_id <> v_me), '[]'),
      'stock_care', coalesce((select jsonb_agg(to_jsonb(x) - who - ties) from horsegpt.stock_care x where x.logged_by = v_me and x.owner_id <> v_me), '[]'),
      'stock_weights', coalesce((select jsonb_agg(to_jsonb(x) - who - ties) from horsegpt.stock_weights x where x.logged_by = v_me and x.owner_id <> v_me), '[]'),
      'stock_breeding', coalesce((select jsonb_agg(to_jsonb(x) - who - ties) from horsegpt.stock_breeding x where x.logged_by = v_me and x.owner_id <> v_me), '[]'),
      'stock_costs', coalesce((select jsonb_agg(to_jsonb(x) - who - ties) from horsegpt.stock_costs x where x.logged_by = v_me and x.owner_id <> v_me), '[]'),
      'stock_checks', coalesce((select jsonb_agg(to_jsonb(x) - who - ties) from horsegpt.stock_checks x where x.checked_by = v_me and x.owner_id <> v_me), '[]'),
      'herd_moves', coalesce((select jsonb_agg(to_jsonb(x) - who - ties) from horsegpt.herd_moves x where x.moved_by = v_me and x.owner_id <> v_me), '[]'),
      'brand_inspections', coalesce((select jsonb_agg(to_jsonb(x) - who - ties) from horsegpt.brand_inspections x where x.logged_by = v_me and x.owner_id <> v_me), '[]')));
end $$;
revoke all on function horsegpt.stock_my_data() from public, anon, authenticated;
