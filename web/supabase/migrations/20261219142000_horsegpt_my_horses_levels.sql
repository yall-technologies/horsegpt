-- My Horses (StableBook) change file E3: one home for access (spec 6.4; build package W7).
--   1. animal_ties gets a level in plain words: view, add_records, edit, owner. Today's permission column (view, edit,
--      manage) and can_add_records stay and a trigger keeps the two in step both ways, so old screens keep working.
--   2. horse_level(horse, person) gives the widest level a person has, from: owning the horse; their ties (their own
--      or a page they own); the horse's care team (vet and farrier shares, barn team, the page the horse lives at);
--      a linked parent of a child who can see the horse; an open lent card made out to them; and, once the
--      my_horses_shares_on switch is on, being an owner in ownership_real. Levels: 0 none, 1 view, 2 add records,
--      3 edit, 4 owner.
--   3. can_view_animal, can_edit_animal, can_manage_animal and can_add_animal_records are rewritten to call it, so
--      every row security rule that calls them follows the levels. Edit and manage give exactly what they give
--      today (checked person by person in the test); view now also counts the care team, a linked parent and a lent
--      card on team-only horses (what the spec asks for).
--   4. helper_presets: the starting choices for each kind of helper (level, health areas, money, how long), edited
--      by an admin (logged). Replaces the presets written in code.
--   5. Lent cards (S12, S22): the owner lends a horse's card to a member or a link until an end date, picks what it
--      shows, can end it early, and sees every open. At the end date it stops by itself.
-- Undo: undo/UNDO_20261219142000_horsegpt_my_horses_levels.sql (puts back the four old functions word for word,
-- drops the new functions, triggers, policies, settings and switch; the new columns and tables stay unused).
-- Touches horsegpt only (reads horsegpt_lockbox guardian links for the parent rule). Nothing in mail, fleet_ops or
-- yalls_id.

alter table horsegpt.animal_ties add column if not exists level text
  constraint animal_ties_level_check check (level is null or level in ('view', 'add_records', 'edit', 'owner'));
alter table horsegpt.animal_ties add column if not exists preset text
  constraint animal_ties_preset_check check (preset is null or preset ~ '^[a-z_]{2,30}$');

-- Level from today's columns, and today's columns from a level.
create function horsegpt.tie_level_word(p_permission text, p_add boolean) returns text
  language sql immutable set search_path = '' as $$
  select case p_permission when 'manage' then 'owner' when 'edit' then 'edit'
              else case when coalesce(p_add, false) then 'add_records' else 'view' end end;
$$;
alter function horsegpt.tie_level_word(text, boolean) owner to postgres;

create function horsegpt.tie_level_rank(p_level text) returns integer
  language sql immutable set search_path = '' as $$
  select case p_level when 'owner' then 4 when 'edit' then 3 when 'add_records' then 2 when 'view' then 1 else 0 end;
$$;
alter function horsegpt.tie_level_rank(text) owner to postgres;

create function horsegpt.animal_ties_level_sync() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.level is distinct from old.level
     and new.permission is not distinct from old.permission and new.can_add_records is not distinct from old.can_add_records then
    new.permission := case new.level when 'owner' then 'manage' when 'edit' then 'edit' else 'view' end;
    new.can_add_records := new.level = 'add_records' or (new.level in ('edit', 'owner') and coalesce(old.can_add_records, false));
  elsif tg_op = 'INSERT' and new.level is not null and new.permission = 'view' and not coalesce(new.can_add_records, false) then
    new.permission := case new.level when 'owner' then 'manage' when 'edit' then 'edit' else 'view' end;
    new.can_add_records := new.level = 'add_records' or coalesce(new.can_add_records, false);
  else
    new.level := horsegpt.tie_level_word(new.permission, new.can_add_records);
  end if;
  return new;
end $$;
alter function horsegpt.animal_ties_level_sync() owner to postgres;
create trigger animal_ties_level_sync before insert or update on horsegpt.animal_ties
  for each row execute function horsegpt.animal_ties_level_sync();

update horsegpt.animal_ties set level = horsegpt.tie_level_word(permission, can_add_records) where level is null;

-- 4. Helper presets (Admin Studio). tie_role is the people-tie role the preset writes.
create table if not exists horsegpt.helper_presets (
  key text primary key check (key ~ '^[a-z_]{2,30}$'),
  label text not null check (char_length(btrim(label)) between 2 and 40),
  tie_role text not null check (tie_role in ('vet', 'care', 'trainer', 'rider', 'staff', 'agent', 'other')),
  level text not null check (level in ('view', 'add_records', 'edit')),
  health_all boolean not null default false,
  health_areas text[] not null default '{}'::text[]
    check (health_areas <@ array['health', 'vaccines', 'farrier', 'dental', 'breeding']),
  money boolean not null default false,
  days integer check (days is null or days between 1 and 3650),
  sees text not null check (char_length(sees) between 2 and 300),
  sort integer not null default 0 check (sort between 0 and 100),
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table horsegpt.helper_presets enable row level security;
create policy helper_presets_read on horsegpt.helper_presets for select to authenticated using (true);
grant select on horsegpt.helper_presets to authenticated;

-- Same starting choices the share screen has in code today, plus rider, barn help and hauler.
insert into horsegpt.helper_presets (key, label, tie_role, level, health_all, health_areas, money, days, sees, sort) values
  ('vet', 'Vet', 'vet', 'view', true, '{}', false, null, 'The horse, its vet and health records, shots, hoof care, dental and breeding. No money.', 1),
  ('farrier', 'Farrier', 'care', 'view', false, '{farrier}', false, null, 'The horse and its farrier and hoof care records. No vet or health records, no money.', 2),
  ('trainer', 'Trainer', 'trainer', 'edit', true, '{}', false, null, 'The horse, its health records and riding logs. Can edit the horse. No money.', 3),
  ('rider', 'Rider', 'rider', 'add_records', false, '{}', false, null, 'The horse and its riding logs. Can add rides. No health records, no money.', 4),
  ('barn_help', 'Barn help', 'staff', 'add_records', true, '{}', false, null, 'The horse and its care records. Can add care. No money.', 5),
  ('family', 'Family', 'other', 'view', true, '{}', false, null, 'The horse and its health records. No money.', 6),
  ('hauler', 'Hauler', 'agent', 'view', false, '{}', false, 3, 'The horse''s card for the trip. Ends by itself.', 7)
on conflict (key) do nothing;

create function horsegpt.helper_preset_save(p_key text, p_label text, p_tie_role text, p_level text, p_health_all boolean,
    p_health_areas text[], p_money boolean, p_days integer, p_sees text, p_sort integer, p_active boolean)
  returns void language plpgsql security definer set search_path = '' as $$
declare v_before jsonb;
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  select to_jsonb(h) into v_before from horsegpt.helper_presets h where h.key = p_key;
  insert into horsegpt.helper_presets (key, label, tie_role, level, health_all, health_areas, money, days, sees, sort, active, updated_at, updated_by)
  values (p_key, btrim(p_label), p_tie_role, p_level, coalesce(p_health_all, false), coalesce(p_health_areas, '{}'::text[]),
          coalesce(p_money, false), p_days, btrim(p_sees), coalesce(p_sort, 0), coalesce(p_active, true), now(), (select auth.uid()))
  on conflict (key) do update set label = excluded.label, tie_role = excluded.tie_role, level = excluded.level,
    health_all = excluded.health_all, health_areas = excluded.health_areas, money = excluded.money, days = excluded.days,
    sees = excluded.sees, sort = excluded.sort, active = excluded.active, updated_at = now(), updated_by = excluded.updated_by;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, before, after)
  values ((select auth.uid()), 'my_horses.preset', 'helper_preset', p_key, v_before,
          (select to_jsonb(h) from horsegpt.helper_presets h where h.key = p_key));
end $$;
alter function horsegpt.helper_preset_save(text, text, text, text, boolean, text[], boolean, integer, text, integer, boolean) owner to postgres;
revoke all on function horsegpt.helper_preset_save(text, text, text, text, boolean, text[], boolean, integer, text, integer, boolean) from public, anon;
grant execute on function horsegpt.helper_preset_save(text, text, text, text, boolean, text[], boolean, integer, text, integer, boolean) to authenticated, service_role;

-- 5. Lent cards.
create table if not exists horsegpt.horse_lent_cards (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(18), 'hex'),
  to_user uuid references auth.users (id) on delete cascade,
  to_label text check (to_label is null or char_length(btrim(to_label)) between 1 and 80),
  shows text[] not null default '{identity}'::text[]
    check (shows <@ array['identity', 'place', 'papers', 'contact', 'notes'] and 'identity' = any (shows)),
  contact_phone text check (contact_phone is null or contact_phone ~ '^[0-9+() .-]{7,25}$'),
  notes text check (notes is null or char_length(notes) <= 1000),
  ends_at timestamptz not null,
  ended_at timestamptz,
  made_by uuid not null default auth.uid(),
  made_at timestamptz not null default now()
);
create index if not exists horse_lent_cards_animal on horsegpt.horse_lent_cards (animal_id);
create index if not exists horse_lent_cards_to_user on horsegpt.horse_lent_cards (to_user) where ended_at is null;
alter table horsegpt.horse_lent_cards enable row level security;

create table if not exists horsegpt.horse_lent_opens (
  id bigint generated always as identity primary key,
  card_id uuid not null references horsegpt.horse_lent_cards (id) on delete cascade,
  opened_by uuid,
  opened_at timestamptz not null default now()
);
create index if not exists horse_lent_opens_card on horsegpt.horse_lent_opens (card_id, opened_at desc);
alter table horsegpt.horse_lent_opens enable row level security;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('my_horses_lent_card_days', '3'::jsonb, false, true, 'How long a lent horse card lasts unless the owner picks another end date.',
   'integer', 1, 365, false, 'Lent card length', 'My Horses', 'days'),
  ('my_horses_lent_card_most_days', '30'::jsonb, false, true, 'The longest an owner can lend a horse card for.',
   'integer', 1, 365, false, 'Longest lent card', 'My Horses', 'days'),
  ('my_horses_lent_opens_shown', '50'::jsonb, false, true, 'How many opens of a lent card the owner sees in the list.',
   'integer', 5, 500, false, 'Lent card opens shown', 'My Horses', 'opens')
on conflict (key) do nothing;
insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('my_horses_lent_cards_on', true, true, 'My Horses: off stops new lent cards and closes open ones to viewers (they come back when on).')
on conflict (key) do nothing;

-- 2. The one level function.
create function horsegpt.horse_level(p_animal uuid, p_user uuid) returns integer
  language plpgsql stable security definer set search_path = '' as $$
declare v_owner uuid; v_level integer := 0; v_child integer;
begin
  if p_animal is null or p_user is null then return 0; end if;
  select a.owner_id into v_owner from horsegpt.animals a where a.id = p_animal;
  if not found then return 0; end if;
  if v_owner = p_user then return 4; end if;
  if not horsegpt._active(p_user) then return 0; end if;
  select coalesce(max(horsegpt.tie_level_rank(t.level)), 0) into v_level
  from horsegpt.animal_ties t left join horsegpt.profiles p on p.id = t.party_profile_id
  where t.animal_id = p_animal and t.status = 'active' and (t.end_date is null or t.end_date >= current_date)
    and (t.party_user_id = p_user or p.owner_id = p_user);
  if v_level >= 4 then return 4; end if;
  if coalesce((select f.enabled from horsegpt.feature_switches f where f.key = 'my_horses_shares_on'), false)
     and exists (select 1 from horsegpt.ownership_real r where r.owned_kind = 'horse' and r.owned_id = p_animal and r.holder_user = p_user) then
    return 4;
  end if;
  if v_level >= 1 then return v_level; end if;
  if horsegpt._horse_can(p_user, p_animal, null, false)
     or exists (select 1 from horsegpt.animals a join horsegpt.profiles p on p.id = a.lives_at_profile_id
                where a.id = p_animal and p.owner_id = p_user)
     or exists (select 1 from horsegpt.horse_lent_cards c
                where c.animal_id = p_animal and c.to_user = p_user and c.ended_at is null and c.ends_at > now()
                  and coalesce((select f.enabled from horsegpt.feature_switches f where f.key = 'my_horses_lent_cards_on'), false)) then
    return 1;
  end if;
  -- A linked parent sees what their child sees (view only).
  select coalesce(max(case when ch.owner_id = l.user_id then 1
                           when exists (select 1 from horsegpt.animal_ties t where t.animal_id = p_animal and t.party_user_id = l.user_id
                                          and t.status = 'active' and (t.end_date is null or t.end_date >= current_date)) then 1
                           else 0 end), 0) into v_child
  from horsegpt_lockbox.guardian_links g
  join horsegpt_lockbox.links lp on lp.link_id = g.guardian_link
  join horsegpt_lockbox.links l on l.link_id = g.minor_link
  join horsegpt.animals ch on ch.id = p_animal
  where lp.user_id = p_user and g.approved_at is not null and g.ended_at is null;
  return v_child;
end $$;
alter function horsegpt.horse_level(uuid, uuid) owner to postgres;
revoke all on function horsegpt.horse_level(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.horse_level(uuid, uuid) to service_role;

-- The signed-in person's own level (what screens ask).
create function horsegpt.horse_my_level(p_animal uuid) returns integer
  language sql stable security definer set search_path = '' as $$
  select horsegpt.horse_level(p_animal, (select auth.uid()));
$$;
alter function horsegpt.horse_my_level(uuid) owner to postgres;
revoke all on function horsegpt.horse_my_level(uuid) from public, anon;
grant execute on function horsegpt.horse_my_level(uuid) to authenticated, service_role;

-- 3. The four access functions, now on horse_level. Same names and arguments, so every rule keeps calling them.
create or replace function horsegpt.can_edit_animal(p_animal uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select horsegpt.horse_level(p_animal, (select auth.uid())) >= 3;
$$;

create or replace function horsegpt.can_manage_animal(p_animal uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select horsegpt.horse_level(p_animal, (select auth.uid())) >= 4;
$$;

create or replace function horsegpt.can_add_animal_records(p_animal uuid, p_area text default null) returns boolean
  language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    horsegpt.horse_level(p_animal, (select auth.uid())) >= 3
    or (horsegpt._area_sens(p_area) = 'general' and horsegpt.horse_level(p_animal, (select auth.uid())) >= 2));
$$;

create or replace function horsegpt.can_view_animal(p_animal uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.animals a
    where a.id = p_animal and (
      a.owner_id = (select auth.uid())
      or (horsegpt.is_member() and (
            (a.visibility = 'members' and ((a.hidden_at is null and not horsegpt.blocked_by_me(a.owner_id)) or horsegpt.is_admin()))
         or (a.visibility in ('members', 'team') and a.hidden_at is null and horsegpt.horse_level(a.id, (select auth.uid())) >= 1)))));
$$;

-- Give a member access at a level, from a preset (S12 "Give access"). Owner level only.
create function horsegpt.access_give(p_animal uuid, p_user uuid, p_preset text, p_level text default null, p_end date default null)
  returns uuid language plpgsql security definer set search_path = '' as $$
declare v_pre horsegpt.helper_presets; v_id uuid; v_level text;
begin
  if not horsegpt.can_manage_animal(p_animal) then raise exception 'HG_NOT_OWNER' using errcode = '42501'; end if;
  if p_user is null or not horsegpt._active(p_user) or p_user = (select auth.uid()) then raise exception 'HG_BAD_PERSON' using errcode = '22023'; end if;
  select * into v_pre from horsegpt.helper_presets h where h.key = p_preset and h.active;
  if not found then raise exception 'HG_BAD_PRESET' using errcode = '22023'; end if;
  v_level := coalesce(p_level, v_pre.level);
  if v_level not in ('view', 'add_records', 'edit') then raise exception 'HG_BAD_LEVEL' using errcode = '22023'; end if;
  if p_end is not null and p_end < current_date then raise exception 'HG_BAD_END' using errcode = '22023'; end if;
  select t.id into v_id from horsegpt.animal_ties t
   where t.animal_id = p_animal and t.party_user_id = p_user and t.role = v_pre.tie_role and t.status in ('active', 'pending') limit 1;
  if v_id is null then
    insert into horsegpt.animal_ties (animal_id, party_user_id, role, level, preset, status, start_date, end_date, source)
    values (p_animal, p_user, v_pre.tie_role, v_level, v_pre.key, 'active', current_date,
            coalesce(p_end, case when v_pre.days is null then null else current_date + v_pre.days end), 'user')
    returning id into v_id;
  else
    update horsegpt.animal_ties set level = v_level, preset = v_pre.key, status = 'active',
      end_date = coalesce(p_end, case when v_pre.days is null then null else current_date + v_pre.days end)
     where id = v_id;
  end if;
  -- Health and money areas still ride on the care share row today (Horse Health reads it); kept in step here.
  if v_pre.health_all or cardinality(v_pre.health_areas) > 0 or v_pre.money then
    insert into horsegpt.horse_shares (animal_id, user_id, role, can_see_health, can_see_money, can_edit, granted_by, expires_at, health_areas)
    values (p_animal, p_user, case v_pre.tie_role when 'vet' then 'vet' when 'care' then 'farrier' when 'trainer' then 'trainer'
                                   when 'staff' then 'staff' else 'other' end,
            v_pre.health_all, v_pre.money, v_level in ('add_records', 'edit'), (select auth.uid()),
            (coalesce(p_end, case when v_pre.days is null then null else current_date + v_pre.days end))::timestamptz, v_pre.health_areas)
    on conflict (animal_id, user_id) do update set can_see_health = excluded.can_see_health, can_see_money = excluded.can_see_money,
      can_edit = excluded.can_edit, expires_at = excluded.expires_at, health_areas = excluded.health_areas, revoked_at = null;
  end if;
  return v_id;
end $$;
alter function horsegpt.access_give(uuid, uuid, text, text, date) owner to postgres;
revoke all on function horsegpt.access_give(uuid, uuid, text, text, date) from public, anon;
grant execute on function horsegpt.access_give(uuid, uuid, text, text, date) to authenticated, service_role;

create function horsegpt.lent_card_make(p_animal uuid, p_to_user uuid, p_to_label text, p_days integer, p_shows text[],
    p_contact_phone text default null, p_notes text default null)
  returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_days integer := coalesce(p_days, horsegpt.setting_int('my_horses_lent_card_days')); v_card horsegpt.horse_lent_cards;
begin
  if not coalesce((select f.enabled from horsegpt.feature_switches f where f.key = 'my_horses_lent_cards_on'), false) then
    raise exception 'HG_OFF' using errcode = '42501';
  end if;
  if not horsegpt.can_manage_animal(p_animal) then raise exception 'HG_NOT_OWNER' using errcode = '42501'; end if;
  if v_days < 1 or v_days > horsegpt.setting_int('my_horses_lent_card_most_days') then raise exception 'HG_BAD_DAYS' using errcode = '22023'; end if;
  if p_to_user is not null and not horsegpt._active(p_to_user) then raise exception 'HG_BAD_PERSON' using errcode = '22023'; end if;
  insert into horsegpt.horse_lent_cards (animal_id, to_user, to_label, shows, contact_phone, notes, ends_at)
  values (p_animal, p_to_user, nullif(btrim(coalesce(p_to_label, '')), ''),
          array(select distinct s from unnest(array['identity'] || coalesce(p_shows, '{}'::text[])) s),
          nullif(btrim(coalesce(p_contact_phone, '')), ''), nullif(btrim(coalesce(p_notes, '')), ''), now() + make_interval(days => v_days))
  returning * into v_card;
  return jsonb_build_object('id', v_card.id, 'token', v_card.token, 'ends_at', v_card.ends_at);
end $$;
alter function horsegpt.lent_card_make(uuid, uuid, text, integer, text[], text, text) owner to postgres;
revoke all on function horsegpt.lent_card_make(uuid, uuid, text, integer, text[], text, text) from public, anon;
grant execute on function horsegpt.lent_card_make(uuid, uuid, text, integer, text[], text, text) to authenticated, service_role;

create function horsegpt.lent_card_end(p_card uuid) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from horsegpt.horse_lent_cards c where c.id = p_card and horsegpt.can_manage_animal(c.animal_id)) then
    raise exception 'HG_NOT_OWNER' using errcode = '42501';
  end if;
  update horsegpt.horse_lent_cards set ended_at = now() where id = p_card and ended_at is null;
end $$;
alter function horsegpt.lent_card_end(uuid) owner to postgres;
revoke all on function horsegpt.lent_card_end(uuid) from public, anon;
grant execute on function horsegpt.lent_card_end(uuid) to authenticated, service_role;

-- S22: open a lent card by its link. Logs the open. A card for a named member opens only for that member.
create function horsegpt.lent_card_open(p_token text) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare c horsegpt.horse_lent_cards; a horsegpt.animals; v_me uuid := (select auth.uid()); v_place jsonb;
begin
  select * into c from horsegpt.horse_lent_cards x where x.token = p_token;
  if not found then return jsonb_build_object('state', 'missing'); end if;
  if c.to_user is not null and c.to_user is distinct from v_me and not horsegpt.can_manage_animal(c.animal_id) then
    return jsonb_build_object('state', 'missing');
  end if;
  if c.ended_at is not null or c.ends_at <= now()
     or not coalesce((select f.enabled from horsegpt.feature_switches f where f.key = 'my_horses_lent_cards_on'), false) then
    return jsonb_build_object('state', 'ended', 'until', least(coalesce(c.ended_at, c.ends_at), c.ends_at));
  end if;
  select * into a from horsegpt.animals x where x.id = c.animal_id;
  insert into horsegpt.horse_lent_opens (card_id, opened_by) values (c.id, v_me);
  if 'place' = any (c.shows) then
    select jsonb_build_object('page', p.name, 'text', a.lives_at_text) into v_place
    from (select 1) one left join horsegpt.profiles p on p.id = a.lives_at_profile_id;
  end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'state', 'open', 'until', c.ends_at,
    'name', a.name, 'barn_name', a.barn_name, 'breed', a.breed, 'sex', a.sex, 'color', a.color, 'foal_year', a.foal_year,
    'markings', a.markings,
    'place', v_place,
    'papers', case when 'papers' = any (c.shows) then a.registry_ref end,
    'contact', case when 'contact' = any (c.shows) then c.contact_phone end,
    'notes', case when 'notes' = any (c.shows) then c.notes end));
end $$;
alter function horsegpt.lent_card_open(text) owner to postgres;
revoke all on function horsegpt.lent_card_open(text) from public;
grant execute on function horsegpt.lent_card_open(text) to anon, authenticated, service_role;

-- S12: the owner's list of lent cards with their opens, and who has access now.
create function horsegpt.lent_cards_for(p_animal uuid) returns jsonb
  language sql stable security definer set search_path = '' as $$
  select case when not horsegpt.can_manage_animal(p_animal) then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'token', c.token, 'to_label', coalesce(c.to_label, ac.name_display), 'to_user', c.to_user, 'shows', c.shows,
      'ends_at', c.ends_at, 'ended_at', c.ended_at, 'open', c.ended_at is null and c.ends_at > now(),
      'opens', coalesce((select jsonb_agg(jsonb_build_object('at', o.opened_at, 'by', oa.name_display) order by o.opened_at desc)
                          from (select * from horsegpt.horse_lent_opens o2 where o2.card_id = c.id
                                order by o2.opened_at desc limit horsegpt.setting_int('my_horses_lent_opens_shown')) o
                          left join horsegpt.accounts oa on oa.user_id = o.opened_by), '[]'::jsonb))
      order by c.made_at desc)
    from horsegpt.horse_lent_cards c left join horsegpt.accounts ac on ac.user_id = c.to_user
    where c.animal_id = p_animal), '[]'::jsonb) end;
$$;
alter function horsegpt.lent_cards_for(uuid) owner to postgres;
revoke all on function horsegpt.lent_cards_for(uuid) from public, anon;
grant execute on function horsegpt.lent_cards_for(uuid) to authenticated, service_role;

create function horsegpt.access_list(p_animal uuid) returns jsonb
  language sql stable security definer set search_path = '' as $$
  select case when not horsegpt.can_manage_animal(p_animal) then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object('id', t.id, 'name', coalesce(ac.name_display, p.name, t.party_name), 'role', t.role,
                                        'level', t.level, 'preset', t.preset, 'end_date', t.end_date) order by t.created_at)
    from horsegpt.animal_ties t
    left join horsegpt.accounts ac on ac.user_id = t.party_user_id
    left join horsegpt.profiles p on p.id = t.party_profile_id
    where t.animal_id = p_animal and t.status = 'active' and (t.end_date is null or t.end_date >= current_date)
      and t.role not in ('lives_at', 'standing_location')), '[]'::jsonb) end;
$$;
alter function horsegpt.access_list(uuid) owner to postgres;
revoke all on function horsegpt.access_list(uuid) from public, anon;
grant execute on function horsegpt.access_list(uuid) to authenticated, service_role;

-- The owner reads their cards; a member reads cards lent to them.
create policy horse_lent_cards_read on horsegpt.horse_lent_cards for select to authenticated
  using (to_user = (select auth.uid()) or horsegpt.can_manage_animal(animal_id));
grant select on horsegpt.horse_lent_cards to authenticated;
