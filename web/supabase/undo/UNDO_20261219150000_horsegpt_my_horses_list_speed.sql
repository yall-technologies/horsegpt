-- Undo for 20261219150000_horsegpt_my_horses_list_speed.sql (My Horses W13): puts back the 20261219052000 my_horses
-- and removes my_listed_animals and the two name search indexes.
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
  where a.owner_id = (select auth.uid()) or horsegpt.has_animal_tie(a.id)
  order by lower(a.name);
$$;
drop function if exists horsegpt.my_listed_animals();
drop index if exists horsegpt.animals_name_fold_trgm;
drop index if exists horsegpt.animals_barn_name_fold_trgm;
