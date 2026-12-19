-- Undo for migrations/20261219052000_horsegpt_e0_horse_places.sql (step E0, horse place visibility switch).
-- Puts everything back as it was on main 0849f9f: members read the two place columns of horsegpt.animals straight
-- from the table again, my_horses() and profile_horses() read the columns again, the place-tie and place-history
-- rules are removed, new horses and pages start as 'members' again, and the owners' picks and admin defaults are
-- removed (admin changes stay in the audit log). No horse data moves: the place never left the horse row.
-- Built-in checks: horse, tie and place counts unchanged.

create temp table _e0_undo_before as
select (select count(*) from horsegpt.animals) animals,
       (select count(*) from horsegpt.animal_ties) ties,
       (select count(*) from horsegpt.animals where lives_at_profile_id is not null or lives_at_text is not null) places;

drop policy if exists animals_public_read on horsegpt.animals;
drop policy if exists profiles_public_read on horsegpt.profiles;
revoke select on horsegpt.animals from anon;
revoke select on horsegpt.profiles from anon;
revoke execute on function horsegpt.horse_place(uuid) from anon;
drop function if exists horsegpt.public_owner_ok(uuid);
drop trigger if exists animals_audience_sync on horsegpt.animals;
drop trigger if exists profiles_audience_sync on horsegpt.profiles;
drop function if exists horsegpt.sync_audience();
alter table horsegpt.animals drop column if exists audience;
alter table horsegpt.profiles drop column if exists audience;
drop function if exists horsegpt.visibility_default_audience(text);
drop function if exists horsegpt.audience_to_visibility(text);
drop policy if exists animal_ties_place_private on horsegpt.animal_ties;
drop policy if exists horse_revisions_place_private on horsegpt.horse_revisions;

CREATE OR REPLACE FUNCTION "horsegpt"."my_horses"() RETURNS TABLE("id" "uuid", "name" "text", "barn_name" "text", "unnamed" boolean, "species" "text", "breed" "text", "sex" "text", "color" "text", "foal_year" integer, "jobs" "text"[], "sale_status" "text", "lives_at_text" "text", "lives_at_profile_id" "uuid", "photo_path" "text", "registry_ref" "text", "visibility" "text", "my_role" "text", "in_foal" boolean)
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select a.id, a.name, a.barn_name, a.unnamed, a.species, a.breed, a.sex, a.color, a.foal_year, a.jobs, a.sale_status,
         a.lives_at_text, a.lives_at_profile_id, a.photo_path, a.registry_ref, a.visibility,
         case when a.owner_id = (select auth.uid()) then 'owner' else (
           select string_agg(distinct t.role, ',') from horsegpt.animal_ties t
           where t.animal_id = a.id and t.status = 'active' and t.party_user_id = (select auth.uid())) end,
         exists (select 1 from horsegpt.breedings b where b.mare_animal_id = a.id and b.status = 'in_foal')
  from horsegpt.animals a
  where a.owner_id = (select auth.uid()) or horsegpt.has_animal_tie(a.id)
  order by lower(a.name);
$$;

CREATE OR REPLACE FUNCTION "horsegpt"."profile_horses"("p_profile" "uuid", "p_roles" "text"[] DEFAULT NULL::"text"[]) RETURNS TABLE("animal_id" "uuid", "name" "text", "role" "text", "start_date" "date", "end_date" "date")
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select a.id, a.name, t.role, t.start_date, t.end_date
  from horsegpt.animal_ties t join horsegpt.animals a on a.id = t.animal_id
  where t.party_profile_id = p_profile and t.status in ('active', 'ended') and (p_roles is null or t.role = any (p_roles))
  union
  select a.id, a.name, case when a.farm_id = p_profile then 'farm' else 'lives_at' end, null::date, null::date
  from horsegpt.animals a
  where (a.farm_id = p_profile or a.lives_at_profile_id = p_profile)
    and (p_roles is null or 'lives_at' = any (p_roles) or 'farm' = any (p_roles))
  order by 2;
$$;

alter table horsegpt.animals alter column visibility set default 'members';
alter table horsegpt.profiles alter column visibility set default 'members';

drop function if exists horsegpt.horses_placed_at(uuid);
drop function if exists horsegpt.horse_place(uuid);
drop function if exists horsegpt.admin_set_visibility_default(text, text, text);
drop function if exists horsegpt.horse_field_audiences(uuid);
drop function if exists horsegpt.horse_set_field_audience(uuid, text, text);
drop function if exists horsegpt.horse_field_allowed(uuid, text);
drop function if exists horsegpt.horse_team(uuid);
drop function if exists horsegpt.horse_owner_or_parent(uuid);
drop function if exists horsegpt.horse_field_audience(uuid, text);
drop function if exists horsegpt.visibility_default_row(text);
drop table if exists horsegpt.horse_field_settings;
drop table if exists horsegpt.visibility_defaults;

-- Read right back on the whole table (the column grants are removed first, then the table grant is restored).
do $$
declare v_cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into v_cols
  from information_schema.columns
  where table_schema = 'horsegpt' and table_name = 'animals'
    and column_name not in ('lives_at_profile_id', 'lives_at_text');
  execute format('revoke select (%s) on horsegpt.animals from authenticated', v_cols);
end $$;
grant select on horsegpt.animals to authenticated;

do $$
declare b record;
begin
  select * into b from _e0_undo_before;
  if (select count(*) from horsegpt.animals) <> b.animals then raise exception 'E0 undo check: horse count changed'; end if;
  if (select count(*) from horsegpt.animal_ties) <> b.ties then raise exception 'E0 undo check: tie count changed'; end if;
  if (select count(*) from horsegpt.animals where lives_at_profile_id is not null or lives_at_text is not null) <> b.places then
    raise exception 'E0 undo check: place count changed';
  end if;
  if not has_column_privilege('authenticated', 'horsegpt.animals', 'lives_at_text', 'select') then
    raise exception 'E0 undo check: read right not restored';
  end if;
  raise notice 'E0 undo check ok: % horses, % ties, % places unchanged', b.animals, b.ties, b.places;
end $$;
drop table _e0_undo_before;
