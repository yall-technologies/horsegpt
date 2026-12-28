-- What the second half of My Horses keeps about a member, for "Download my data" (my_horses_my_data).
-- The lines this app adds to shared functions (the horse merge and the download) are in 20261227090000, with every other app's.
-- Additive; changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261227000900_horsegpt_my_horses_joined.sql

-- What the second half of My Horses keeps about the signed-in member. Papers and tests: the ones they made or asked for, and on a horse they own, the ones made while they owned it.
create or replace function horsegpt.my_horses_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link();
begin
  if v_me is null then return '{}'; end if;
  return jsonb_build_object(
    'horse_papers', coalesce((select jsonb_agg(to_jsonb(x) - 'for_owner') from horsegpt.horse_papers x where (x.created_by = v_me or (x.for_owner = v_me and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'dna_requests', coalesce((select jsonb_agg(to_jsonb(x) - 'for_owner') from horsegpt.stablebook_dna_orders x where (x.owner_id = v_me or (x.for_owner = v_me and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'answers_on_my_teens_sales', coalesce((select jsonb_agg(to_jsonb(x) - 'parent_link') from horsegpt_lockbox.sale_parent_answers x where x.parent_link = v_link), '[]'));
end $$;
revoke all on function horsegpt.my_horses_my_data() from public, anon, authenticated;
