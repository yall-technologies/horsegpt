-- Brands: where a brand sits, its registration and renewal, and each inspection with its papers and the animals on it.
-- Additive. Undo: supabase/undo/UNDO_20261226230400_horsegpt_brands.sql

alter table horsegpt.brandbook_marks
  add column if not exists barn_id uuid references horsegpt.profiles (id) on delete set null,
  add column if not exists reads_as text check (char_length(reads_as) <= 120),
  add column if not exists sits_on text check (char_length(sits_on) <= 60),
  add column if not exists species text check (char_length(species) <= 60),
  add column if not exists state text check (state ~ '^[A-Z]{2}$'),
  add column if not exists reg_number text check (char_length(reg_number) <= 60),
  add column if not exists registered_to text check (char_length(registered_to) <= 120),
  add column if not exists renews_on date,
  add column if not exists drawing jsonb check (jsonb_typeof(drawing) = 'array' and pg_column_size(drawing) <= 20000),
  add column if not exists notes text check (char_length(notes) <= 1000),
  add column if not exists calendar_event_id uuid references horsegpt.calendar_events (id) on delete set null,
  add column if not exists updated_at timestamptz not null default now();
create index if not exists brandbook_marks_barn_idx on horsegpt.brandbook_marks (barn_id) where barn_id is not null;
create index if not exists brandbook_marks_calendar_idx on horsegpt.brandbook_marks (calendar_event_id) where calendar_event_id is not null;
create or replace function horsegpt.brand_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.barn_id is not null and (tg_op = 'INSERT' or new.barn_id is distinct from old.barn_id) and (select auth.uid()) is not null and not horsegpt.barn_can(new.barn_id, 'team') then
    raise exception 'HG_NOT_YOURS' using errcode = '42501';
  end if;
  -- Only a line being set now is checked: when a barn goes, its lines go too, and the brand's barn can be emptied before its line is.
  if new.calendar_event_id is not null and (tg_op = 'INSERT' or new.calendar_event_id is distinct from old.calendar_event_id) and not exists (select 1 from horsegpt.calendar_events c where c.id = new.calendar_event_id and c.source_table = 'brandbook_marks' and c.source_id = new.id) then
    raise exception 'HG_NOT_FOUND' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger brandbook_marks_guard before insert or update of barn_id, calendar_event_id on horsegpt.brandbook_marks for each row execute function horsegpt.brand_guard();
create policy brandbook_marks_team on horsegpt.brandbook_marks for select to authenticated using (barn_id is not null and horsegpt.stock_right(owner_id, barn_id, 'see'));

create table if not exists horsegpt.brand_inspections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete set null,
  brand_id uuid references horsegpt.brandbook_marks (id) on delete set null,
  inspected_on date not null,
  reason text check (char_length(reason) <= 60),
  inspector text check (char_length(inspector) <= 120),
  certificate text check (char_length(certificate) <= 60),
  state text check (state ~ '^[A-Z]{2}$'),
  going_to text check (char_length(going_to) <= 160),
  good_until date,
  head integer check (head between 1 and 100000),
  notes text check (char_length(notes) <= 1000),
  logged_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (good_until is null or good_until >= inspected_on)
);
create index if not exists brand_inspections_owner_idx on horsegpt.brand_inspections (owner_id, inspected_on desc);
create index if not exists brand_inspections_barn_idx on horsegpt.brand_inspections (barn_id) where barn_id is not null;
create index if not exists brand_inspections_brand_idx on horsegpt.brand_inspections (brand_id) where brand_id is not null;
create index if not exists brand_inspections_by_idx on horsegpt.brand_inspections (logged_by);
comment on table horsegpt.brand_inspections is 'A brand inspection a state inspector made, written down by the owner with its certificate number and paper.';

create table if not exists horsegpt.brand_inspection_animals (
  id uuid primary key default gen_random_uuid(),
  inspection_id uuid not null references horsegpt.brand_inspections (id) on delete cascade,
  stock_id uuid references horsegpt.stock_animals (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(stock_id, animal_id) = 1)
);
create unique index if not exists brand_inspection_stock_idx on horsegpt.brand_inspection_animals (inspection_id, stock_id) where stock_id is not null;
create unique index if not exists brand_inspection_horse_idx on horsegpt.brand_inspection_animals (inspection_id, animal_id) where animal_id is not null;
create index if not exists brand_inspection_animals_stock_idx on horsegpt.brand_inspection_animals (stock_id) where stock_id is not null;
create index if not exists brand_inspection_animals_horse_idx on horsegpt.brand_inspection_animals (animal_id) where animal_id is not null;
comment on table horsegpt.brand_inspection_animals is 'The stock and horses on one brand inspection.';

alter table horsegpt.brand_inspections enable row level security;
alter table horsegpt.brand_inspections force row level security;
alter table horsegpt.brand_inspection_animals enable row level security;
alter table horsegpt.brand_inspection_animals force row level security;
create policy brand_inspections_see on horsegpt.brand_inspections for select to authenticated using (owner_id = (select auth.uid()) or horsegpt.stock_right(owner_id, barn_id, 'see'));
create policy brand_inspection_animals_see on horsegpt.brand_inspection_animals for select to authenticated using (exists (select 1 from horsegpt.brand_inspections i where i.id = inspection_id));
revoke all on horsegpt.brand_inspections, horsegpt.brand_inspection_animals from public, anon, authenticated;
grant select on horsegpt.brand_inspections, horsegpt.brand_inspection_animals to authenticated;
grant select, insert, update, delete on horsegpt.brand_inspections, horsegpt.brand_inspection_animals to service_role;

-- Saves a brand. A renewal date keeps one line on the calendar, a notice ahead of the day.
create or replace function horsegpt.brand_save(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid := p_id; v_owner uuid := v_me; v_barn uuid := nullif(p ->> 'barn_id', '')::uuid; b horsegpt.brandbook_marks%rowtype; v_renews date := nullif(p ->> 'renews_on', '')::date; v_tz text := coalesce(nullif(p ->> 'tz', ''), 'America/Chicago'); v_day date; v_cal uuid; v_horse uuid := nullif(p ->> 'animal_id', '')::uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_id is null then
    if v_barn is not null then
      if not horsegpt.barn_can(v_barn, 'edit') then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
      select f.owner_id into v_owner from horsegpt.profiles f where f.id = v_barn;
    end if;
    insert into horsegpt.brandbook_marks (owner_id, brand_label) values (v_owner, btrim(p ->> 'brand_label')) returning id into v_id;
  else
    select * into b from horsegpt.brandbook_marks x where x.id = p_id for update;
    if not found or not horsegpt.stock_right(b.owner_id, b.barn_id, 'edit') then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
    if v_barn is distinct from b.barn_id and (b.owner_id <> v_me or (v_barn is not null and not horsegpt.barn_can(v_barn, 'team'))) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
    v_cal := b.calendar_event_id;
  end if;
  if nullif(btrim(p ->> 'brand_label'), '') is null then raise exception 'HG_EMPTY' using errcode = '22023'; end if;
  if v_horse is distinct from b.animal_id and v_horse is not null and not horsegpt.can_edit_animal(v_horse) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  update horsegpt.brandbook_marks x set brand_label = left(btrim(p ->> 'brand_label'), 80), barn_id = v_barn, reads_as = nullif(btrim(p ->> 'reads_as'), ''), sits_on = nullif(btrim(p ->> 'sits_on'), ''), species = nullif(btrim(p ->> 'species'), ''),
         state = nullif(p ->> 'state', ''), reg_number = nullif(btrim(p ->> 'reg_number'), ''), registered_to = nullif(btrim(p ->> 'registered_to'), ''), renews_on = v_renews, notes = nullif(btrim(p ->> 'notes'), ''),
         drawing = case when jsonb_typeof(p -> 'drawing') = 'array' and jsonb_array_length(p -> 'drawing') > 0 then p -> 'drawing' end,
         animal_id = v_horse, status = case when v_renews < current_date then 'expired' when x.status = 'expired' then 'recorded' else x.status end, updated_at = now()
   where x.id = v_id;
  if v_renews is null or v_renews < current_date then
    update horsegpt.calendar_events c set status = 'cancelled' where c.id = v_cal and c.source_table = 'brandbook_marks' and c.status = 'open';
    update horsegpt.brandbook_marks x set calendar_event_id = null where x.id = v_id;
  else
    v_day := greatest(v_renews - horsegpt.setting_int('brand_renew_notice_days'), current_date);
    update horsegpt.calendar_events c set title = left('Renew brand: ' || btrim(p ->> 'brand_label'), 200), notes = 'It runs out on ' || to_char(v_renews, 'Mon FMDD, YYYY'), starts_at = v_day::timestamp at time zone c.tz where c.id = v_cal and c.source_table = 'brandbook_marks' and c.status = 'open';
    if not found then
      insert into horsegpt.calendar_events (created_by, barn_id, area_code, kind, title, notes, starts_at, all_day, tz, source_table, source_id)
      values (v_me, case when horsegpt.barn_can(v_barn, 'edit') then v_barn end, 'barn', 'brand_renewal', left('Renew brand: ' || btrim(p ->> 'brand_label'), 200), 'It runs out on ' || to_char(v_renews, 'Mon FMDD, YYYY'),
              v_day::timestamp at time zone v_tz, true, v_tz, 'brandbook_marks', v_id) returning id into v_cal;
      update horsegpt.brandbook_marks x set calendar_event_id = v_cal where x.id = v_id;
    end if;
  end if;
  return v_id;
end $$;
create or replace function horsegpt.brand_remove(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.calendar_events c set status = 'cancelled' from horsegpt.brandbook_marks b where b.id = p_id and b.owner_id = (select auth.uid()) and c.id = b.calendar_event_id and c.source_table = 'brandbook_marks';
  delete from horsegpt.brandbook_marks b where b.id = p_id and b.owner_id = (select auth.uid());
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
end $$;

-- Writes down an inspection. Only stock and horses the member keeps can be named on it.
create or replace function horsegpt.brand_inspection_save(p_id uuid, p jsonb, p_stock uuid[], p_horses uuid[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid := p_id; v_owner uuid := v_me; v_brand uuid := nullif(p ->> 'brand_id', '')::uuid; v_barn uuid; i horsegpt.brand_inspections%rowtype; v_n integer;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if v_brand is not null then
    select b.owner_id, b.barn_id into v_owner, v_barn from horsegpt.brandbook_marks b where b.id = v_brand;
    if not found or not horsegpt.stock_right(v_owner, v_barn, 'edit') then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  end if;
  if (p ->> 'inspected_on')::date > current_date + 1 then raise exception 'HG_BAD_DAY' using errcode = '22023'; end if;
  if p_id is null then
    insert into horsegpt.brand_inspections (owner_id, barn_id, inspected_on, logged_by) values (v_owner, v_barn, (p ->> 'inspected_on')::date, v_me) returning id into v_id;
  else
    select * into i from horsegpt.brand_inspections x where x.id = p_id for update;
    if not found or not horsegpt.stock_right(i.owner_id, i.barn_id, 'edit') or (v_brand is not null and v_owner <> i.owner_id) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
    v_owner := i.owner_id;
  end if;
  update horsegpt.brand_inspections x set brand_id = v_brand, inspected_on = (p ->> 'inspected_on')::date, reason = nullif(btrim(p ->> 'reason'), ''), inspector = nullif(btrim(p ->> 'inspector'), ''), certificate = nullif(btrim(p ->> 'certificate'), ''),
         state = nullif(p ->> 'state', ''), going_to = nullif(btrim(p ->> 'going_to'), ''), good_until = nullif(p ->> 'good_until', '')::date, head = nullif(p ->> 'head', '')::integer, notes = nullif(btrim(p ->> 'notes'), '')
   where x.id = v_id;
  -- What was on it already may stay after it was sold or moved on. Anything new has to be the member's to name.
  delete from horsegpt.brand_inspection_animals a where a.inspection_id = v_id and not (coalesce(a.stock_id = any (p_stock), false) or coalesce(a.animal_id = any (p_horses), false));
  insert into horsegpt.brand_inspection_animals (inspection_id, stock_id) select v_id, s.id from horsegpt.stock_animals s
   where s.id = any (p_stock) and s.owner_id = v_owner and horsegpt.stock_right(s.owner_id, s.barn_id, 'see') and not exists (select 1 from horsegpt.brand_inspection_animals a where a.inspection_id = v_id and a.stock_id = s.id);
  insert into horsegpt.brand_inspection_animals (inspection_id, animal_id) select v_id, h.id from horsegpt.animals h
   where h.id = any (p_horses) and horsegpt.can_edit_animal(h.id) and not exists (select 1 from horsegpt.brand_inspection_animals a where a.inspection_id = v_id and a.animal_id = h.id);
  select count(*) into v_n from horsegpt.brand_inspection_animals a where a.inspection_id = v_id;
  if v_n <> (select count(distinct x) from unnest(coalesce(p_stock, '{}') || coalesce(p_horses, '{}')) x) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  update horsegpt.brandbook_marks b set status = case when b.renews_on < current_date then 'expired' else 'inspected' end, inspected_on = greatest(b.inspected_on, (p ->> 'inspected_on')::date) where b.id = v_brand;
  return v_id;
end $$;
-- Deletes an inspection and the papers kept with it.
create or replace function horsegpt.brand_inspection_remove(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.brand_inspections i where i.id = p_id and horsegpt.stock_right(i.owner_id, i.barn_id, 'edit');
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  delete from horsegpt.record_files f where f.source_kind = 'other' and f.source_id = p_id;
end $$;

revoke all on function horsegpt.brand_guard(), horsegpt.brand_save(uuid, jsonb), horsegpt.brand_remove(uuid), horsegpt.brand_inspection_save(uuid, jsonb, uuid[], uuid[]), horsegpt.brand_inspection_remove(uuid) from public, anon, authenticated;
grant execute on function horsegpt.brand_save(uuid, jsonb), horsegpt.brand_remove(uuid), horsegpt.brand_inspection_save(uuid, jsonb, uuid[], uuid[]), horsegpt.brand_inspection_remove(uuid) to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('brand_inspections', 'id', '{id}', 'health_compliance_cert', 'brand_inspection', null, null, 'owner_id', 'owned_by', true, true, 'A brand inspection, made a node when first looked up'),
  ('brand_inspection_animals', 'id', '{id}', 'identity_genetic_record', 'brand_inspection_animal', null, null, null, 'belongs_to', true, true, 'An animal on a brand inspection, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger brand_inspections_node after delete on horsegpt.brand_inspections for each row execute function core.sync_node_trigger();
create trigger brand_inspection_animals_node after delete on horsegpt.brand_inspection_animals for each row execute function core.sync_node_trigger();
