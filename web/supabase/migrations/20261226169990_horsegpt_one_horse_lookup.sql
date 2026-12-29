-- The horses a member owns or looks after, with the details the screens show, in one lookup. Give it a horse and it reads
-- only that horse, with the same check as my_care_horses. Nothing old is changed or removed.
-- Undo: web/supabase/undo/UNDO_20261226169990_horsegpt_one_horse_lookup.sql

-- Which horses the caller may open: the same two steps as my_care_horses (a link to the horse, then _horse_can).
create or replace function horsegpt._my_care_horse_ids(p_animals uuid[] default null)
returns setof uuid language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null then return; end if;
  if p_animals is null then
    return query
      select c.id from (
        select a.id from horsegpt.animals a where a.owner_id = v_me
        union select s.animal_id from horsegpt.horse_shares s where s.user_id = v_me and s.revoked_at is null
        union select bh.animal_id from horsegpt.barn_horses bh where bh.ended_on is null and horsegpt.barn_can(bh.barn_id, 'any')
        union select a.id from horsegpt.animals a where a.farm_id is not null and horsegpt.barn_can(a.farm_id, 'any')) c
      where horsegpt._horse_can(v_me, c.id, null, false);
  else
    return query
      select a.id from horsegpt.animals a
      where a.id = any (p_animals)
        and (a.owner_id = v_me
          or exists (select 1 from horsegpt.horse_shares s where s.animal_id = a.id and s.user_id = v_me and s.revoked_at is null)
          or exists (select 1 from horsegpt.barn_horses bh where bh.animal_id = a.id and bh.ended_on is null and horsegpt.barn_can(bh.barn_id, 'any'))
          or (a.farm_id is not null and horsegpt.barn_can(a.farm_id, 'any')))
        and horsegpt._horse_can(v_me, a.id, null, false);
  end if;
end $$;
revoke all on function horsegpt._my_care_horse_ids(uuid[]) from public, anon;
grant execute on function horsegpt._my_care_horse_ids(uuid[]) to authenticated, service_role;

-- Runs as the caller, so the row rules on animals still decide what comes back.
create or replace function horsegpt.my_care_horse_cards(p_animals uuid[] default null)
returns table (id uuid, name text, barn_name text, breed text, sex text, color text, foal_year integer, registry_ref text)
language sql stable security invoker set search_path = '' as $$
  select a.id, a.name, a.barn_name, a.breed, a.sex, a.color, a.foal_year::integer, a.registry_ref
    from horsegpt.animals a
   where a.id = any (array(select horsegpt._my_care_horse_ids(p_animals))) and a.hidden_at is null
   order by coalesce(a.barn_name, a.name), a.id
   limit 1000;
$$;
revoke all on function horsegpt.my_care_horse_cards(uuid[]) from public, anon;
grant execute on function horsegpt.my_care_horse_cards(uuid[]) to authenticated, service_role;
