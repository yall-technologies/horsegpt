-- My Horses (StableBook) change file E4: facts with sources, ranking, locked fields, typed parents and unclaimed
-- parent pages (spec 6.6 and 6.7; build package W8; decision D6).
--   1. horse_facts: every value offered for a horse lands here first with its source. The AI and an unconfirmed
--      paper read only propose (the owner, or someone at Can edit, taps Use this or Not this). Barn life fields:
--      the member wins. Identity fields: ranked by fact_source_rank (Admin Studio). A higher-ranked value fills an
--      empty field by itself; it never replaces a value a person typed: the owner sees both and picks. Two
--      registries that disagree are both kept and nothing locks.
--   2. locked_fields (Admin Studio): a field locks when its value comes from a registry, a DNA lab or an admin with
--      proof. After that the database refuses a direct change from anyone, owners and the AI included; the change
--      becomes a fix request in data_fixes that staff settle.
--   3. Typed sire and dam become pedigree rows marked typed by member (lowest trust); the matcher proposes horses
--      (registration number first, then name likeness at or above parent_match_lowest_score, a sire must be male,
--      a parent foaled parent_min_age_years before the foal). With none, the owner can make an unclaimed horse page
--      for the name (D6: no owner while unclaimed, members only); anyone with proof claims it through Claims.
--   Every change writes horse_revisions with who and where from (the existing history trigger).
-- Undo: undo/UNDO_20261219143000_horsegpt_my_horses_facts.sql (drops the new functions, triggers, policies,
-- settings and switch; puts back the owner-tie trigger word for word; the owner column keeps allowing empty only
-- for unclaimed rows, which the check enforces).
-- Touches horsegpt only. Nothing in mail, fleet_ops or yalls_id.

-- D6: a horse may have no owner only while it is unclaimed.
alter table horsegpt.animals add column if not exists unclaimed_since timestamptz;
alter table horsegpt.animals add constraint animals_owner_or_unclaimed check (owner_id is not null or unclaimed_since is not null);
-- Members read animals by named columns; the facts panel needs to know a page is unclaimed.
grant select (unclaimed_since) on horsegpt.animals to authenticated;
alter table horsegpt.animals alter column owner_id drop not null;

create or replace function horsegpt.animals_add_owner_tie() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.owner_id is null then return new; end if;
  insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, start_date, source, created_by, responded_at)
  values (new.id, new.owner_id, 'owner', 'manage', 'active', current_date, 'user', new.owner_id, now());
  return new;
end $$;

create function horsegpt.animals_claimed_clear() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if new.owner_id is not null and old.owner_id is null then new.unclaimed_since := null; end if;
  return new;
end $$;
alter function horsegpt.animals_claimed_clear() owner to postgres;
create trigger animals_claimed_clear before update of owner_id on horsegpt.animals
  for each row execute function horsegpt.animals_claimed_clear();

-- 1. Fields, ranks and facts.
create table if not exists horsegpt.fact_fields (
  field text primary key check (field ~ '^[a-z_]{2,30}$'),
  grp text not null check (grp in ('identity', 'barn')),
  label text not null check (char_length(label) between 2 and 40)
);
insert into horsegpt.fact_fields (field, grp, label) values
  ('name', 'identity', 'Registered name'), ('foaled_on', 'identity', 'Foal date'), ('foal_year', 'identity', 'Foal year'),
  ('sex', 'identity', 'Sex'), ('color', 'identity', 'Registered colour'), ('sire', 'identity', 'Sire'), ('dam', 'identity', 'Dam'),
  ('registry_ref', 'identity', 'Registration number'), ('breed', 'identity', 'Breed'),
  ('barn_name', 'barn', 'Barn name'), ('markings', 'barn', 'Markings'), ('lives_at_text', 'barn', 'Where it lives')
on conflict (field) do nothing;

create table if not exists horsegpt.fact_source_rank (
  grp text not null check (grp in ('identity', 'barn')),
  source text not null check (source in ('dna_lab', 'registry', 'admin', 'paper', 'member', 'web', 'ai')),
  rank integer not null check (rank between 0 and 10),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  primary key (grp, source)
);
insert into horsegpt.fact_source_rank (grp, source, rank) values
  ('identity', 'dna_lab', 6), ('identity', 'registry', 5), ('identity', 'admin', 4), ('identity', 'paper', 3),
  ('identity', 'member', 2), ('identity', 'web', 1), ('identity', 'ai', 0),
  ('barn', 'member', 6), ('barn', 'admin', 5), ('barn', 'paper', 2), ('barn', 'registry', 2), ('barn', 'dna_lab', 1),
  ('barn', 'web', 1), ('barn', 'ai', 0)
on conflict (grp, source) do nothing;

create table if not exists horsegpt.locked_fields (
  field text primary key references horsegpt.fact_fields (field),
  locks_when text[] not null default '{registry,dna_lab,admin}'::text[] check (locks_when <@ array['registry', 'dna_lab', 'admin']),
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into horsegpt.locked_fields (field, locks_when) values
  ('name', '{registry,admin}'), ('foaled_on', '{registry,admin}'), ('foal_year', '{registry,admin}'), ('sex', '{registry,admin}'),
  ('color', '{registry,admin}'), ('sire', '{registry,dna_lab,admin}'), ('dam', '{registry,dna_lab,admin}'), ('registry_ref', '{registry,admin}')
on conflict (field) do nothing;

create table if not exists horsegpt.horse_facts (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  field text not null references horsegpt.fact_fields (field),
  value text not null check (char_length(value) between 1 and 500),
  source text not null check (source in ('dna_lab', 'registry', 'admin', 'paper', 'member', 'web', 'ai')),
  source_ref text check (source_ref is null or char_length(source_ref) <= 300),
  confirmed boolean not null default false,
  state text not null check (state in ('shown', 'suggested', 'conflict', 'declined', 'replaced')),
  offered_by uuid default auth.uid(),
  offered_at timestamptz not null default now(),
  decided_by uuid,
  decided_at timestamptz
);
create index if not exists horse_facts_open on horsegpt.horse_facts (animal_id, field, offered_at desc);
alter table horsegpt.horse_facts enable row level security;
create policy horse_facts_read on horsegpt.horse_facts for select to authenticated using (horsegpt.can_view_animal(animal_id));
grant select on horsegpt.horse_facts to authenticated;

create table if not exists horsegpt.horse_field_locks (
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  field text not null references horsegpt.fact_fields (field),
  source text not null,
  fact_id uuid references horsegpt.horse_facts (id) on delete set null,
  locked_at timestamptz not null default now(),
  primary key (animal_id, field)
);
alter table horsegpt.horse_field_locks enable row level security;
create policy horse_field_locks_read on horsegpt.horse_field_locks for select to authenticated using (horsegpt.can_view_animal(animal_id));
grant select on horsegpt.horse_field_locks to authenticated;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('parent_match_lowest_score', '60'::jsonb, false, true, 'How alike a horse''s name must be to a typed sire or dam to be offered as a match.',
   'integer', 30, 100, false, 'Parent match score', 'My Horses', 'percent'),
  ('parent_min_age_years', '2'::jsonb, false, true, 'How many years before the foal a sire or dam must be foaled to be offered as a match.',
   'integer', 1, 10, false, 'Parent age gap', 'My Horses', 'years'),
  ('parent_match_most_shown', '10'::jsonb, false, true, 'How many possible sires or dams the owner is shown at once.',
   'integer', 1, 50, false, 'Parent matches shown', 'My Horses', 'horses')
on conflict (key) do nothing;
insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('my_horses_parent_pages_on', true, true, 'My Horses: off stops new unclaimed sire and dam pages (matches and links still work).')
on conflict (key) do nothing;

-- 2. Locked fields refuse direct changes (the fact path and transfers set their own flag).
create function horsegpt.animals_locked_guard() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare o jsonb := to_jsonb(old); n jsonb := to_jsonb(new); l record;
begin
  if (select auth.uid()) is null or coalesce(current_setting('horsegpt.allow_fact', true), 'off') = 'on' then return new; end if;
  for l in select k.field from horsegpt.horse_field_locks k where k.animal_id = new.id loop
    if o -> l.field is distinct from n -> l.field then
      raise exception 'HG_LOCKED: % is locked; ask for a fix', l.field using errcode = '42501';
    end if;
  end loop;
  return new;
end $$;
alter function horsegpt.animals_locked_guard() owner to postgres;
create trigger animals_locked_guard before update on horsegpt.animals
  for each row execute function horsegpt.animals_locked_guard();

-- Writes one field through the fact path (history gets the source).
create function horsegpt.fact_write(p_animal uuid, p_field text, p_value text, p_source text, p_ref text) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('horsegpt.allow_fact', 'on', true);
  perform set_config('horsegpt.change_source', case p_source when 'member' then 'user' when 'paper' then 'upload'
    when 'registry' then 'registry' when 'web' then 'web' else 'admin' end, true);
  perform set_config('horsegpt.change_ref', coalesce(p_ref, p_source), true);
  update horsegpt.animals set
    name = case when p_field = 'name' then p_value else name end,
    barn_name = case when p_field = 'barn_name' then p_value else barn_name end,
    breed = case when p_field = 'breed' then p_value else breed end,
    sex = case when p_field = 'sex' then p_value else sex end,
    color = case when p_field = 'color' then p_value else color end,
    sire = case when p_field = 'sire' then p_value else sire end,
    dam = case when p_field = 'dam' then p_value else dam end,
    markings = case when p_field = 'markings' then p_value else markings end,
    lives_at_text = case when p_field = 'lives_at_text' then p_value else lives_at_text end,
    registry_ref = case when p_field = 'registry_ref' then p_value else registry_ref end,
    foal_year = case when p_field = 'foal_year' then p_value::integer else foal_year end,
    foaled_on = case when p_field = 'foaled_on' then p_value::date else foaled_on end
  where id = p_animal;
  perform set_config('horsegpt.allow_fact', 'off', true);
  perform set_config('horsegpt.change_source', '', true);
  perform set_config('horsegpt.change_ref', '', true);
end $$;
alter function horsegpt.fact_write(uuid, text, text, text, text) owner to postgres;
revoke all on function horsegpt.fact_write(uuid, text, text, text, text) from public, anon, authenticated;

create function horsegpt.fact_current(p_animal uuid, p_field text) returns text
  language sql stable security definer set search_path = '' as $$
  select (to_jsonb(a) ->> p_field) from horsegpt.animals a where a.id = p_animal;
$$;
alter function horsegpt.fact_current(uuid, text) owner to postgres;
revoke all on function horsegpt.fact_current(uuid, text) from public, anon, authenticated;

create function horsegpt.fact_rank(p_field text, p_source text) returns integer
  language sql stable security definer set search_path = '' as $$
  select coalesce((select r.rank from horsegpt.fact_source_rank r join horsegpt.fact_fields f on f.grp = r.grp
                   where f.field = p_field and r.source = p_source), 0);
$$;
alter function horsegpt.fact_rank(text, text) owner to postgres;

-- Offer a value. Returns the fact id and what happened: shown (written), suggested (waits for a person),
-- conflict (a person's value is there; both are shown), or locked (only a fix request can change it).
create function horsegpt.fact_offer(p_animal uuid, p_field text, p_value text, p_source text, p_source_ref text default null,
    p_confirmed boolean default false) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v_grp text; v_cur text; v_val text := btrim(coalesce(p_value, '')); v_state text; v_id uuid; v_last horsegpt.horse_facts;
        v_lock horsegpt.horse_field_locks; v_staff boolean := (select auth.uid()) is null or horsegpt.is_admin();
begin
  select f.grp into v_grp from horsegpt.fact_fields f where f.field = p_field;
  if v_grp is null or v_val = '' then raise exception 'HG_BAD_FACT' using errcode = '22023'; end if;
  if p_source in ('registry', 'dna_lab', 'admin', 'web') and not v_staff then raise exception 'HG_STAFF_ONLY' using errcode = '42501'; end if;
  if p_source in ('member', 'paper', 'ai') and not v_staff and not horsegpt.can_edit_animal(p_animal) then
    raise exception 'HG_NOT_EDITOR' using errcode = '42501';
  end if;
  v_cur := horsegpt.fact_current(p_animal, p_field);
  select * into v_lock from horsegpt.horse_field_locks k where k.animal_id = p_animal and k.field = p_field;
  select * into v_last from horsegpt.horse_facts h where h.animal_id = p_animal and h.field = p_field and h.state = 'shown'
   order by h.offered_at desc limit 1;
  if v_cur is not distinct from v_val then
    v_state := 'shown';
  elsif p_source = 'ai' or (p_source = 'paper' and not p_confirmed) then
    v_state := 'suggested';
  elsif v_lock.field is not null and horsegpt.fact_rank(p_field, p_source) <= horsegpt.fact_rank(p_field, v_lock.source) then
    if p_source = 'member' then raise exception 'HG_LOCKED: % is locked; ask for a fix', p_field using errcode = '42501'; end if;
    -- Two registries that disagree: both kept, and the field unlocks until staff settle it.
    if p_source = 'registry' and v_lock.source = 'registry' then
      delete from horsegpt.horse_field_locks k where k.animal_id = p_animal and k.field = p_field;
    end if;
    v_state := 'conflict';
  elsif v_grp = 'barn' then
    v_state := case when p_source = 'member' or v_cur is null then 'shown' else 'suggested' end;
  elsif v_cur is null or p_source = 'member' then
    v_state := 'shown';
  elsif v_last.id is not null and v_last.source = p_source and p_source = 'registry' then
    v_state := 'conflict';
  elsif (v_last.id is null or v_last.source in ('member', 'paper')) then
    v_state := 'conflict';
  elsif horsegpt.fact_rank(p_field, p_source) > horsegpt.fact_rank(p_field, v_last.source) then
    v_state := 'shown';
  else
    v_state := 'suggested';
  end if;
  insert into horsegpt.horse_facts (animal_id, field, value, source, source_ref, confirmed, state)
  values (p_animal, p_field, v_val, p_source, p_source_ref, coalesce(p_confirmed, false), v_state) returning id into v_id;
  if v_state = 'shown' then
    update horsegpt.horse_facts set state = 'replaced' where animal_id = p_animal and field = p_field and state = 'shown' and id <> v_id;
    if v_cur is distinct from v_val then perform horsegpt.fact_write(p_animal, p_field, v_val, p_source, p_source_ref); end if;
    if exists (select 1 from horsegpt.locked_fields l where l.field = p_field and l.active and p_source = any (l.locks_when))
       and not exists (select 1 from horsegpt.horse_facts h where h.animal_id = p_animal and h.field = p_field
                       and h.state = 'conflict' and h.source = 'registry' and h.value <> v_val) then
      insert into horsegpt.horse_field_locks (animal_id, field, source, fact_id) values (p_animal, p_field, p_source, v_id)
      on conflict (animal_id, field) do update set source = excluded.source, fact_id = excluded.fact_id, locked_at = now();
    end if;
  end if;
  return jsonb_build_object('fact', v_id, 'state', v_state);
end $$;
alter function horsegpt.fact_offer(uuid, text, text, text, text, boolean) owner to postgres;
revoke all on function horsegpt.fact_offer(uuid, text, text, text, text, boolean) from public, anon;
grant execute on function horsegpt.fact_offer(uuid, text, text, text, text, boolean) to authenticated, service_role;

-- Use this / Not this on a suggestion or a conflict (owner or Can edit). A locked field takes only a higher source.
create function horsegpt.fact_pick(p_fact uuid, p_use boolean) returns text
  language plpgsql security definer set search_path = '' as $$
declare f horsegpt.horse_facts; v_lock horsegpt.horse_field_locks;
begin
  select * into f from horsegpt.horse_facts h where h.id = p_fact and h.state in ('suggested', 'conflict');
  if not found then raise exception 'HG_NOT_WAITING' using errcode = '22023'; end if;
  if not horsegpt.can_edit_animal(f.animal_id) then raise exception 'HG_NOT_EDITOR' using errcode = '42501'; end if;
  if not coalesce(p_use, false) then
    update horsegpt.horse_facts set state = 'declined', decided_by = (select auth.uid()), decided_at = now() where id = f.id;
    return 'declined';
  end if;
  select * into v_lock from horsegpt.horse_field_locks k where k.animal_id = f.animal_id and k.field = f.field;
  if v_lock.field is not null and horsegpt.fact_rank(f.field, f.source) <= horsegpt.fact_rank(f.field, v_lock.source) then
    raise exception 'HG_LOCKED: % is locked; ask for a fix', f.field using errcode = '42501';
  end if;
  update horsegpt.horse_facts set state = 'replaced' where animal_id = f.animal_id and field = f.field and state = 'shown';
  update horsegpt.horse_facts set state = 'shown', decided_by = (select auth.uid()), decided_at = now() where id = f.id;
  perform horsegpt.fact_write(f.animal_id, f.field, f.value, f.source, f.source_ref);
  return 'shown';
end $$;
alter function horsegpt.fact_pick(uuid, boolean) owner to postgres;
revoke all on function horsegpt.fact_pick(uuid, boolean) from public, anon;
grant execute on function horsegpt.fact_pick(uuid, boolean) to authenticated, service_role;

-- Ask for a fix to a locked field (any member; the daily cap on fix requests applies).
create function horsegpt.horse_fix_request(p_animal uuid, p_field text, p_value text, p_note text, p_link text default null)
  returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_member() or not horsegpt.can_view_animal(p_animal) then raise exception 'HG_NOT_FOUND' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.fact_fields f where f.field = p_field) then raise exception 'HG_BAD_FACT' using errcode = '22023'; end if;
  insert into horsegpt.data_fixes (reporter, target_kind, target_id, kind, field, suggested_value, current_value, note, link)
  values ((select auth.uid()), 'animal', p_animal::text, 'fix', p_field, left(btrim(p_value), 500),
          left(horsegpt.fact_current(p_animal, p_field), 500), left(p_note, 1000), nullif(btrim(coalesce(p_link, '')), ''))
  returning id into v_id;
  return v_id;
end $$;
alter function horsegpt.horse_fix_request(uuid, text, text, text, text) owner to postgres;
revoke all on function horsegpt.horse_fix_request(uuid, text, text, text, text) from public, anon;
grant execute on function horsegpt.horse_fix_request(uuid, text, text, text, text) to authenticated, service_role;

-- Staff settle a horse fix request: an accepted one is written as an admin fact and locks again; logged.
create function horsegpt.horse_fix_settle(p_fix uuid, p_accept boolean, p_note text default null) returns text
  language plpgsql security definer set search_path = '' as $$
declare d horsegpt.data_fixes; v_fact uuid;
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  select * into d from horsegpt.data_fixes x where x.id = p_fix and x.status = 'open' and x.target_kind = 'animal';
  if not found then raise exception 'HG_NOT_OPEN' using errcode = '22023'; end if;
  if coalesce(p_accept, false) then
    update horsegpt.horse_facts set state = 'replaced' where animal_id = d.target_id::uuid and field = d.field and state = 'shown';
    insert into horsegpt.horse_facts (animal_id, field, value, source, source_ref, confirmed, state, decided_by, decided_at)
    values (d.target_id::uuid, d.field, d.suggested_value, 'admin', 'fix:' || d.id, true, 'shown', (select auth.uid()), now())
    returning id into v_fact;
    perform horsegpt.fact_write(d.target_id::uuid, d.field, d.suggested_value, 'admin', 'fix:' || d.id);
    if exists (select 1 from horsegpt.locked_fields l where l.field = d.field and l.active and 'admin' = any (l.locks_when)) then
      insert into horsegpt.horse_field_locks (animal_id, field, source, fact_id) values (d.target_id::uuid, d.field, 'admin', v_fact)
      on conflict (animal_id, field) do update set source = excluded.source, fact_id = excluded.fact_id, locked_at = now();
    end if;
  end if;
  update horsegpt.data_fixes set status = case when p_accept then 'done' else 'rejected' end, reviewed_by = (select auth.uid()),
    reviewed_at = now(), review_note = left(p_note, 500) where id = d.id;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, after)
  values ((select auth.uid()), 'my_horses.fix', 'data_fix', d.id::text, jsonb_build_object('accept', p_accept, 'field', d.field));
  return case when p_accept then 'done' else 'rejected' end;
end $$;
alter function horsegpt.horse_fix_settle(uuid, boolean, text) owner to postgres;
revoke all on function horsegpt.horse_fix_settle(uuid, boolean, text) from public, anon;
grant execute on function horsegpt.horse_fix_settle(uuid, boolean, text) to authenticated, service_role;

-- 3. Typed sire and dam become pedigree rows (typed by member, lowest trust), now and on every change.
insert into horsegpt.animal_parentage (animal_id, side, parent_name, source, trust_level)
select a.id, s.side, left(btrim(s.name), 120), 'user', 5
from horsegpt.animals a
cross join lateral (values ('sire', a.sire), ('dam', a.dam)) s(side, name)
where nullif(btrim(coalesce(s.name, '')), '') is not null
on conflict (animal_id, side) do nothing;

create function horsegpt.animals_parent_typed() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare s record; v_os text; v_od text;
begin
  if tg_op = 'UPDATE' then v_os := old.sire; v_od := old.dam; end if;
  for s in select * from (values ('sire', new.sire, v_os), ('dam', new.dam, v_od)) x(side, nv, ov) loop
    if nullif(btrim(coalesce(s.nv, '')), '') is not null and s.nv is distinct from s.ov then
      insert into horsegpt.animal_parentage (animal_id, side, parent_name, source, trust_level)
      values (new.id, s.side, left(btrim(s.nv), 120), 'user', 5)
      on conflict (animal_id, side) do update set parent_name = excluded.parent_name
        where horsegpt.animal_parentage.parent_animal_id is null and horsegpt.animal_parentage.parent_registry_id is null;
    end if;
  end loop;
  return null;
end $$;
alter function horsegpt.animals_parent_typed() owner to postgres;
create trigger animals_parent_typed after insert or update of sire, dam on horsegpt.animals
  for each row execute function horsegpt.animals_parent_typed();

-- The matcher: registration number first, then name likeness; a sire must be male; age gap from Admin Studio.
create function horsegpt.parent_candidates(p_animal uuid, p_side text)
  returns table (id uuid, name text, foal_year integer, sex text, unclaimed boolean, score integer)
  language sql stable security definer set search_path = '' as $$
  with me as (select a.foal_year fy from horsegpt.animals a where a.id = p_animal),
  typed as (select p.parent_name, p.parent_registry_id from horsegpt.animal_parentage p where p.animal_id = p_animal and p.side = p_side)
  select c.id, c.name, c.foal_year, c.sex, c.owner_id is null,
         case when t.parent_registry_id is not null and c.registry_ref = t.parent_registry_id then 100
              else round(extensions.similarity(horsegpt.word_fold(c.name), horsegpt.word_fold(t.parent_name)) * 100)::integer end s
  from typed t, me, horsegpt.animals c
  where horsegpt.can_edit_animal(p_animal) and c.id <> p_animal and c.hidden_at is null
    and (c.owner_id is null or horsegpt.can_view_animal(c.id))
    and (case p_side when 'sire' then coalesce(c.sex, 'stallion') in ('stallion', 'gelding', 'colt') else coalesce(c.sex, 'mare') in ('mare', 'filly') end)
    and (me.fy is null or c.foal_year is null or c.foal_year <= me.fy - horsegpt.setting_int('parent_min_age_years'))
    and ((t.parent_registry_id is not null and c.registry_ref = t.parent_registry_id)
         or extensions.similarity(horsegpt.word_fold(c.name), horsegpt.word_fold(t.parent_name)) * 100 >= horsegpt.setting_int('parent_match_lowest_score'))
  order by s desc, c.foal_year nulls last
  limit horsegpt.setting_int('parent_match_most_shown');
$$;
alter function horsegpt.parent_candidates(uuid, text) owner to postgres;
revoke all on function horsegpt.parent_candidates(uuid, text) from public, anon;
grant execute on function horsegpt.parent_candidates(uuid, text) to authenticated, service_role;

-- "Is this the sire?" Yes: link the pedigree row to that horse.
create function horsegpt.parent_link(p_animal uuid, p_side text, p_parent uuid) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.can_edit_animal(p_animal) then raise exception 'HG_NOT_EDITOR' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.parent_candidates(p_animal, p_side) c where c.id = p_parent) then
    raise exception 'HG_NOT_A_MATCH' using errcode = '22023';
  end if;
  update horsegpt.animal_parentage set parent_animal_id = p_parent where animal_id = p_animal and side = p_side;
end $$;
alter function horsegpt.parent_link(uuid, text, uuid) owner to postgres;
revoke all on function horsegpt.parent_link(uuid, text, uuid) from public, anon;
grant execute on function horsegpt.parent_link(uuid, text, uuid) to authenticated, service_role;

-- None match: make (or reuse) an unclaimed horse page for the typed name and link it (D6). Duplicates are found by
-- folded name and sex; merges are only done by a person.
create function horsegpt.parent_unclaimed_make(p_animal uuid, p_side text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare v_name text; v_sex text := case p_side when 'sire' then 'stallion' else 'mare' end; v_id uuid;
begin
  if not coalesce((select f.enabled from horsegpt.feature_switches f where f.key = 'my_horses_parent_pages_on'), false) then
    raise exception 'HG_OFF' using errcode = '42501';
  end if;
  if not horsegpt.can_edit_animal(p_animal) then raise exception 'HG_NOT_EDITOR' using errcode = '42501'; end if;
  if p_side not in ('sire', 'dam') then raise exception 'HG_BAD_SIDE' using errcode = '22023'; end if;
  select p.parent_name into v_name from horsegpt.animal_parentage p
   where p.animal_id = p_animal and p.side = p_side and p.parent_animal_id is null;
  if v_name is null then raise exception 'HG_NOTHING_TYPED' using errcode = '22023'; end if;
  select a.id into v_id from horsegpt.animals a
   where a.owner_id is null and a.unclaimed_since is not null and a.sex = v_sex and horsegpt.word_fold(a.name) = horsegpt.word_fold(v_name)
   order by a.created_at limit 1;
  if v_id is null then
    insert into horsegpt.animals (owner_id, name, sex, visibility, unclaimed_since)
    values (null, v_name, v_sex, 'members', now()) returning id into v_id;
  end if;
  update horsegpt.animal_parentage set parent_animal_id = v_id where animal_id = p_animal and side = p_side;
  return v_id;
end $$;
alter function horsegpt.parent_unclaimed_make(uuid, text) owner to postgres;
revoke all on function horsegpt.parent_unclaimed_make(uuid, text) from public, anon;
grant execute on function horsegpt.parent_unclaimed_make(uuid, text) to authenticated, service_role;

-- Claim an unclaimed horse page with proof (staff decide it in the claims queue, as for any horse claim).
create function horsegpt.horse_unclaimed_claim(p_animal uuid, p_proof_path text default null, p_proof_upload_id uuid default null,
    p_note text default null) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id is null and a.unclaimed_since is not null) then
    raise exception 'HG_NOT_UNCLAIMED' using errcode = '22023';
  end if;
  if p_proof_path is not null and p_proof_path not like v_me::text || '/%' then raise exception 'HG_BAD_PROOF' using errcode = '22023'; end if;
  if p_proof_path is null and p_proof_upload_id is null then raise exception 'HG_PROOF_NEEDED' using errcode = '22023'; end if;
  insert into horsegpt.animal_transfers (animal_id, kind, from_user, to_user, proof_path, proof_upload_id, note, created_by)
  values (p_animal, 'claim', null, v_me, p_proof_path, p_proof_upload_id, left(p_note, 1000), v_me) returning id into v_id;
  return v_id;
end $$;
alter function horsegpt.horse_unclaimed_claim(uuid, text, uuid, text) owner to postgres;
revoke all on function horsegpt.horse_unclaimed_claim(uuid, text, uuid, text) from public, anon;
grant execute on function horsegpt.horse_unclaimed_claim(uuid, text, uuid, text) to authenticated, service_role;

-- Admin Studio: ranks and locked fields (logged).
create function horsegpt.fact_rules_save(p_kind text, p_key text, p_source text, p_rank integer, p_locks text[], p_active boolean)
  returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if p_kind = 'rank' then
    update horsegpt.fact_source_rank set rank = p_rank, updated_at = now(), updated_by = (select auth.uid()) where grp = p_key and source = p_source;
  elsif p_kind = 'lock' then
    insert into horsegpt.locked_fields (field, locks_when, active, updated_at, updated_by) values (p_key, p_locks, coalesce(p_active, true), now(), (select auth.uid()))
    on conflict (field) do update set locks_when = excluded.locks_when, active = excluded.active, updated_at = now(), updated_by = excluded.updated_by;
  else
    raise exception 'HG_BAD_KIND' using errcode = '22023';
  end if;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, after)
  values ((select auth.uid()), 'my_horses.fact_rules', p_kind, p_key || coalesce(':' || p_source, ''),
          jsonb_build_object('rank', p_rank, 'locks', p_locks, 'active', p_active));
end $$;
alter function horsegpt.fact_rules_save(text, text, text, integer, text[], boolean) owner to postgres;
revoke all on function horsegpt.fact_rules_save(text, text, text, integer, text[], boolean) from public, anon;
grant execute on function horsegpt.fact_rules_save(text, text, text, integer, text[], boolean) to authenticated, service_role;

alter table horsegpt.fact_fields enable row level security;
create policy fact_fields_read on horsegpt.fact_fields for select to authenticated using (true);
grant select on horsegpt.fact_fields to authenticated;
alter table horsegpt.fact_source_rank enable row level security;
create policy fact_source_rank_read on horsegpt.fact_source_rank for select to authenticated using (true);
grant select on horsegpt.fact_source_rank to authenticated;
alter table horsegpt.locked_fields enable row level security;
create policy locked_fields_read on horsegpt.locked_fields for select to authenticated using (true);
grant select on horsegpt.locked_fields to authenticated;
