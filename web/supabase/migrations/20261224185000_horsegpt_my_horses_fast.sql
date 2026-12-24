-- "My horses" checked every horse in the app, one by one, so it slowed down for everyone as horses were added. The event page,
-- the entry form and many other screens wait for it. It now starts from the list of horses you own or are tied to.
-- Same answer as before; reads only.
CREATE OR REPLACE FUNCTION horsegpt.my_horses()
 RETURNS TABLE(id uuid, name text, barn_name text, unnamed boolean, species text, breed text, sex text, color text, foal_year integer, jobs text[], sale_status text, lives_at_text text, lives_at_profile_id uuid, photo_path text, registry_ref text, visibility text, my_role text, in_foal boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select a.id, a.name, a.barn_name, a.unnamed, a.species, a.breed, a.sex, a.color, a.foal_year, a.jobs, a.sale_status,
         pl.place_text, pl.place_page_id, a.photo_path, a.registry_ref, a.visibility,
         case when a.owner_id = (select auth.uid()) then 'owner' else (
           select string_agg(distinct t.role, ',') from horsegpt.animal_ties t
           where t.animal_id = a.id and t.status = 'active' and t.party_user_id = (select auth.uid())) end,
         exists (select 1 from horsegpt.breedings b where b.mare_animal_id = a.id and b.status = 'in_foal')
  from horsegpt.animals a
  left join lateral horsegpt.horse_place(a.id) pl on true
  where a.owner_id = (select auth.uid()) or a.id = any ((select horsegpt.my_tied_animal_ids(1))::uuid[])
  order by lower(a.name);
$function$
;
