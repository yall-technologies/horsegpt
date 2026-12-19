-- My Horses change file for build package W13 (load run ST-042): the member's horse list (my_horses) read every horse
-- in the database and asked has_animal_tie() once per row, so with 30,000 horses and 110,000 ties it took 1.3 s at
-- the 95th percentile (target 300 ms). Same rows, same columns, same order; it now starts from the member's own
-- horses and ties (with my role) through my_listed_animals(), then looks up place and in-foal for those rows only
-- (measured at that scale: 0.8 s before, about 0.11 s after).
-- A tie counts exactly as has_animal_tie() counts it: active, not past its end date, mine or a page I own, members only.
-- Undo: undo/UNDO_20261219150000_horsegpt_my_horses_list_speed.sql (puts the 20261219052000 version back).
-- Touches horsegpt only. Nothing in mail, fleet_ops or yalls_id.

-- The horses I own, plus those tied to me or to a page I own, a tie counted exactly as has_animal_tie() counts it:
-- active, not past its end date, members only; with my role on each (owner, or my own active tie roles, as before).
-- Walks only my own rows by index (owner_id, party_user_id, party_profile_id), so my_horses() reads animals by id
-- instead of checking every horse, and reads my roles without re-checking every tie's row rules.
create function horsegpt.my_listed_animals() returns table (animal_id uuid, my_role text)
  language sql stable security definer set search_path = '' rows 50 as $$
  with hits as (
    select a.id, true as owns, null::text as role from horsegpt.animals a where a.owner_id = (select auth.uid())
    union all
    select t.animal_id, false, t.role from horsegpt.animal_ties t
     where horsegpt.is_member() and t.status = 'active' and (t.end_date is null or t.end_date >= current_date)
       and t.party_user_id = (select auth.uid())
    union all
    select t.animal_id, false, null from horsegpt.animal_ties t join horsegpt.profiles p on p.id = t.party_profile_id
     where horsegpt.is_member() and t.status = 'active' and (t.end_date is null or t.end_date >= current_date)
       and p.owner_id = (select auth.uid()))
  select h.id, case when bool_or(h.owns) then 'owner' else string_agg(distinct h.role, ',') end
    from hits h group by h.id;
$$;
alter function horsegpt.my_listed_animals() owner to postgres;
revoke all on function horsegpt.my_listed_animals() from public, anon;
grant execute on function horsegpt.my_listed_animals() to authenticated, service_role;

create or replace function horsegpt.my_horses() returns table (id uuid, name text, barn_name text, unnamed boolean,
  species text, breed text, sex text, color text, foal_year integer, jobs text[], sale_status text, lives_at_text text,
  lives_at_profile_id uuid, photo_path text, registry_ref text, visibility text, my_role text, in_foal boolean)
  language sql stable set search_path = '' as $$
  -- My horses are picked first (by id, with my role), then place and in-foal are looked up for those rows only.
  -- The animals read stays under the member's own row rules.
  with picked as materialized (select l.animal_id, l.my_role from horsegpt.my_listed_animals() l),
  mine as materialized (
    select a.id, a.name, a.barn_name, a.unnamed, a.species, a.breed, a.sex, a.color, a.foal_year, a.jobs, a.sale_status,
           a.photo_path, a.registry_ref, a.visibility, p.my_role
      from picked p join horsegpt.animals a on a.id = p.animal_id)
  select a.id, a.name, a.barn_name, a.unnamed, a.species, a.breed, a.sex, a.color, a.foal_year, a.jobs, a.sale_status,
         pl.place_text, pl.place_page_id, a.photo_path, a.registry_ref, a.visibility, a.my_role,
         exists (select 1 from horsegpt.breedings b where b.mare_animal_id = a.id and b.status = 'in_foal')
  from mine a
  left join lateral horsegpt.horse_place(a.id) pl on true
  order by lower(a.name);
$$;

-- Load run ST-046: horse name search (public_horse_search) folded every public horse's name on each search (0.64 s at
-- the 95th percentile over 32,000 horses). Trigram indexes on the folded name and call name let the "contains" match
-- use an index. word_fold is immutable, so the index stays in step on its own.
create index if not exists animals_name_fold_trgm on horsegpt.animals using gin (horsegpt.word_fold(name) extensions.gin_trgm_ops);
create index if not exists animals_barn_name_fold_trgm on horsegpt.animals using gin (horsegpt.word_fold(coalesce(barn_name, '')) extensions.gin_trgm_ops);
