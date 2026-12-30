-- What staff typed for a barn, or anybody typed on somebody else's horse, belongs to that barn or horse: when the person who typed it is deleted it is handed to the horse's owner
-- if it is about a horse's care, feed, dates or ownership, and to the barn's owner otherwise. Private dates, and a member's own words (posts, messages, photos), still go with them.
-- Costs, client bills and money dates are handed over by Money's own file (20261226211400).
-- What a barn billed a client, and what they paid, stays in the barn's books when the client's account is deleted: the bill moves to a client of the barn's own with only the name the
-- barn saw on it, put away so nobody bills them by mistake.
-- Undo: web/supabase/undo/UNDO_20261226213000_horsegpt_records_stay.sql
create or replace function horsegpt._records_stay()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_was text := coalesce(nullif(current_setting('horsegpt.account_going', true), ''), 'off'); v_name text; v_client uuid; b record;
begin
  perform set_config('horsegpt.account_going', 'on', true);  -- lets these through the guards that keep who typed a record
  update horsegpt.barn_horses x set added_by = p.owner_id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where x.added_by = old.id and p.id = x.barn_id and p.owner_id <> old.id;
  update horsegpt.barn_places x set created_by = p.owner_id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where x.created_by = old.id and p.id = x.barn_id and p.owner_id <> old.id;
  update horsegpt.barn_cameras x set created_by = p.owner_id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where x.created_by = old.id and p.id = x.barn_id and p.owner_id <> old.id;
  update horsegpt.board_plans x set created_by = p.owner_id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where x.created_by = old.id and p.id = x.barn_id and p.owner_id <> old.id;
  update horsegpt.booking_slots x set created_by = p.owner_id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where x.created_by = old.id and p.id = x.barn_id and p.owner_id <> old.id;
  update horsegpt.checklists x set created_by = p.owner_id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where x.created_by = old.id and p.id = x.barn_id and p.owner_id <> old.id;
  update horsegpt.client_contracts x set created_by = p.owner_id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where x.created_by = old.id and p.id = x.barn_id and p.owner_id <> old.id;
  update horsegpt.equipment x set created_by = p.owner_id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where x.created_by = old.id and p.id = x.barn_id and p.owner_id <> old.id;
  update horsegpt.inventory_items x set created_by = p.owner_id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where x.created_by = old.id and p.id = x.barn_id and p.owner_id <> old.id;
  update horsegpt.place_assignments x set created_by = p.owner_id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where x.created_by = old.id and p.id = x.barn_id and p.owner_id <> old.id;
  update horsegpt.providers x set created_by = p.owner_id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where x.created_by = old.id and p.id = x.barn_id and p.owner_id <> old.id;
  update horsegpt.sales_leads x set created_by = p.owner_id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where x.created_by = old.id and p.id = x.barn_id and p.owner_id <> old.id;
  update horsegpt.trips x set created_by = p.owner_id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where x.created_by = old.id and p.id = x.barn_id and p.owner_id <> old.id;
  update horsegpt.turnout_groups x set created_by = p.owner_id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where x.created_by = old.id and p.id = x.barn_id and p.owner_id <> old.id;
  -- What names a horse goes to the horse's owner, so a barn the horse has left can't read it again. Everybody's care records are saved as 'private', so that word doesn't mean they are.
  update horsegpt.calendar_events x set created_by = a.owner_id from horsegpt.animals a join auth.users u on u.id = a.owner_id where x.created_by = old.id and x.visibility = 'shared' and a.id = x.animal_id and a.owner_id <> old.id;
  update horsegpt.care_records x set created_by = a.owner_id from horsegpt.animals a join auth.users u on u.id = a.owner_id where x.created_by = old.id and a.id = x.animal_id and a.owner_id <> old.id;
  update horsegpt.feed_plans x set created_by = a.owner_id from horsegpt.animals a join auth.users u on u.id = a.owner_id where x.created_by = old.id and a.id = x.animal_id and a.owner_id <> old.id;
  update horsegpt.medication_plans x set created_by = a.owner_id from horsegpt.animals a join auth.users u on u.id = a.owner_id where x.created_by = old.id and a.id = x.animal_id and a.owner_id <> old.id;
  update horsegpt.provider_horses x set created_by = a.owner_id from horsegpt.animals a join auth.users u on u.id = a.owner_id where x.created_by = old.id and a.id = x.animal_id and a.owner_id <> old.id;
  update horsegpt.ownership_changes x set created_by = a.owner_id from horsegpt.animals a join auth.users u on u.id = a.owner_id where x.created_by = old.id and a.id = x.animal_id and a.owner_id <> old.id;
  update horsegpt.animal_leases x set created_by = a.owner_id from horsegpt.animals a join auth.users u on u.id = a.owner_id where x.created_by = old.id and a.id = x.animal_id and a.owner_id <> old.id;
  update horsegpt.animal_liens x set created_by = a.owner_id from horsegpt.animals a join auth.users u on u.id = a.owner_id where x.created_by = old.id and a.id = x.animal_id and a.owner_id <> old.id;
  -- Dates and care that name no horse, or one at the barn that nobody owns: the barn's owner.
  update horsegpt.calendar_events x set created_by = p.owner_id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where x.created_by = old.id and x.visibility = 'shared' and p.id = x.barn_id
     and (x.animal_id is null or (horsegpt.animal_in_barn(x.animal_id, x.barn_id) and exists (select 1 from horsegpt.animals a where a.id = x.animal_id and a.owner_id is null))) and p.owner_id <> old.id;
  update horsegpt.care_records x set created_by = p.owner_id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where x.created_by = old.id and p.id = x.barn_id
     and (x.animal_id is null or (horsegpt.animal_in_barn(x.animal_id, x.barn_id) and exists (select 1 from horsegpt.animals a where a.id = x.animal_id and a.owner_id is null))) and p.owner_id <> old.id;
  -- Money: somebody a leaving staff member let look at the barn's books stays on the owner's list (money_barn_handover hands over the rest).
  update horsegpt.money_viewers x set created_by = p.owner_id from horsegpt.profiles p join auth.users u on u.id = p.owner_id where x.created_by = old.id and p.id = x.barn_id and p.owner_id <> old.id;
  -- Bills to the leaving member. The name is read here and not through display_name, which answers only a signed-in member: the clean-up job has nobody signed in.
  select btrim(case a.name_display when 'full' then concat_ws(' ', a.first_name, a.last_name) when 'first_only' then a.first_name
                                   else concat_ws(' ', a.first_name, nullif(left(a.last_name, 1), '') || '.') end)
    into v_name from horsegpt.accounts a where a.user_id = old.id;
  for b in select distinct p.id, p.owner_id from horsegpt.client_invoices x join horsegpt.profiles p on p.id = x.barn_id join auth.users u on u.id = p.owner_id
            where x.client_user_id = old.id and p.owner_id <> old.id loop
    insert into horsegpt.money_clients (barn_id, created_by, name, archived_at) values (b.id, b.owner_id, left(coalesce(nullif(v_name, ''), 'Former client'), 120), now()) returning id into v_client;
    update horsegpt.client_invoices x set client_user_id = null, client_id = v_client where x.client_user_id = old.id and x.barn_id = b.id;
  end loop;
  perform set_config('horsegpt.account_going', v_was, true);
  return old;
end $$;
create trigger horsegpt_records_stay before delete on auth.users for each row execute function horsegpt._records_stay();
revoke all on function horsegpt._records_stay() from public, anon, authenticated;
