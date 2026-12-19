-- My Horses change file for build package W13 (load run ST-042): the member's horse list (my_horses) read every horse
-- in the database and asked has_animal_tie() once per row, so with 30,000 horses and 110,000 ties it took 1.3 s at
-- the 95th percentile (target 300 ms). Same rows, same columns, same order; it now starts from the member's own
-- horses and ties (owner_id, party_user_id and owned pages' party_profile_id are all indexed).
-- A tie counts exactly as has_animal_tie() counts it: active, not past its end date, mine or a page I own, members only.
-- Undo: undo/UNDO_20261219150000_horsegpt_my_horses_list_speed.sql (puts the 20261219052000 version back).
-- Touches horsegpt only. Nothing in mail, fleet_ops or yalls_id.

create or replace function horsegpt.my_horses() returns table (id uuid, name text, barn_name text, unnamed boolean,
  species text, breed text, sex text, color text, foal_year integer, jobs text[], sale_status text, lives_at_text text,
  lives_at_profile_id uuid, photo_path text, registry_ref text, visibility text, my_role text, in_foal boolean)
  language sql stable set search_path = '' as $$
  select a.id, a.name, a.barn_name, a.unnamed, a.species, a.breed, a.sex, a.color, a.foal_year, a.jobs, a.sale_status,
         pl.place_text, pl.place_page_id, a.photo_path, a.registry_ref, a.visibility,
         case when a.owner_id = (select auth.uid()) then 'owner' else (
           select string_agg(distinct t.role, ',') from horsegpt.animal_ties t
           where t.animal_id = a.id and t.status = 'active' and t.party_user_id = (select auth.uid())) end,
         exists (select 1 from horsegpt.breedings b where b.mare_animal_id = a.id and b.status = 'in_foal')
  from horsegpt.animals a
  left join lateral horsegpt.horse_place(a.id) pl on true
  where a.id in (
    select o.id from horsegpt.animals o where o.owner_id = (select auth.uid())
    union
    select t.animal_id from horsegpt.animal_ties t
     where horsegpt.is_member() and t.status = 'active' and (t.end_date is null or t.end_date >= current_date)
       and (t.party_user_id = (select auth.uid())
            or t.party_profile_id in (select p.id from horsegpt.profiles p where p.owner_id = (select auth.uid()))))
  order by lower(a.name);
$$;
