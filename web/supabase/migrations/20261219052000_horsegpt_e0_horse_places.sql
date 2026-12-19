-- Step E0 of the My Horses switch-over (StableBook spec, Part B, 6.5 and 6.8; Kinnon's pick D10, Dec 19 05:18 UTC).
-- Closes a gap: any signed-in member could read where a members-only horse lives. NOT applied to live: waits for
-- Kinnon's go by name. Undo: undo/UNDO_20261219052000_horsegpt_e0_horse_places.sql
--
-- What it does, in order:
--   1. New lockbox table horsegpt_lockbox.horse_places (one row per horse) with no rights for members or visitors.
--      Copies the two place columns from horsegpt.animals (lives_at_profile_id, lives_at_text) into it.
--   2. Keeps the copy current: a trigger on horsegpt.animals writes every place change into the lockbox, so the app's
--      existing save paths keep working until the old columns are removed in step C2.
--   3. Takes away members' right to READ those two columns of horsegpt.animals (they can still set them on their own
--      horse). Every other column stays readable exactly as before.
--   4. horsegpt.horse_place(horse) gives the place only to: the owner, anyone with an active tie to the horse (any
--      level), the barn team (my_care_animal_ids: barn owner, barn members, horse shares), the owner of the place page,
--      and a linked parent or guardian of a minor who owns or is tied to the horse.
--   5. my_horses() and profile_horses() read the place through that check instead of the columns.
--   6. Place ties ("lives at", role lives_at) and place history rows in horse_revisions are hidden from everyone
--      who fails the same check.
-- Built-in checks: horse, tie and history counts are the same before and after; lockbox rows = horses with a place.
-- Touches only horsegpt and horsegpt_lockbox. Nothing in mail, fleet_ops or yalls_id.

create temp table _e0_before as
select (select count(*) from horsegpt.animals) animals,
       (select count(*) from horsegpt.animal_ties) ties,
       (select count(*) from horsegpt.horse_revisions) revisions,
       (select count(*) from horsegpt.animals where lives_at_profile_id is not null or lives_at_text is not null) places;

-- 1. The lockbox table and the copy.
create table horsegpt_lockbox.horse_places (
  animal_id uuid primary key references horsegpt.animals (id) on delete cascade,
  place_page_id uuid references horsegpt.profiles (id) on delete set null,
  place_text text check (place_text is null or char_length(place_text) <= 120),
  set_by uuid,
  set_at timestamptz not null default now()
);
create index horse_places_page_idx on horsegpt_lockbox.horse_places (place_page_id);
alter table horsegpt_lockbox.horse_places owner to postgres;
alter table horsegpt_lockbox.horse_places enable row level security;
alter table horsegpt_lockbox.horse_places force row level security;
revoke all on horsegpt_lockbox.horse_places from public, anon, authenticated;
grant all on horsegpt_lockbox.horse_places to service_role;

insert into horsegpt_lockbox.horse_places (animal_id, place_page_id, place_text, set_by, set_at)
select a.id, a.lives_at_profile_id, a.lives_at_text, a.owner_id, a.updated_at
from horsegpt.animals a
where a.lives_at_profile_id is not null or a.lives_at_text is not null;

-- 2. Keep the lockbox current while the old columns still exist.
create function horsegpt.animals_sync_place() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.lives_at_profile_id is null and new.lives_at_text is null then
    delete from horsegpt_lockbox.horse_places where animal_id = new.id;
  else
    insert into horsegpt_lockbox.horse_places (animal_id, place_page_id, place_text, set_by, set_at)
    values (new.id, new.lives_at_profile_id, new.lives_at_text, coalesce((select auth.uid()), new.owner_id), now())
    on conflict (animal_id) do update
      set place_page_id = excluded.place_page_id, place_text = excluded.place_text,
          set_by = excluded.set_by, set_at = excluded.set_at;
  end if;
  return null;
end $$;
alter function horsegpt.animals_sync_place() owner to postgres;
revoke all on function horsegpt.animals_sync_place() from public, anon, authenticated;
create trigger animals_place_sync after insert or update of lives_at_profile_id, lives_at_text on horsegpt.animals
  for each row execute function horsegpt.animals_sync_place();

-- 3. Members can no longer read the two place columns. Every other column keeps its read right.
revoke select on horsegpt.animals from authenticated;
do $$
declare v_cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into v_cols
  from information_schema.columns
  where table_schema = 'horsegpt' and table_name = 'animals'
    and column_name not in ('lives_at_profile_id', 'lives_at_text');
  execute format('grant select (%s) on horsegpt.animals to authenticated', v_cols);
end $$;

-- 4. Who may see where a horse lives.
create function horsegpt.horse_place_allowed(p_animal uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) uid)
  select me.uid is not null and (
       exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = me.uid)
    or horsegpt.has_animal_tie(p_animal)
    or p_animal = any (horsegpt.my_care_animal_ids())
    or exists (select 1 from horsegpt_lockbox.horse_places hp join horsegpt.profiles p on p.id = hp.place_page_id
               where hp.animal_id = p_animal and p.owner_id = me.uid)
    or exists (select 1 from horsegpt_lockbox.guardian_links g
               join horsegpt_lockbox.links l on l.link_id = g.minor_link
               join horsegpt.accounts ac on ac.user_id = l.user_id
               where g.guardian_link = horsegpt_lockbox.my_link() and g.approved_at is not null and g.ended_at is null
                 and (ac.age_group = '13_17' or ac.is_18_plus is false)
                 and (l.user_id = (select a.owner_id from horsegpt.animals a where a.id = p_animal)
                      or exists (select 1 from horsegpt.animal_ties t
                                 where t.animal_id = p_animal and t.party_user_id = l.user_id and t.status = 'active'
                                   and (t.end_date is null or t.end_date >= current_date)))))
  from me;
$$;
alter function horsegpt.horse_place_allowed(uuid) owner to postgres;

create function horsegpt.horse_place(p_animal uuid) returns table (place_page_id uuid, place_text text)
  language sql stable security definer set search_path = '' as $$
  select hp.place_page_id, hp.place_text from horsegpt_lockbox.horse_places hp
  where hp.animal_id = p_animal and horsegpt.horse_place_allowed(p_animal);
$$;
alter function horsegpt.horse_place(uuid) owner to postgres;

create function horsegpt.horses_placed_at(p_profile uuid) returns setof uuid
  language sql stable security definer set search_path = '' as $$
  select hp.animal_id from horsegpt_lockbox.horse_places hp
  where hp.place_page_id = p_profile and horsegpt.horse_place_allowed(hp.animal_id);
$$;
alter function horsegpt.horses_placed_at(uuid) owner to postgres;

revoke all on function horsegpt.horse_place_allowed(uuid) from public, anon;
revoke all on function horsegpt.horse_place(uuid) from public, anon;
revoke all on function horsegpt.horses_placed_at(uuid) from public, anon;
grant execute on function horsegpt.horse_place_allowed(uuid) to authenticated, service_role;
grant execute on function horsegpt.horse_place(uuid) to authenticated, service_role;
grant execute on function horsegpt.horses_placed_at(uuid) to authenticated, service_role;

-- 5. The two readers that used the columns. Same names, inputs and outputs as before.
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

create or replace function horsegpt.profile_horses(p_profile uuid, p_roles text[] default null::text[])
  returns table (animal_id uuid, name text, role text, start_date date, end_date date)
  language sql stable set search_path = '' as $$
  select a.id, a.name, t.role, t.start_date, t.end_date
  from horsegpt.animal_ties t join horsegpt.animals a on a.id = t.animal_id
  where t.party_profile_id = p_profile and t.status in ('active', 'ended') and (p_roles is null or t.role = any (p_roles))
  union
  select a.id, a.name, case when a.farm_id = p_profile then 'farm' else 'lives_at' end, null::date, null::date
  from horsegpt.animals a
  where (a.farm_id = p_profile or a.id in (select horsegpt.horses_placed_at(p_profile)))
    and (p_roles is null or 'lives_at' = any (p_roles) or 'farm' = any (p_roles))
  order by 2;
$$;

-- 6. Place ties and place history only for people who pass the same check.
create policy animal_ties_place_private on horsegpt.animal_ties as restrictive for select to authenticated using (
  role <> 'lives_at'
  or party_user_id = (select auth.uid())
  or created_by = (select auth.uid())
  or (party_profile_id is not null and party_profile_id = any ((select horsegpt.my_profile_ids())::uuid[]))
  or horsegpt.horse_place_allowed(animal_id));

create policy horse_revisions_place_private on horsegpt.horse_revisions as restrictive for select to authenticated using (
  field not in ('lives_at_text', 'lives_at_profile_id')
  or horsegpt.horse_place_allowed(animal_id)
  or horsegpt.is_admin());

-- Built-in checks.
do $$
declare b record; v_lock bigint;
begin
  select * into b from _e0_before;
  select count(*) into v_lock from horsegpt_lockbox.horse_places;
  if (select count(*) from horsegpt.animals) <> b.animals then raise exception 'E0 check: horse count changed'; end if;
  if (select count(*) from horsegpt.animal_ties) <> b.ties then raise exception 'E0 check: tie count changed'; end if;
  if (select count(*) from horsegpt.horse_revisions) <> b.revisions then raise exception 'E0 check: history count changed'; end if;
  if v_lock <> b.places then raise exception 'E0 check: lockbox has % places, horses have %', v_lock, b.places; end if;
  if has_column_privilege('authenticated', 'horsegpt.animals', 'lives_at_text', 'select')
     or has_column_privilege('authenticated', 'horsegpt.animals', 'lives_at_profile_id', 'select') then
    raise exception 'E0 check: members can still read the place columns';
  end if;
  if not has_column_privilege('authenticated', 'horsegpt.animals', 'name', 'select') then
    raise exception 'E0 check: members lost read on other columns';
  end if;
  raise notice 'E0 check ok: % horses, % ties, % history rows, % places copied', b.animals, b.ties, b.revisions, v_lock;
end $$;
drop table _e0_before;
