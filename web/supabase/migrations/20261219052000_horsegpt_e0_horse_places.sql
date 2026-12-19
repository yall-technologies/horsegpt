-- Step E0 of the My Horses switch-over (StableBook spec, Part B; Kinnon's pick D10, Dec 19 05:18 UTC), redone Dec 19
-- under Kinnon's public-by-default rule (05:31-05:41 UTC): horses, where they live, and pages are public by default;
-- each owner can narrow a horse's place with a switch; every default is an admin setting, logged. No lockbox move.
-- NOT applied to live: waits for Kinnon's go by name. Undo: undo/UNDO_20261219052000_horsegpt_e0_horse_places.sql
--
-- What it does, in order:
--   1. The two place columns of horsegpt.animals (lives_at_profile_id, lives_at_text) stay on the horse row, but are
--      read through horse_place(horse), which applies the owner's switch. Every other column reads as before.
--   2. visibility_defaults (admin defaults, all starting Public: "place", "new_horse", "new_page") and
--      horse_field_settings (an owner's pick for one horse: Public, Members, Team or Only me). New horses and new
--      pages take their starting visibility from the admin default instead of a fixed value.
--   3. my_horses() and profile_horses() read the place through the switch.
--   4. "Lives at" and "stands at" ties and place history in horse_revisions follow the same switch.
-- Built-in checks: horse, tie, history and place counts are the same before and after.
-- Touches only horsegpt (it reads horsegpt_lockbox guardian links for the parent rule). Nothing in mail, fleet_ops or yalls_id.

create temp table _e0_before as
select (select count(*) from horsegpt.animals) animals,
       (select count(*) from horsegpt.animal_ties) ties,
       (select count(*) from horsegpt.horse_revisions) revisions,
       (select count(*) from horsegpt.animals where lives_at_profile_id is not null or lives_at_text is not null) places;

-- 0. The real audience of a horse and of a page, with Public allowed (Kinnon, Dec 19: public by default, like Facebook).
--    Additive: the old visibility column (members / team / private) stays and a trigger keeps the two in step, so old
--    code keeps working. Existing members-wide rows are Public; team stays team; private becomes owner. No rewrite of
--    rows that are already the widest choice.
alter table horsegpt.animals add column audience text not null default 'public'
  constraint animals_audience_check check (audience in ('public', 'members', 'team', 'owner'));
alter table horsegpt.profiles add column audience text not null default 'public'
  constraint profiles_audience_check check (audience in ('public', 'members', 'team', 'owner'));
select set_config('horsegpt.change_reason', 'E0: audience column added, kept in step with visibility', true);
update horsegpt.animals set audience = case visibility when 'team' then 'team' else 'owner' end
 where visibility in ('team', 'private');
update horsegpt.profiles set audience = case visibility when 'team' then 'team' else 'owner' end
 where visibility in ('team', 'private');

-- 1. The two place columns are read through the owner's switch (horse_place), not straight from the table.
--    Every other column keeps its read right. The data stays on the horse row.
revoke select on horsegpt.animals from authenticated;
-- Written out (no SQL built at run time: the database pipeline refuses that). Every column but the two place columns.
grant select (id, owner_id, farm_id, name, barn_name, species, breed, sex, color, foal_year, sire, dam, registry_ref, visibility,
  created_at, updated_at, photo_path, hidden_at, hidden_by, markings, jobs, sale_status, unnamed, foaled_on, audience)
  on horsegpt.animals to authenticated;

-- 2. Defaults live in visibility_defaults; an admin changes them on Admin > Visibility (logged). All start Public.
--    "place" is a per-horse switch the owner can narrow; "new_horse" and "new_page" are the starting visibility of a
--    new horse and a new page.
--    Audiences: public (anyone who can see the horse), members (same, for signed-in members), team (owner, tied
--    helpers, barn team, place page owner, linked parent) and owner (owner and a linked parent only).
create table horsegpt.visibility_defaults (
  key text primary key check (key ~ '^[a-z_]{2,40}$'),
  label text not null check (char_length(label) between 2 and 80),
  applies_to text not null check (applies_to in ('horse_field', 'new_horse', 'new_page')),
  default_audience text not null check (default_audience in ('public', 'members', 'team', 'owner')),
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table horsegpt.visibility_defaults owner to postgres;
alter table horsegpt.visibility_defaults enable row level security;
alter table horsegpt.visibility_defaults force row level security;
revoke all on horsegpt.visibility_defaults from public, anon, authenticated;
grant select on horsegpt.visibility_defaults to authenticated;
grant all on horsegpt.visibility_defaults to service_role;
create policy visibility_defaults_read on horsegpt.visibility_defaults for select to authenticated using (true);
insert into horsegpt.visibility_defaults (key, label, applies_to, default_audience) values
  ('place', 'Where a horse lives or stands', 'horse_field', 'public'),
  ('new_horse', 'A new horse', 'new_horse', 'public'),
  ('new_page', 'A new page (person, barn, business)', 'new_page', 'public');

-- Old visibility column of a new horse or page, from the admin default. That column only has members, team and
-- private, so Public and Members both map to members there; the new audience column (step 0) keeps Public as Public.
create function horsegpt.visibility_default_row(p_key text) returns text
  language sql stable security definer set search_path = '' as $$
  select coalesce((select case d.default_audience when 'team' then 'team' when 'owner' then 'private' else 'members' end
                   from horsegpt.visibility_defaults d where d.key = p_key), 'members');
$$;
alter function horsegpt.visibility_default_row(text) owner to postgres;
alter table horsegpt.animals alter column visibility set default horsegpt.visibility_default_row('new_horse');
alter table horsegpt.profiles alter column visibility set default horsegpt.visibility_default_row('new_page');

-- Starting audience of a new horse or page: the admin default itself, so Public saves as Public.
create function horsegpt.visibility_default_audience(p_key text) returns text
  language sql stable security definer set search_path = '' as $$
  select coalesce((select d.default_audience from horsegpt.visibility_defaults d where d.key = p_key), 'public');
$$;
alter function horsegpt.visibility_default_audience(text) owner to postgres;
create function horsegpt.audience_to_visibility(p_audience text) returns text
  language sql immutable set search_path = '' as $$
  select case p_audience when 'team' then 'team' when 'owner' then 'private' else 'members' end;
$$;
alter function horsegpt.audience_to_visibility(text) owner to postgres;
alter table horsegpt.animals alter column audience set default horsegpt.visibility_default_audience('new_horse');
alter table horsegpt.profiles alter column audience set default horsegpt.visibility_default_audience('new_page');

-- Keeps audience and the old visibility column in step. Audience wins when it is written; a visibility written by old
-- code on purpose (narrower than the default) sets the audience; a visibility of members keeps Public or Members.
create function horsegpt.sync_audience() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.audience is null then new.audience := horsegpt.visibility_default_audience(tg_argv[0]); end if;
    if new.visibility is distinct from horsegpt.visibility_default_row(tg_argv[0])
       and new.visibility is distinct from horsegpt.audience_to_visibility(new.audience) then
      new.audience := case new.visibility when 'team' then 'team' when 'private' then 'owner' else 'public' end;
    end if;
  elsif new.audience is distinct from old.audience then
    null;
  elsif new.visibility is distinct from old.visibility then
    new.audience := case new.visibility when 'team' then 'team' when 'private' then 'owner'
                      else case when old.audience in ('public', 'members') then old.audience else 'public' end end;
  end if;
  new.visibility := horsegpt.audience_to_visibility(new.audience);
  return new;
end $$;
alter function horsegpt.sync_audience() owner to postgres;
revoke all on function horsegpt.sync_audience() from public, anon, authenticated;
create trigger animals_audience_sync before insert or update of audience, visibility on horsegpt.animals
  for each row execute function horsegpt.sync_audience('new_horse');
create trigger profiles_audience_sync before insert or update of audience, visibility on horsegpt.profiles
  for each row execute function horsegpt.sync_audience('new_page');

create table horsegpt.horse_field_settings (
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  group_key text not null references horsegpt.visibility_defaults (key) on delete cascade,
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
                  (select g.default_audience from horsegpt.visibility_defaults g where g.key = p_group));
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
    or exists (select 1 from horsegpt.animals a join horsegpt.profiles p on p.id = a.lives_at_profile_id
               where a.id = p_animal and p.owner_id = me.uid)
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
  if not exists (select 1 from horsegpt.visibility_defaults g where g.key = p_group and g.applies_to = 'horse_field') then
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
  from horsegpt.visibility_defaults g
  left join horsegpt.horse_field_settings s on s.animal_id = p_animal and s.group_key = g.key
  where horsegpt.horse_owner_or_parent(p_animal) and g.applies_to = 'horse_field'
  order by g.label;
$$;
alter function horsegpt.horse_field_audiences(uuid) owner to postgres;

-- Admin changes a default (the place switch for horses whose owner hasn't picked, new horses, new pages). Logged.
create function horsegpt.admin_set_visibility_default(p_group text, p_audience text, p_reason text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_before text;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change this' using errcode = '42501'; end if;
  if char_length(coalesce(btrim(p_reason), '')) < 5 then
    raise exception 'HG_REASON: write a reason of at least 5 letters' using errcode = '22023';
  end if;
  select default_audience into v_before from horsegpt.visibility_defaults where key = p_group for update;
  if not found then raise exception 'HG_NOT_FOUND: no such detail' using errcode = '22023'; end if;
  update horsegpt.visibility_defaults set default_audience = p_audience, updated_by = (select auth.uid()), updated_at = now()
   where key = p_group;
  perform horsegpt.audit_write('visibility.default', 'visibility_default', p_group, jsonb_build_object('audience', v_before),
                               jsonb_build_object('audience', p_audience), p_reason);
end $$;
alter function horsegpt.admin_set_visibility_default(text, text, text) owner to postgres;

create function horsegpt.horse_place(p_animal uuid) returns table (place_page_id uuid, place_text text)
  language sql stable security definer set search_path = '' as $$
  select a.lives_at_profile_id, a.lives_at_text from horsegpt.animals a
  where a.id = p_animal and (a.lives_at_profile_id is not null or a.lives_at_text is not null)
    and horsegpt.horse_field_allowed(p_animal, 'place');
$$;
alter function horsegpt.horse_place(uuid) owner to postgres;

create function horsegpt.horses_placed_at(p_profile uuid) returns setof uuid
  language sql stable security definer set search_path = '' as $$
  select a.id from horsegpt.animals a
  where a.lives_at_profile_id = p_profile and horsegpt.horse_field_allowed(a.id, 'place');
$$;
alter function horsegpt.horses_placed_at(uuid) owner to postgres;

-- Written out (no SQL built at run time).
revoke all on function horsegpt.visibility_default_row(text) from public, anon;
grant execute on function horsegpt.visibility_default_row(text) to authenticated, service_role;
revoke all on function horsegpt.visibility_default_audience(text) from public, anon;
grant execute on function horsegpt.visibility_default_audience(text) to authenticated, service_role;
revoke all on function horsegpt.audience_to_visibility(text) from public, anon;
grant execute on function horsegpt.audience_to_visibility(text) to authenticated, service_role;
revoke all on function horsegpt.horse_field_audience(uuid, text) from public, anon;
grant execute on function horsegpt.horse_field_audience(uuid, text) to authenticated, service_role;
revoke all on function horsegpt.horse_owner_or_parent(uuid) from public, anon;
grant execute on function horsegpt.horse_owner_or_parent(uuid) to authenticated, service_role;
revoke all on function horsegpt.horse_team(uuid) from public, anon;
grant execute on function horsegpt.horse_team(uuid) to authenticated, service_role;
revoke all on function horsegpt.horse_field_allowed(uuid, text) from public, anon;
grant execute on function horsegpt.horse_field_allowed(uuid, text) to authenticated, service_role;
revoke all on function horsegpt.horse_set_field_audience(uuid, text, text) from public, anon;
grant execute on function horsegpt.horse_set_field_audience(uuid, text, text) to authenticated, service_role;
revoke all on function horsegpt.horse_field_audiences(uuid) from public, anon;
grant execute on function horsegpt.horse_field_audiences(uuid) to authenticated, service_role;
revoke all on function horsegpt.admin_set_visibility_default(text, text, text) from public, anon;
grant execute on function horsegpt.admin_set_visibility_default(text, text, text) to authenticated, service_role;
revoke all on function horsegpt.horse_place(uuid) from public, anon;
grant execute on function horsegpt.horse_place(uuid) to authenticated, service_role;
revoke all on function horsegpt.horses_placed_at(uuid) from public, anon;
grant execute on function horsegpt.horses_placed_at(uuid) to authenticated, service_role;

-- 3. The two readers that used the columns. Same names, inputs and outputs as before.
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

-- 4. Place ties (lives at, stands at) and place history follow the same setting.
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

-- 5. Public means public (Kinnon, Dec 19, "like Facebook"): a visitor who is not signed in can read a Public horse or
--    page. Never a hidden one, never one owned by a minor or a closed account (minor safety rule), never the two place
--    columns straight from the table (the place goes through horse_place and the owner's switch), and never the
--    admin-only columns or map points. Reading only; visitors write nothing.
create function horsegpt.public_owner_ok(p_owner uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select p_owner is not null and horsegpt.account_active(p_owner) and not exists (
    select 1 from horsegpt.accounts ac where ac.user_id = p_owner and (ac.age_group = '13_17' or ac.is_18_plus is false));
$$;
alter function horsegpt.public_owner_ok(uuid) owner to postgres;
revoke all on function horsegpt.public_owner_ok(uuid) from public;
grant execute on function horsegpt.public_owner_ok(uuid) to anon, authenticated, service_role;
-- Written out (no SQL built at run time). Visitors read every column but the place columns and the moderation notes.
grant select (id, owner_id, farm_id, name, barn_name, species, breed, sex, color, foal_year, sire, dam, registry_ref, visibility,
  created_at, updated_at, photo_path, hidden_at, markings, jobs, sale_status, unnamed, foaled_on, audience)
  on horsegpt.animals to anon;
grant select (id, kind, slug, name, is_minor, owner_id, about, city, state, website, disciplines, event_start, event_end, venue,
  visibility, created_at, updated_at, photo_path, hidden_at, claim_status, verified_at, disambiguation, related_links, directory_ref,
  service_kind, audience)
  on horsegpt.profiles to anon;
create policy animals_public_read on horsegpt.animals for select to anon
  using (audience = 'public' and hidden_at is null and horsegpt.public_owner_ok(owner_id));
create policy profiles_public_read on horsegpt.profiles for select to anon
  using (audience = 'public' and hidden_at is null and not is_minor and horsegpt.public_owner_ok(owner_id));

-- The place of a Public horse whose place switch is Public is readable by a visitor too.
create or replace function horsegpt.horse_field_allowed(p_animal uuid, p_group text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select case horsegpt.horse_field_audience(p_animal, p_group)
    when 'owner' then horsegpt.horse_owner_or_parent(p_animal)
    when 'team' then horsegpt.horse_team(p_animal)
    when 'members' then horsegpt.horse_team(p_animal) or horsegpt.can_view_animal(p_animal)
    when 'public' then horsegpt.horse_team(p_animal) or horsegpt.can_view_animal(p_animal)
      or exists (select 1 from horsegpt.animals a where a.id = p_animal and a.audience = 'public' and a.hidden_at is null
                 and horsegpt.public_owner_ok(a.owner_id))
    else false end;
$$;
grant execute on function horsegpt.horse_place(uuid) to anon;

-- Built-in checks.
do $$
declare b record; v_lock bigint;
begin
  select * into b from _e0_before;
  select count(*) into v_lock from horsegpt.animals where lives_at_profile_id is not null or lives_at_text is not null;
  if (select count(*) from horsegpt.animals) <> b.animals then raise exception 'E0 check: horse count changed'; end if;
  if (select count(*) from horsegpt.animal_ties) <> b.ties then raise exception 'E0 check: tie count changed'; end if;
  if (select count(*) from horsegpt.horse_revisions) <> b.revisions then raise exception 'E0 check: history count changed'; end if;
  if v_lock <> b.places then raise exception 'E0 check: % places now, % before', v_lock, b.places; end if;
  if has_column_privilege('authenticated', 'horsegpt.animals', 'lives_at_text', 'select')
     or has_column_privilege('authenticated', 'horsegpt.animals', 'lives_at_profile_id', 'select') then
    raise exception 'E0 check: members can still read the place columns';
  end if;
  if not has_column_privilege('authenticated', 'horsegpt.animals', 'name', 'select') then
    raise exception 'E0 check: members lost read on other columns';
  end if;
  if exists (select 1 from horsegpt.animals where visibility is distinct from horsegpt.audience_to_visibility(audience))
     or exists (select 1 from horsegpt.profiles where visibility is distinct from horsegpt.audience_to_visibility(audience)) then
    raise exception 'E0 check: audience and visibility out of step';
  end if;
  if has_column_privilege('anon', 'horsegpt.animals', 'lives_at_text', 'select')
     or has_column_privilege('anon', 'horsegpt.profiles', 'lat', 'select')
     or has_table_privilege('anon', 'horsegpt.animals', 'insert') or has_table_privilege('anon', 'horsegpt.animals', 'update') then
    raise exception 'E0 check: visitors got more than reading Public rows';
  end if;
  raise notice 'E0 check ok: % horses, % ties, % history rows, % places kept on the horse rows', b.animals, b.ties, b.revisions, v_lock;
end $$;
