-- BarnPets: a page for each pet, private health notes, reminders, a care sheet for a sitter that ends by itself, and lost pets.

-- A pet no longer has to be tied to a horse record.
alter table horsegpt.barnpets_animals alter column animal_id drop not null;

alter table horsegpt.barnpets_animals add column farm_id uuid references horsegpt.profiles(id) on delete set null;

create index barnpets_animals_farm_id_idx on horsegpt.barnpets_animals (farm_id);

alter table horsegpt.barnpets_animals add column name text check (char_length(name) <= 80);

alter table horsegpt.barnpets_animals add column breed text check (char_length(breed) <= 80);

alter table horsegpt.barnpets_animals add column sex text check (sex in ('male', 'female', 'neutered', 'spayed'));

alter table horsegpt.barnpets_animals add column born_on date;

alter table horsegpt.barnpets_animals add column color text check (char_length(color) <= 80);

alter table horsegpt.barnpets_animals add column about text check (char_length(about) <= 1000);

alter table horsegpt.barnpets_animals add column photo_path text check (photo_path is null or photo_path like owner_id::text || '/%');

alter table horsegpt.barnpets_animals add column visibility text not null default 'members' check (visibility in ('members', 'private'));

alter table horsegpt.barnpets_animals add column passed_on date;

alter table horsegpt.barnpets_animals add column lost_at timestamptz;

alter table horsegpt.barnpets_animals add column lost_place text check (char_length(lost_place) <= 200);

alter table horsegpt.barnpets_animals add column lost_state text check (lost_state ~ '^[A-Z]{2}$');

alter table horsegpt.barnpets_animals add column lost_note text check (char_length(lost_note) <= 1000);

alter table horsegpt.barnpets_animals add column found_at timestamptz;

alter table horsegpt.barnpets_animals add column updated_at timestamptz not null default now();

create trigger barnpets_animals_guard before insert or update on horsegpt.barnpets_animals for each row execute function horsegpt.land_row_guard('barnpets_rows_per_day');

create table horsegpt.barnpets_sits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  sitter_id uuid not null references auth.users(id) on delete cascade,
  pet_ids uuid[] not null check (cardinality(pet_ids) between 1 and 50),
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on),
  house_notes text check (char_length(house_notes) <= 3000),
  reach_me text check (char_length(reach_me) <= 300),
  stopped_at timestamptz,
  tz text not null default 'America/Chicago' check (char_length(tz) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index barnpets_sits_owner_idx on horsegpt.barnpets_sits (owner_id);

create index barnpets_sits_sitter_id_idx on horsegpt.barnpets_sits (sitter_id);

alter table horsegpt.barnpets_sits enable row level security;
alter table horsegpt.barnpets_sits force row level security;

create policy barnpets_sits_see on horsegpt.barnpets_sits for select to authenticated using (owner_id = (select auth.uid()) or (sitter_id = (select auth.uid()) and stopped_at is null and (now() at time zone tz)::date between starts_on and ends_on and not horsegpt.blocked_either(owner_id)));

-- The house notes and the phone number stay shut until the first day. Until then the sitter gets the days and the pets from here.

create function horsegpt.pet_sits_ahead() returns table (id uuid, owner_id uuid, sitter_id uuid, pet_ids uuid[], starts_on date, ends_on date) language sql stable security definer set search_path = '' as $$
  select s.id, s.owner_id, s.sitter_id, s.pet_ids, s.starts_on, s.ends_on from horsegpt.barnpets_sits s
   where horsegpt.is_member() and s.sitter_id = (select auth.uid()) and s.stopped_at is null and (now() at time zone s.tz)::date < s.starts_on and not horsegpt.blocked_either(s.owner_id) order by s.starts_on;
$$;
revoke all on function horsegpt.pet_sits_ahead() from public, anon, authenticated;
grant execute on function horsegpt.pet_sits_ahead() to authenticated, service_role;


create policy barnpets_sits_change on horsegpt.barnpets_sits for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy barnpets_sits_remove on horsegpt.barnpets_sits for delete to authenticated using (owner_id = (select auth.uid()));

revoke all on horsegpt.barnpets_sits from public, anon, authenticated;
-- A sit starts only through pet_sit_start, which checks who the sitter is; after that only its notes and its end can change.
grant select, delete, update (house_notes, reach_me, stopped_at) on horsegpt.barnpets_sits to authenticated;
grant all on horsegpt.barnpets_sits to service_role;

create trigger barnpets_sits_guard before insert or update on horsegpt.barnpets_sits for each row execute function horsegpt.land_row_guard('barnpets_rows_per_day');

create trigger barnpets_sits_node after delete on horsegpt.barnpets_sits for each row execute function core.sync_node_trigger();

create function horsegpt.pet_can(p_pet uuid, p_need text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.barnpets_animals a where a.id = p_pet and (horsegpt.land_can(a.owner_id, a.farm_id, case when p_need = 'edit' then 'edit' else 'team' end)
    or (p_need = 'care' and horsegpt.is_member() and exists (select 1 from horsegpt.barnpets_sits s where s.sitter_id = (select auth.uid()) and s.owner_id = a.owner_id and a.id = any (s.pet_ids)
        and s.stopped_at is null and (now() at time zone s.tz)::date between s.starts_on and s.ends_on and not horsegpt.blocked_either(s.owner_id)))));
$$;
revoke all on function horsegpt.pet_can(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.pet_can(uuid, text) to authenticated, service_role;

create policy barnpets_animals_page on horsegpt.barnpets_animals for select to authenticated using (horsegpt.pet_can(id, 'care') or ((visibility = 'members' or (lost_at is not null and found_at is null)) and status = 'active' and name is not null and horsegpt.is_member() and not horsegpt.blocked_either(owner_id)));

create policy barnpets_animals_farm_change on horsegpt.barnpets_animals for update to authenticated using (farm_id is not null and horsegpt.land_can(owner_id, farm_id, 'edit')) with check (farm_id is not null and horsegpt.land_can(owner_id, farm_id, 'edit'));

create table horsegpt.barnpets_private (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pet_id uuid not null references horsegpt.barnpets_animals(id) on delete cascade unique,
  chip_number text check (char_length(chip_number) <= 40),
  vet_name text check (char_length(vet_name) <= 120),
  vet_phone text check (char_length(vet_phone) <= 40),
  feed_notes text check (char_length(feed_notes) <= 1500),
  habits text check (char_length(habits) <= 1500),
  emergency text check (char_length(emergency) <= 1500),
  insurance text check (char_length(insurance) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index barnpets_private_owner_idx on horsegpt.barnpets_private (owner_id);

create index barnpets_private_pet_id_idx on horsegpt.barnpets_private (pet_id);

alter table horsegpt.barnpets_private enable row level security;
alter table horsegpt.barnpets_private force row level security;

create policy barnpets_private_see on horsegpt.barnpets_private for select to authenticated using (horsegpt.pet_can(pet_id, 'care'));

create policy barnpets_private_add on horsegpt.barnpets_private for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.pet_can(pet_id, 'edit'));

create policy barnpets_private_change on horsegpt.barnpets_private for update to authenticated using (horsegpt.pet_can(pet_id, 'edit')) with check (horsegpt.pet_can(pet_id, 'edit'));

create policy barnpets_private_remove on horsegpt.barnpets_private for delete to authenticated using (horsegpt.pet_can(pet_id, 'edit'));

revoke all on horsegpt.barnpets_private from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.barnpets_private to authenticated;
grant all on horsegpt.barnpets_private to service_role;

create trigger barnpets_private_guard before insert or update on horsegpt.barnpets_private for each row execute function horsegpt.land_row_guard('');

create trigger barnpets_private_node after delete on horsegpt.barnpets_private for each row execute function core.sync_node_trigger();

create table horsegpt.barnpets_care (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pet_id uuid not null references horsegpt.barnpets_animals(id) on delete cascade,
  kind text not null default 'vaccine' check (kind in ('vaccine', 'vet', 'medicine', 'flea_tick', 'heartworm', 'groom', 'weight', 'feeding', 'other')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  done_on date,
  next_due_on date,
  every_days integer check (every_days between 1 and 3650),
  dose text check (char_length(dose) <= 80),
  weight_lb numeric check (weight_lb between 0 and 1000),
  clinic text check (char_length(clinic) <= 120),
  notes text check (char_length(notes) <= 1000),
  closed_at timestamptz,
  logged_by uuid references auth.users(id) on delete set null,
  tz text not null default 'America/Chicago' check (char_length(tz) between 1 and 60),
  check (done_on is not null or next_due_on is not null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index barnpets_care_owner_idx on horsegpt.barnpets_care (owner_id);

create index barnpets_care_pet_id_idx on horsegpt.barnpets_care (pet_id);

create index barnpets_care_logged_by_idx on horsegpt.barnpets_care (logged_by);

alter table horsegpt.barnpets_care enable row level security;
alter table horsegpt.barnpets_care force row level security;

create policy barnpets_care_see on horsegpt.barnpets_care for select to authenticated using (horsegpt.pet_can(pet_id, 'care'));

create policy barnpets_care_add on horsegpt.barnpets_care for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.pet_can(pet_id, 'edit'));

create policy barnpets_care_change on horsegpt.barnpets_care for update to authenticated using (horsegpt.pet_can(pet_id, 'edit')) with check (horsegpt.pet_can(pet_id, 'edit'));

create policy barnpets_care_remove on horsegpt.barnpets_care for delete to authenticated using (horsegpt.pet_can(pet_id, 'edit'));

revoke all on horsegpt.barnpets_care from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.barnpets_care to authenticated;
grant all on horsegpt.barnpets_care to service_role;

create trigger barnpets_care_guard before insert or update on horsegpt.barnpets_care for each row execute function horsegpt.land_row_guard('barnpets_rows_per_day');

create trigger barnpets_care_node after delete on horsegpt.barnpets_care for each row execute function core.sync_node_trigger();

create trigger barnpets_care_due after insert or update or delete on horsegpt.barnpets_care for each row execute function horsegpt.land_due_sync('title', 'next_due_on', 'closed_at', 'calendar', 'private', '');

create function horsegpt.pet_care_next(p_care uuid, p_by uuid) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare c horsegpt.barnpets_care; v_id uuid; v_today date;
begin
  select * into c from horsegpt.barnpets_care where id = p_care and closed_at is null for update;
  if not found then return null; end if;
  v_today := (now() at time zone c.tz)::date;
  insert into horsegpt.barnpets_care (owner_id, logged_by, pet_id, kind, title, done_on, next_due_on, every_days, dose, clinic, notes, tz)
  values (c.owner_id, p_by, c.pet_id, c.kind, c.title, v_today, v_today + c.every_days, c.every_days, c.dose, c.clinic, c.notes, c.tz) returning id into v_id;
  update horsegpt.barnpets_care set closed_at = now() where id = c.id;
  return v_id;
end;
$$;
revoke all on function horsegpt.pet_care_next(uuid, uuid) from public, anon, authenticated;

-- Marks care done today: keeps the old line, writes a new one, and dates the next.

create function horsegpt.pet_care_done(p_care uuid) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not exists (select 1 from horsegpt.barnpets_care c where c.id = p_care and horsegpt.pet_can(c.pet_id, 'care')) then raise exception 'HG_NOT_FOUND: care' using errcode = '22023'; end if;
  v_id := horsegpt.pet_care_next(p_care, (select auth.uid()));
  if v_id is null then raise exception 'HG_NOT_FOUND: care' using errcode = '22023'; end if;
  return v_id;
end;
$$;
revoke all on function horsegpt.pet_care_done(uuid) from public, anon, authenticated;
grant execute on function horsegpt.pet_care_done(uuid) to authenticated, service_role;

-- What a sitter writes down goes in the owner records, with the sitter name on it.

create function horsegpt.pet_care_log(p_pet uuid, p_kind text, p_title text, p_notes text, p_tz text) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_owner uuid; v_id uuid;
begin
  if not horsegpt.pet_can(p_pet, 'care') then raise exception 'HG_NOT_FOUND: pet' using errcode = '22023'; end if;
  select a.owner_id into v_owner from horsegpt.barnpets_animals a where a.id = p_pet;
  insert into horsegpt.barnpets_care (owner_id, logged_by, pet_id, kind, title, done_on, notes, tz) values (v_owner, (select auth.uid()), p_pet, p_kind, btrim(p_title), (now() at time zone p_tz)::date, nullif(btrim(p_notes), ''), p_tz) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function horsegpt.pet_care_log(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function horsegpt.pet_care_log(uuid, text, text, text, text) to authenticated, service_role;

-- Anyone can make a calendar item that names any row, so ticking one off changes the row only when the member ticking it may change that row by the app's own rule.

create function horsegpt.pet_calendar_done() returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then return null; end if;
  if exists (select 1 from horsegpt.barnpets_care c where c.id = new.source_id and horsegpt.pet_can(c.pet_id, 'care')) then
    perform horsegpt.pet_care_next(new.source_id, (select auth.uid()));
  end if;
  return null;
end;
$$;
revoke all on function horsegpt.pet_calendar_done() from public, anon, authenticated;

create trigger pet_calendar_done after update of status on horsegpt.calendar_events for each row
  when (new.status = 'done' and old.status = 'open' and new.source_table in ('barnpets_care')) execute function horsegpt.pet_calendar_done();

create function horsegpt.pet_sit_start(p_handle text, p_pets uuid[], p_from date, p_to date, p_house text, p_reach text, p_tz text) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_who uuid := horsegpt.land_member_by_handle(p_handle); v_id uuid;
begin
  if v_who is null or v_who = v_me then raise exception 'HG_NO_MEMBER: nobody by that name' using errcode = '22023'; end if;
  if horsegpt.is_minor_account(v_who) <> horsegpt.is_minor_account(v_me) and not horsegpt.is_linked_parent(v_me, v_who) and not horsegpt.is_linked_parent(v_who, v_me) then
    raise exception 'HG_PARENT: this needs their linked parent' using errcode = '42501'; end if;
  if p_to < (now() at time zone p_tz)::date or p_to - p_from > horsegpt.setting_int('barnpets_sit_days') then raise exception 'HG_BAD_VALUE: dates' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.barnpets_animals a where a.id = any (p_pets) and a.owner_id = v_me) <> cardinality(p_pets) then raise exception 'HG_NOT_YOURS: pets' using errcode = '42501'; end if;
  insert into horsegpt.barnpets_sits (owner_id, sitter_id, pet_ids, starts_on, ends_on, house_notes, reach_me, tz) values (v_me, v_who, p_pets, p_from, p_to, nullif(btrim(p_house), ''), nullif(btrim(p_reach), ''), p_tz) returning id into v_id;
  perform horsegpt.notify(v_who, 'calendar', 'pet_sit', horsegpt.display_name(v_me) || ' shared a pet care sheet with you', 'It opens on the first day and closes after the last.', '/pets/sitting', v_me, 'barnpets_sits', v_id);
  return v_id;
end;
$$;
revoke all on function horsegpt.pet_sit_start(text, uuid[], date, date, text, text, text) from public, anon, authenticated;
grant execute on function horsegpt.pet_sit_start(text, uuid[], date, date, text, text, text) to authenticated, service_role;

revoke insert on horsegpt.barnpets_sits from authenticated;

-- Who a member who saw a lost pet writes to: its owner, or the owner's linked parent when the message rules keep the two apart. Nobody when neither may be written to.

create function horsegpt.pet_lost_contact(p_pet uuid) returns table (user_id uuid, is_parent boolean) language sql stable security definer set search_path = '' as $$
  select c.user_id, c.is_parent from horsegpt.barnpets_animals a, lateral (
      select a.owner_id as user_id, false as is_parent
      union all select lp.user_id, true from horsegpt_lockbox.guardian_links g join horsegpt_lockbox.links lp on lp.link_id = g.guardian_link join horsegpt_lockbox.links lm on lm.link_id = g.minor_link
        where lm.user_id = a.owner_id and horsegpt.is_minor_account(a.owner_id) and horsegpt.is_linked_parent(lp.user_id, a.owner_id)) c
   where a.id = p_pet and a.lost_at is not null and a.found_at is null and a.status = 'active' and not horsegpt.blocked_either(a.owner_id) and horsegpt.dm_can_message(c.user_id) = 'ok'
   order by c.is_parent limit 1;
$$;
revoke all on function horsegpt.pet_lost_contact(uuid) from public, anon, authenticated;
grant execute on function horsegpt.pet_lost_contact(uuid) to authenticated, service_role;

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('barnpets_rows_per_day', '200', false, false, 'Counts pets, care and sits together.', 'integer', 1, 10000, null, false, 'Pet records a member can add in a day', 'BarnPets', 'rows'),
  ('barnpets_sit_days', '120', false, false, 'The care sheet closes by itself after the last day.', 'integer', 1, 730, null, false, 'Longest a sitter can be given the care sheet', 'BarnPets', 'days'),
  ('barnpets_soon_days', '30', false, false, 'Used on the pets page.', 'integer', 1, 365, null, false, 'Days ahead pet care shows as coming up', 'BarnPets', 'days'),
  ('barnpets_lost_days', '60', false, false, 'The owner can mark it lost again to start over.', 'integer', 1, 730, null, false, 'Days a lost pet stays on the lost list', 'BarnPets', 'days'),
  ('barnpets_kinds', '"Dog;Cat;Goat;Chicken;Rabbit;Donkey;Pig;Bird;Other"', false, false, 'Separated by semicolons.', 'text', null, null, 500, false, 'Kinds of pet to pick from', 'BarnPets', null)
  on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
  select key, 'barnpets', category, value_kind, jsonb_strip_nulls(jsonb_build_object('min', min_value, 'max', max_value, 'max_length', max_length)), unit, label, description, 'low'
  from horsegpt.system_settings where key in ('barnpets_rows_per_day', 'barnpets_sit_days', 'barnpets_soon_days', 'barnpets_lost_days', 'barnpets_kinds');

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('barnpets_sits', 'id', '{id}', 'team_role', 'pet_sit', null, null, 'owner_id', 'belongs_to', true, true, 'A sitter who can see the care sheet between two dates'),
  ('barnpets_private', 'id', '{id}', 'health_compliance_cert', 'pet_private', null, null, 'owner_id', 'belongs_to', true, true, 'Chip number, vet, feeding and habits. Seen by the owner, their farm team and a sitter during the sit'),
  ('barnpets_care', 'id', '{id}', 'health_compliance_cert', 'pet_care', null, 'title', 'owner_id', 'belongs_to', true, true, 'A shot, vet visit, medicine or other care for a pet, and when it is next due')
  on conflict (home_table) do nothing;
