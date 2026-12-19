-- Step E0 of the My Horses switch-over (StableBook spec, Part B, 6.5 and 6.8; Kinnon's pick D10, Dec 19 05:18 UTC),
-- reworked Dec 19 05:35 UTC on Kinnon's no-hard-coding rule: who sees a horse detail is a per-horse owner setting.
-- NOT applied to live: waits for Kinnon's go by name. Undo: undo/UNDO_20261219052000_horsegpt_e0_horse_places.sql
--
-- What it does, in order:
--   1. New lockbox table horsegpt_lockbox.horse_places (one row per horse), no rights for members or visitors.
--      Copies the two place columns of horsegpt.animals (lives_at_profile_id, lives_at_text) into it.
--   2. A trigger keeps that copy current, so the app's save paths keep working until the columns go in step C2.
--   3. Members can no longer read those two columns straight from the table; every other column reads as before.
--      The place is read through horse_place(horse), which applies the horse's setting.
--   4. horse_field_groups (one row per kind of detail; first row "place", default Public) and horse_field_settings
--      (the owner's pick per horse). Owner picks Public, Members, Team or Only me on Edit horse; an admin changes the
--      default on Admin > Horse privacy, logged in the audit log. With the default left at Public, members see the
--      place exactly as today; an owner who narrows it is protected by the database.
--   5. my_horses() and profile_horses() read the place through the setting.
--   6. "Lives at" and "stands at" ties and place history in horse_revisions follow the same setting.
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

-- 4. Who may see each kind of horse detail: one setting per horse, picked by its owner. A horse with no pick uses the
--    default for that kind of detail, which an admin changes on Admin > Horse privacy (logged). Starts at Public.
--    Audiences: public (anyone who can see the horse), members (same, for signed-in members), team (owner, tied
--    helpers, barn team, place page owner, linked parent) and owner (owner and a linked parent only).
create table horsegpt.horse_field_groups (
  key text primary key check (key ~ '^[a-z_]{2,40}$'),
  label text not null check (char_length(label) between 2 and 80),
  default_audience text not null check (default_audience in ('public', 'members', 'team', 'owner')),
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table horsegpt.horse_field_groups owner to postgres;
alter table horsegpt.horse_field_groups enable row level security;
alter table horsegpt.horse_field_groups force row level security;
revoke all on horsegpt.horse_field_groups from public, anon, authenticated;
grant select on horsegpt.horse_field_groups to authenticated;
grant all on horsegpt.horse_field_groups to service_role;
create policy horse_field_groups_read on horsegpt.horse_field_groups for select to authenticated using (true);
insert into horsegpt.horse_field_groups (key, label, default_audience)
values ('place', 'Where the horse lives or stands', 'public');

create table horsegpt.horse_field_settings (
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  group_key text not null references horsegpt.horse_field_groups (key) on delete cascade,
  audience text not null check (audience in ('public', 'members', 'team', 'owner')),
  set_by uuid,
  set_at timestamptz not null default now(),
  primary key (animal_id, group_key)
);
alter table horsegpt.horse_field_settings owner to postgres;
alter table horsegpt.horse_field_settings enable row level security;
alter table horsegpt.horse_field_settings force row level security;
revoke all on horsegpt.horse_field_settings from public, anon, authenticated;
grant all on horsegpt.horse_field_settings to service_role;

create function horsegpt.horse_field_audience(p_animal uuid, p_group text) returns text
  language sql stable security definer set search_path = '' as $$
  select coalesce((select s.audience from horsegpt.horse_field_settings s where s.animal_id = p_animal and s.group_key = p_group),
                  (select g.default_audience from horsegpt.horse_field_groups g where g.key = p_group));
$$;
alter function horsegpt.horse_field_audience(uuid, text) owner to postgres;

-- Owner, or a linked parent or guardian of a minor who owns the horse ("owner" level).
create function horsegpt.horse_owner_or_parent(p_animal uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and (
       exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = (select auth.uid()))
    or exists (select 1 from horsegpt_lockbox.guardian_links g
               join horsegpt_lockbox.links l on l.link_id = g.minor_link
               join horsegpt.accounts ac on ac.user_id = l.user_id
               where g.guardian_link = horsegpt_lockbox.my_link() and g.approved_at is not null and g.ended_at is null
                 and (ac.age_group = '13_17' or ac.is_18_plus is false)
                 and l.user_id = (select a.owner_id from horsegpt.animals a where a.id = p_animal)));
$$;
alter function horsegpt.horse_owner_or_parent(uuid) owner to postgres;

-- The horse's team ("team" level).
create function horsegpt.horse_team(p_animal uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) uid)
  select me.uid is not null and (
       horsegpt.horse_owner_or_parent(p_animal)
    or horsegpt.has_animal_tie(p_animal)
    or p_animal = any (horsegpt.my_care_animal_ids())
    or exists (select 1 from horsegpt_lockbox.horse_places hp join horsegpt.profiles p on p.id = hp.place_page_id
               where hp.animal_id = p_animal and p.owner_id = me.uid)
    or exists (select 1 from horsegpt_lockbox.guardian_links g
               join horsegpt_lockbox.links l on l.link_id = g.minor_link
               join horsegpt.accounts ac on ac.user_id = l.user_id
               join horsegpt.animal_ties t on t.party_user_id = l.user_id
               where g.guardian_link = horsegpt_lockbox.my_link() and g.approved_at is not null and g.ended_at is null
                 and (ac.age_group = '13_17' or ac.is_18_plus is false)
                 and t.animal_id = p_animal and t.status = 'active' and (t.end_date is null or t.end_date >= current_date)))
  from me;
$$;
alter function horsegpt.horse_team(uuid) owner to postgres;

create function horsegpt.horse_field_allowed(p_animal uuid, p_group text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select case horsegpt.horse_field_audience(p_animal, p_group)
    when 'owner' then horsegpt.horse_owner_or_parent(p_animal)
    when 'team' then horsegpt.horse_team(p_animal)
    when 'members' then horsegpt.horse_team(p_animal) or horsegpt.can_view_animal(p_animal)
    when 'public' then horsegpt.horse_team(p_animal) or horsegpt.can_view_animal(p_animal)
    else false end;
$$;
alter function horsegpt.horse_field_allowed(uuid, text) owner to postgres;

-- The owner picks, per horse. p_audience null = back to the default.
create function horsegpt.horse_set_field_audience(p_animal uuid, p_group text, p_audience text) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = (select auth.uid())) then
    raise exception 'HG_NOT_ALLOWED: only the horse''s owner can change who sees this' using errcode = '42501';
  end if;
  if not exists (select 1 from horsegpt.horse_field_groups g where g.key = p_group) then
    raise exception 'HG_NOT_FOUND: no such detail' using errcode = '22023';
  end if;
  if p_audience is null then
    delete from horsegpt.horse_field_settings where animal_id = p_animal and group_key = p_group;
  else
    insert into horsegpt.horse_field_settings (animal_id, group_key, audience, set_by)
    values (p_animal, p_group, p_audience, (select auth.uid()))
    on conflict (animal_id, group_key) do update set audience = excluded.audience, set_by = excluded.set_by, set_at = now();
  end if;
end $$;
alter function horsegpt.horse_set_field_audience(uuid, text, text) owner to postgres;

-- What the owner sees on Edit horse: each detail, its current audience, and whether that is the default.
create function horsegpt.horse_field_audiences(p_animal uuid)
  returns table (group_key text, label text, audience text, is_default boolean, default_audience text)
  language sql stable security definer set search_path = '' as $$
  select g.key, g.label, coalesce(s.audience, g.default_audience), s.audience is null, g.default_audience
  from horsegpt.horse_field_groups g
  left join horsegpt.horse_field_settings s on s.animal_id = p_animal and s.group_key = g.key
  where horsegpt.horse_owner_or_parent(p_animal)
  order by g.label;
$$;
alter function horsegpt.horse_field_audiences(uuid) owner to postgres;

-- Admin changes the default for horses whose owner hasn't picked. Logged in the audit log with the reason.
create function horsegpt.admin_set_horse_field_default(p_group text, p_audience text, p_reason text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_before text;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change this' using errcode = '42501'; end if;
  if char_length(coalesce(btrim(p_reason), '')) < 5 then
    raise exception 'HG_REASON: write a reason of at least 5 letters' using errcode = '22023';
  end if;
  select default_audience into v_before from horsegpt.horse_field_groups where key = p_group for update;
  if not found then raise exception 'HG_NOT_FOUND: no such detail' using errcode = '22023'; end if;
  update horsegpt.horse_field_groups set default_audience = p_audience, updated_by = (select auth.uid()), updated_at = now()
   where key = p_group;
  perform horsegpt.audit_write('horse_field.default', 'horse_field_group', p_group, jsonb_build_object('audience', v_before),
                               jsonb_build_object('audience', p_audience), p_reason);
end $$;
alter function horsegpt.admin_set_horse_field_default(text, text, text) owner to postgres;

create function horsegpt.horse_place(p_animal uuid) returns table (place_page_id uuid, place_text text)
  language sql stable security definer set search_path = '' as $$
  select hp.place_page_id, hp.place_text from horsegpt_lockbox.horse_places hp
  where hp.animal_id = p_animal and horsegpt.horse_field_allowed(p_animal, 'place');
$$;
alter function horsegpt.horse_place(uuid) owner to postgres;

create function horsegpt.horses_placed_at(p_profile uuid) returns setof uuid
  language sql stable security definer set search_path = '' as $$
  select hp.animal_id from horsegpt_lockbox.horse_places hp
  where hp.place_page_id = p_profile and horsegpt.horse_field_allowed(hp.animal_id, 'place');
$$;
alter function horsegpt.horses_placed_at(uuid) owner to postgres;

do $$
declare f text;
begin
  foreach f in array array['horse_field_audience(uuid, text)', 'horse_owner_or_parent(uuid)', 'horse_team(uuid)',
    'horse_field_allowed(uuid, text)', 'horse_set_field_audience(uuid, text, text)', 'horse_field_audiences(uuid)',
    'admin_set_horse_field_default(text, text, text)', 'horse_place(uuid)', 'horses_placed_at(uuid)'] loop
    execute format('revoke all on function horsegpt.%s from public, anon', f);
    execute format('grant execute on function horsegpt.%s to authenticated, service_role', f);
  end loop;
end $$;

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

-- 6. Place ties (lives at, stands at) and place history follow the same setting.
create policy animal_ties_place_private on horsegpt.animal_ties as restrictive for select to authenticated using (
  role not in ('lives_at', 'standing_location')
  or party_user_id = (select auth.uid())
  or created_by = (select auth.uid())
  or (party_profile_id is not null and party_profile_id = any ((select horsegpt.my_profile_ids())::uuid[]))
  or horsegpt.horse_field_allowed(animal_id, 'place'));

create policy horse_revisions_place_private on horsegpt.horse_revisions as restrictive for select to authenticated using (
  field not in ('lives_at_text', 'lives_at_profile_id')
  or horsegpt.horse_field_allowed(animal_id, 'place')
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
